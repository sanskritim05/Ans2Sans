import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { searchTrendyPlaces, TREND_SEARCHES } from "./ai";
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
  beforeEach(() => vi.setSystemTime(new Date("2026-12-22T12:00:00Z")));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("runs five category-specific searches and accepts recent and undated seasonal evidence", async () => {
    const fetchMock = vi.fn().mockImplementation(async (_url, settings) => {
      const body = JSON.parse(settings.body);
      expect(body.tools).toEqual([{ type: "browser_search" }]);
      expect(body.response_format).toBeUndefined();
      expect(body.messages[0].content).toContain(request.startDate);
      const match = TREND_SEARCHES.find(([, prompt]) => body.messages[0].content.includes(prompt));
      expect(match).toBeDefined();
      return answer(JSON.stringify({ places: match![0] === "seasonal" ? [seasonal] : [item] }));
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await searchTrendyPlaces(request);
    expect(result?.places).toEqual([seasonal, item]);
    expect(result?.complete).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(5);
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
      vi.fn(async () => new Response("Rate limit", { status: 429 })),
    );
    const result = await searchTrendyPlaces(request);
    expect(result?.complete).toBe(false);
    expect(result?.errors).toHaveLength(5);
    expect(result?.errors?.every((error) => error.includes("HTTP 429"))).toBe(true);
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
});
