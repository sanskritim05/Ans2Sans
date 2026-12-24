import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { searchTrendyPlaces } from "./ai";
vi.mock("./db", () => ({ get: async () => null, put: async () => null }));
const request = {
  city: "Test City",
  country: "US",
  region: "NJ",
  startDate: "2026-12-24",
  endDate: "2026-12-28",
};
const date = "2026-12-21";
const sources = [
  { title: "Traveler story", url: "https://travel.example/cafe", publishedDate: date },
];
const item = {
  name: "Example Café",
  venueName: "Example Café",
  address: "1 Example Street",
  category: "Food",
  reason: "Recently recommended for its brown butter latte",
  signal: "now",
  activeFrom: "",
  activeThrough: "",
  sources,
};
const seasonal = {
  ...item,
  name: "Holiday Lights",
  venueName: "Central Plaza",
  category: "Landmark",
  signal: "seasonal",
  activeFrom: "2026-12-01",
  activeThrough: "2027-01-10",
  reason: "Holiday display throughout December",
  sources: [
    { title: "Official event listing", url: "https://plaza.example/holiday", publishedDate: "" },
  ],
};
const answer = (content: string) =>
  new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content } }] }));

describe("targeted Groq trend research", () => {
  beforeEach(() => {
    vi.stubEnv("TAVILY_API_KEY", "");
    vi.setSystemTime(new Date("2026-12-22T12:00:00Z"));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("batches all five categories and accepts recent and undated seasonal evidence", async () => {
    const fetchMock = vi.fn().mockImplementation(async (_url, settings) => {
      const body = JSON.parse(settings.body);
      expect(body.tools).toEqual([{ type: "browser_search" }]);
      expect(body.response_format).toBeUndefined();
      expect(body.messages[0].content).toContain(request.startDate);
      for (const term of ["seasonal", "cafes", "restaurants", "social", "events"])
        expect(body.messages[0].content).toContain(term);
      return answer(JSON.stringify({ places: [seasonal, item, item] }));
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await searchTrendyPlaces(request);
    expect(result?.places).toEqual([seasonal, item]);
    expect(result?.complete).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("uses strict extraction as fallback but rejects URLs invented during extraction", async () => {
    const fetchMock = vi.fn().mockImplementation(async (_url, settings) => {
      const body = JSON.parse(settings.body);
      return body.tools
        ? answer("No reliable dated coverage")
        : answer(JSON.stringify({ places: [item] }));
    });
    vi.stubGlobal("fetch", fetchMock);
    expect((await searchTrendyPlaces(request))?.places).toEqual([]);
    expect(
      fetchMock.mock.calls.some(
        ([, settings]) => JSON.parse(settings.body).response_format?.json_schema?.strict === true,
      ),
    ).toBe(true);
  });
  it("rejects seasonal experiences that don't overlap the trip", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        answer(
          JSON.stringify({
            places: [{ ...seasonal, activeFrom: "2026-11-01", activeThrough: "2026-11-30" }],
          }),
        ),
      ),
    );
    expect((await searchTrendyPlaces(request))?.places).toEqual([]);
  });
  it("reports provider failures instead of treating them as empty successful results", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response("Rate limit", { status: 429, headers: { "Retry-After": "193" } }),
      ),
    );
    const result = await searchTrendyPlaces(request);
    expect(result?.complete).toBe(false);
    expect(result?.retryAt).toBe(Date.now() + 193000);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("stops on extraction throttling and honors HTTP dates", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(answer("Unstructured evidence"))
        .mockResolvedValueOnce(
          new Response(null, {
            status: 429,
            headers: { "Retry-After": new Date(Date.now() + 30000).toUTCString() },
          }),
        ),
    );
    expect((await searchTrendyPlaces(request))?.retryAt).toBe(Date.now() + 30000);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("does not re-extract valid empty results", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => answer('{"places":[]}')),
    );
    expect((await searchTrendyPlaces(request))?.complete).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("stops on a Tavily limit without spending another request", async () => {
    vi.stubEnv("TAVILY_API_KEY", "test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 429 })),
    );
    expect((await searchTrendyPlaces(request))?.retryAt).toBe(Date.now() + 60000);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("uses Tavily result URLs and publication dates, rejecting invented references", async () => {
    vi.stubEnv("TAVILY_API_KEY", "test-key");
    const fake = {
      ...item,
      name: "Fake venue",
      sources: [{ ...sources[0], url: "https://invented.example/cafe" }],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "https://api.tavily.com/search")
          return new Response(
            JSON.stringify({
              results: [
                {
                  ...sources[0],
                  title: "Actual guide",
                  content:
                    "Example Café recently recommended for its brown butter latte at 1 Example Street.",
                  published_date: date,
                },
              ],
            }),
          );
        return answer(JSON.stringify({ places: [item, fake] }));
      }),
    );
    const result = await searchTrendyPlaces(request);
    expect(result?.places).toHaveLength(1);
    expect(result?.places[0]?.sources[0]).toEqual({
      title: "Actual guide",
      url: sources[0]!.url,
      publishedDate: date,
    });
  });
  it("keeps safe Tavily links when Groq is limited and skips extraction during cooldown", async () => {
    vi.stubEnv("TAVILY_API_KEY", "test-key");
    const mock = vi.fn(async (url: string) =>
      url.includes("tavily")
        ? Response.json({
            results: [
              { title: "City guide", url: "https://travel.example/city", content: "Guide" },
              { title: "Invalid", url: "javascript:alert(1)", content: "Invalid" },
            ],
          })
        : new Response(null, { status: 429 }),
    );
    vi.stubGlobal("fetch", mock);
    const other = { ...request, city: "Other City" };
    const first = await searchTrendyPlaces(other);
    expect(first?.guides).toEqual([
      {
        title: "City guide",
        url: "https://travel.example/city",
        domain: "travel.example",
        excerpt: "Guide",
      },
    ]);
    expect(first?.places).toEqual([]);
    const second = await searchTrendyPlaces(other, first?.retryAt);
    expect(second?.guides).toEqual(first?.guides);
    expect(mock).toHaveBeenCalledTimes(3);
    await searchTrendyPlaces({ ...other, endDate: "2026-12-30" }, first?.retryAt);
    expect(mock).toHaveBeenCalledTimes(4);
  });
});
