import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, afterAll, beforeEach, afterEach, expect, it, vi } from "vitest";
import { emptyState, newDraftTrip, StoreProvider } from "@/lib/store";
import { suggestMode } from "@/services/routing";
import { TripNav } from "@/components/app/TripNav";
import type { Trip } from "@/lib/types";
import { routeTree } from "@/routeTree.gen";
import { buildCity, searchCities } from "@/services/geo";

vi.mock("@/routes/__root", async () => {
  const { createRootRoute } = await import("@tanstack/react-router");
  return { Route: createRootRoute() };
});
const filmApi = vi.hoisted(() => ({
  trends: vi.fn(),
  upload: vi.fn(),
  session: vi.fn(async () => ({ user: null as null | { id: string; name: string }, ai: false })),
  search: vi.fn(),
}));
vi.mock("@/server/fns", () => ({
  fetchSession: filmApi.session,
  uploadPhotoFn: filmApi.upload,
  loadStateFn: async () => null,
  saveStateFn: async () => ({ ok: true }),
  getPopupWaitsFn: async () => ({}),
  reportPopupWaitFn: async ({ data }: { data: { id: string; minutes: number } }) => ({
    [data.id]: { minutes: data.minutes, at: Date.now() },
  }),
}));
vi.mock("@/services/geo", async (original) => ({
  ...(await original<typeof import("@/services/geo")>()),
  searchCities: vi.fn(),
  buildCity: vi.fn(),
}));

vi.mock("@/services/live", () => ({
  discoverPlaces: async () => [],
  discoverTrendyPlaces: filmApi.trends,
  findFilmingLocations: filmApi.search,
}));

vi.mock("@/services/http", () => ({
  timeoutSignal: (_ms: number, signal?: AbortSignal) => signal,
}));

// Leaflet caches SVG detection when the first map or address picker loads.
beforeAll(() => {
  Object.defineProperty(SVGSVGElement.prototype, "createSVGRect", {
    configurable: true,
    value: () => ({}),
  });
});
afterAll(() => {
  Reflect.deleteProperty(SVGSVGElement.prototype, "createSVGRect");
});
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (url.includes("photon.komoot.io") ? { features: [] } : []),
    })),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
});

function visit(path: string, step = 1, workspace?: Trip) {
  const trip = newDraftTrip("test", step > 1 ? "paris" : "");
  trip.step = step;
  if (path.includes("tripId=test") || path === "/")
    localStorage.setItem("ans2sans:v3", JSON.stringify({ ...emptyState(), trips: [trip] }));
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
    InnerWrap: ({ children }) => (
      <>
        {workspace && <TripNav trip={workspace} />}
        {children}
      </>
    ),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <StoreProvider>
        <RouterProvider router={router} />
      </StoreProvider>
    </QueryClientProvider>,
  );
}

const advance = () => screen.getByRole("button", { name: "Continue" });
it("lets a traveler clear dates, correct a past date, and plan a one-day trip", async () => {
  visit("/create-trip?tripId=test", 2);
  const start = await screen.findByLabelText(/Start date/);
  const end = screen.getByLabelText(/End date/);
  fireEvent.change(start, { target: { value: "2099-01-01" } });
  fireEvent.change(start, { target: { value: "" } });
  expect(end).toHaveValue("");
  fireEvent.change(start, { target: { value: "2001-01-01" } });
  expect(advance()).toBeDisabled();
  expect(screen.getByText(/today or later/i)).toBeInTheDocument();
  fireEvent.change(start, { target: { value: "2099-01-01" } });
  fireEvent.change(end, { target: { value: "2099-01-01" } });
  fireEvent.click(advance());
  const budget = screen.getByLabelText("Exact budget");
  fireEvent.change(budget, { target: { value: "" } });
  expect(advance()).toBeDisabled();
  expect(screen.getByText(/greater than zero/i)).toBeInTheDocument();
  fireEvent.change(budget, { target: { value: "250" } });
  fireEvent.click(advance());
  expect(screen.getByText(/Who's coming along/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByLabelText("Exact budget")).toHaveValue(250);
});
it("offers recovery for a deleted draft", async () => {
  visit("/create-trip?tripId=missing");
  expect(await screen.findByRole("link", { name: /my trips/i })).toHaveAttribute("href", "/trips");
});
it("distinguishes search failure from no matches and supports retry", async () => {
  vi.mocked(searchCities).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([]);
  visit("/create-trip?tripId=test");
  const input = await screen.findByLabelText("Search destinations");
  fireEvent.change(input, { target: { value: "R" } });
  expect(screen.getByText(/at least 2 characters/i)).toBeInTheDocument();
  fireEvent.change(input, { target: { value: "Rome" } });
  expect(screen.getByText(/Searching the map/)).toBeInTheDocument();
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByText(/No cities found/)).toBeInTheDocument();
});
it("walks from welcome to signup, checks invalid input and switches to login", async () => {
  visit("/welcome");
  const signup = await screen.findByRole("link", { name: "Start for free" });
  const checkBrand = () => {
    expect(screen.getByRole("main")).toContainElement(screen.getByAltText("Ans 2 Sans"));
    expect(screen.getByAltText("Ans 2 Sans")).toHaveAttribute("src", "/ans2sans-web.png");
    expect(screen.getByRole("main").querySelectorAll("img")).toHaveLength(1);
    expect(screen.getByAltText("Ans 2 Sans").closest(".travel-gradient")).toBeInTheDocument();
  };
  checkBrand();
  expect(screen.getByRole("link", { name: "How it works" })).toHaveAttribute(
    "href",
    "#how-it-works",
  );
  expect(document.getElementById("how-it-works")).toBeInTheDocument();
  fireEvent.click(signup);
  fireEvent.click(await screen.findByRole("button", { name: "Create account" }));
  expect(screen.getByText("Enter a valid email address")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Log in" }));
  expect(screen.getByText("Welcome back")).toBeInTheDocument();
  checkBrand();
  expect(screen.queryByText("Enter a valid email address")).toBeNull();
});

it("creates a new trip, resumes it from My Trips, and reaches the optional must-visit step", async () => {
  const result = {
    geoId: 1,
    name: "Kyoto",
    country: "Japan",
    countryCode: "JP",
    region: "Kyoto",
    lat: 35,
    lng: 135,
    timezone: "Asia/Tokyo",
    population: 1500000,
  };
  vi.mocked(searchCities).mockResolvedValueOnce([result]);
  vi.mocked(buildCity).mockResolvedValueOnce({
    ...result,
    id: "kyoto",
    image: "kyoto.jpg",
    blurb: "Kyoto",
    overview: "Kyoto",
    tags: [],
    seasons: [],
    idealDays: "4",
    dailyCost: { budget: 60, moderate: 120, luxury: 300 },
  });
  visit("/profile");
  fireEvent.click(await screen.findByRole("button", { name: /Car or taxi/ }));
  cleanup();
  visit("/create-trip");
  fireEvent.change(await screen.findByLabelText("Search destinations"), {
    target: { value: "Kyoto" },
  });
  fireEvent.click(await screen.findByRole("button", { name: /Kyoto/ }));
  expect(await screen.findByText("Selected destination: Kyoto")).toBeInTheDocument();
  fireEvent.click(advance());
  fireEvent.click(screen.getByRole("button", { name: /Next week/ }));
  fireEvent.click(advance());
  fireEvent.click(screen.getByRole("link", { name: "Exit to My Trips" }));
  fireEvent.click(await screen.findByRole("link", { name: "Continue Planning" }));
  expect(await screen.findByText(/Step 3 of 9/)).toBeInTheDocument();
  for (const step of ["Travelers", "Interests", "Preferences"]) {
    fireEvent.click(advance());
    expect(screen.getByText(new RegExp("of 9 · " + step))).toBeInTheDocument();
  }
  const travelOption = (name: RegExp) => screen.getByRole("button", { name });
  for (const label of [/Walking/, /Public transit/, /Car or taxi/]) {
    expect(travelOption(label)).toHaveAttribute("aria-pressed", "true");
  }
  const defaultMode = () =>
    screen.getByRole("combobox", { name: "Main transport for itinerary estimates" });
  fireEvent.change(defaultMode(), { target: { value: "drive" } });
  fireEvent.click(travelOption(/Walking/));
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  fireEvent.click(advance());
  expect(defaultMode()).toHaveValue("drive");
  expect(travelOption(/Walking/)).toHaveAttribute("aria-pressed", "false");
  expect(travelOption(/Public transit/)).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(travelOption(/Car or taxi/));
  fireEvent.click(travelOption(/Public transit/));
  expect(screen.getByRole("button", { name: "Add must-visit places" })).toBeDisabled();
  fireEvent.click(travelOption(/Public transit/));
  fireEvent.click(travelOption(/Walking/));
  expect(defaultMode()).toHaveValue("transit");
  fireEvent.click(screen.getByRole("button", { name: "Add must-visit places" }));
  expect(await screen.findByRole("button", { name: "Skip to recommendations" })).toBeEnabled();
});
it("keeps keyboard users on the same question while they select a response", async () => {
  visit("/onboarding");
  const option = await screen.findByRole("button", { name: /Nature/ });
  option.focus();
  fireEvent.keyDown(option, { key: "Enter" });
  expect(screen.getByText(/Question 1 of/)).toBeInTheDocument();
});

it("shows a saved draft on Home without telling the traveler they have no trips", async () => {
  visit("/");
  expect(await screen.findByRole("link", { name: "Continue Planning" })).toBeInTheDocument();
  expect(screen.queryByText("No trips yet!")).toBeNull();
});
it("explains empty searches on Explore", async () => {
  vi.mocked(searchCities).mockResolvedValueOnce([]);
  visit("/explore");
  fireEvent.change(await screen.findByLabelText("Search destinations"), {
    target: { value: "Zzzzzz" },
  });
  expect(await screen.findByText(/No matches for/)).toBeInTheDocument();
});

it("defaults older profiles to Celsius and remembers Fahrenheit after reopening Profile", async () => {
  const old = emptyState();
  localStorage.setItem(
    "ans2sans:v3",
    JSON.stringify({ ...old, settings: { ...old.settings, temperatureUnit: undefined } }),
  );
  visit("/profile");
  expect(await screen.findByRole("radio", { name: /Celsius/ })).toBeChecked();
  fireEvent.click(screen.getByRole("radio", { name: /Fahrenheit/ }));
  cleanup();
  visit("/profile");
  expect(await screen.findByRole("radio", { name: /Fahrenheit/ })).toBeChecked();
  fireEvent.click(screen.getByRole("radio", { name: /Celsius/ }));
  expect(screen.getByRole("radio", { name: /Celsius/ })).toBeChecked();
});

it("suggests a route from the chosen travel modes for each distance", () => {
  expect(suggestMode(1, ["walk", "drive"])).toBe("walk");
  expect(suggestMode(5, ["walk", "drive"])).toBe("drive");
  expect(suggestMode(15, ["walk", "transit"])).toBe("transit");
  expect(suggestMode(1, ["transit"])).toBe("transit");
});

const cafe = {
  camis: "50169169",
  dba: "CAFFE PARADISO",
  building: "202",
  street: "ELIZABETH STREET",
  boro: "Manhattan",
  zipcode: "10012",
  latitude: "40.722007881843",
  longitude: "-73.994418958472",
  cuisine_description: "Coffee/Tea",
};

it("finds Caffe Paradiso without a map match, saves it and starts a trip with the café", async () => {
  const ny = {
    geoId: 5128581,
    name: "New York",
    country: "United States",
    countryCode: "US",
    region: "New York",
    lat: 40.71427,
    lng: -74.00597,
    timezone: "America/New_York",
    population: 8804190,
  };
  vi.mocked(searchCities).mockResolvedValueOnce([]).mockResolvedValueOnce([ny]);
  vi.mocked(buildCity).mockResolvedValueOnce({
    ...ny,
    id: "geo-5128581",
    image: "nyc.jpg",
    blurb: "NYC",
    overview: "NYC",
    tags: [],
    seasons: [],
    idealDays: "4",
    dailyCost: { budget: 60, moderate: 120, luxury: 300 },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (url.includes("data.cityofnewyork.us") ? [cafe, cafe] : { features: [] }),
    })),
  );
  visit("/explore");
  fireEvent.change(await screen.findByLabelText("Search destinations"), {
    target: { value: "caffè paradiso NYC" },
  });
  expect(await screen.findByText("Caffe Paradiso")).toBeInTheDocument();
  expect(screen.getByText(/202 Elizabeth Street, Manhattan/)).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledWith(
    expect.stringContaining("%24q=caffe+paradiso&"),
    expect.anything(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Save Caffe Paradiso" }));
  expect(await screen.findByRole("button", { name: "Unsave Caffe Paradiso" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  fireEvent.click(screen.getByRole("button", { name: "Plan a trip here" }));
  expect(await screen.findByText(/When are you going/)).toBeInTheDocument();
  const saved = JSON.parse(localStorage.getItem("ans2sans:v3")!);
  expect(saved.trips[0].places[0].placeId).toBe("nyc-50169169");
  expect(saved.places["nyc-50169169"].cityId).toBe("geo-5128581");
});

function seedNYTrip() {
  const city = {
    id: "ny-test",
    name: "New York",
    country: "United States",
    region: "New York",
    lat: 40.71427,
    lng: -74.00597,
    timezone: "America/New_York",
    image: "nyc.jpg",
    blurb: "NYC",
    overview: "NYC",
    tags: [],
    seasons: [],
    idealDays: "4",
    dailyCost: { budget: 60, moderate: 120, luxury: 300 },
  };
  const trip = newDraftTrip("ny-trip", city.id);
  trip.startDate = trip.endDate = "2027-06-12";
  trip.days = [{ date: trip.startDate, activities: [] }];
  localStorage.setItem(
    "ans2sans:v3",
    JSON.stringify({ ...emptyState(), cities: { [city.id]: city }, trips: [trip] }),
  );
}

it("adds the NYC café from must-visits and excludes distant namesakes", async () => {
  seedNYTrip();
  const london = {
    properties: {
      osm_id: 1,
      osm_type: "N",
      osm_key: "amenity",
      osm_value: "cafe",
      name: "Caffe Paradiso",
      city: "London",
      street: "Shad Thames",
    },
    geometry: { coordinates: [-0.075, 51.5] },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (url.includes("data.cityofnewyork.us") ? [cafe] : { features: [london] }),
    })),
  );
  visit("/trip/ny-trip/must-visit");
  fireEvent.change(await screen.findByLabelText("Search places"), {
    target: { value: "caffe paradiso" },
  });
  fireEvent.click(await screen.findByRole("button", { name: "Add Caffe Paradiso" }));
  expect(screen.queryByText(/Shad Thames/)).toBeNull();
  expect(screen.getByText("Selected (1)")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Continue to recommendations" })).toBeEnabled();
});

const soho = {
  properties: {
    osm_id: 12994798201,
    osm_type: "N",
    osm_key: "shop",
    osm_value: "cosmetics",
    name: "Glossier",
    housenumber: "72",
    street: "Spring Street",
    locality: "SoHo",
    district: "Manhattan",
    city: "New York",
    countrycode: "US",
  },
  geometry: { coordinates: [-73.9977363, 40.7224492] },
};
const brooklyn = {
  properties: {
    ...soho.properties,
    osm_id: 2839699879,
    housenumber: "77",
    street: "North 6th Street",
    locality: "Williamsburg",
    district: "Brooklyn",
  },
  geometry: { coordinates: [-73.9608119, 40.7189577] },
};

it("ranks the requested store branch first and adds it directly to an itinerary", async () => {
  seedNYTrip();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (url.includes("photon.komoot.io") ? { features: [brooklyn, soho] } : []),
    })),
  );
  visit("/trip/ny-trip/itinerary");
  fireEvent.click(await screen.findByRole("button", { name: "Add" }));
  fireEvent.change(screen.getByLabelText("Search places to add"), {
    target: { value: "glossier in soho in ny" },
  });
  const choices = await screen.findAllByRole("button", { name: "Add Glossier" });
  expect(choices).toHaveLength(2);
  expect(screen.getByText(/72 Spring Street, SoHo/)).toBeInTheDocument();
  fireEvent.click(choices[0]!);
  const saved = JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const id = saved.trips[0].days[0].activities[0].placeId;
  expect(saved.places[id]).toMatchObject({
    name: "Glossier",
    category: "Shopping",
    tags: ["Shopping"],
    lng: -73.9977363,
  });
});

it("adds an unlisted store after a traveler confirms a matching address", async () => {
  seedNYTrip();
  const building = {
    properties: { ...soho.properties, osm_key: "building", name: undefined },
    geometry: soho.geometry,
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (url.includes("photon.komoot.io") ? { features: [building] } : []),
    })),
  );
  visit("/trip/ny-trip/must-visit");
  fireEvent.change(await screen.findByLabelText("Search places"), {
    target: { value: "Sample shop" },
  });
  fireEvent.click(screen.getByText(/Add by address/));
  fireEvent.change(screen.getByLabelText(/Street address near/), {
    target: { value: "72 Spring Street" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Find address" }));
  expect(await screen.findByText(/72 Spring Street, SoHo/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Add to must-visits" }));
  const saved = JSON.parse(localStorage.getItem("ans2sans:v3")!);
  expect(saved.places[saved.trips[0].places[0].placeId]).toMatchObject({
    name: "Sample shop",
    category: "Shopping",
    source: "custom",
  });
});

it("resolves a neighborhood search by retrying the business name and saves the right store", async () => {
  seedNYTrip();
  vi.mocked(searchCities).mockResolvedValueOnce([]);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () =>
        url.includes("photon.komoot.io")
          ? { features: new URL(url).searchParams.get("q") === "Glossier" ? [brooklyn, soho] : [] }
          : [],
    })),
  );
  visit("/explore?q=Glossier%20in%20SoHo");
  expect(await screen.findByText(/72 Spring Street, SoHo/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Shopping" }));
  fireEvent.click(screen.getAllByRole("button", { name: "Save Glossier" })[0]!);
  expect(await screen.findByRole("button", { name: "Unsave Glossier" })).toBeInTheDocument();
  cleanup();
  visit("/bucket-list");
  fireEvent.click(await screen.findByRole("button", { name: "Stores" }));
  expect(screen.getByText(/72 Spring Street, SoHo/)).toBeInTheDocument();
});

it("reveals the same card after a swipe even when the next recommendation scores change", async () => {
  const trip = newDraftTrip("deck", "deck-city");
  const places = Object.fromEntries(
    ["A", "B", "C"].map((id) => [
      id,
      {
        id,
        cityId: trip.cityId,
        name: "Place " + id,
        category: id === "B" ? "Museum" : "Food",
        description: "Details for " + id,
        image: id + ".jpg",
        lat: 40,
        lng: -74,
        cost: 0,
        duration: 30,
        open: 9,
        close: 19,
        tags: [],
      },
    ]),
  );
  localStorage.setItem("ans2sans:v3", JSON.stringify({ ...emptyState(), trips: [trip], places }));
  visit("/trip/deck/swipe");
  const first = await screen.findByRole("article", { name: /Place A/ });
  const preview = screen.getByText("Details for B").closest("article")!;
  expect(preview).toHaveAttribute("inert");
  const pointer = (node: Element, type: string, x: number) => {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: 120 });
    Object.defineProperty(event, "pointerId", { value: 2 });
    fireEvent(node, event);
  };
  const end = (node: Element) => {
    const event = new Event("transitionend", { bubbles: true });
    Object.defineProperty(event, "propertyName", { value: "transform" });
    fireEvent(node, event);
  };
  first.setPointerCapture = vi.fn();
  pointer(first, "pointerdown", 100);
  pointer(first, "pointermove", 250);
  const deck = first.parentElement!;
  expect(deck.style.getPropertyValue("--swipe-duration")).toBe("0ms");
  expect(deck.style.getPropertyValue("--swipe-back")).not.toContain("scale(0.95)");
  pointer(first, "pointerup", 250);
  expect(deck.style.getPropertyValue("--swipe-duration")).toBe("240ms");
  expect(screen.getByRole("button", { name: "Skip" })).toBeDisabled();
  end(first);
  expect(screen.getByRole("article", { name: /Place B/ })).toBe(preview);
  expect(preview).not.toHaveAttribute("inert");
  expect(screen.getByText(/1 added/)).toBeInTheDocument();
  preview.setPointerCapture = vi.fn();
  pointer(preview, "pointerdown", 250);
  pointer(preview, "pointermove", 50);
  pointer(preview, "pointercancel", 50);
  end(preview);
  expect(screen.getByRole("article", { name: /Place B/ })).toBe(preview);
  pointer(preview, "pointerdown", 250);
  pointer(preview, "pointerup", 220);
  end(preview);
  expect(screen.getByRole("article", { name: /Place B/ })).toBe(preview);
  pointer(preview, "pointerdown", 250);
  pointer(preview, "pointermove", 40);
  pointer(preview, "pointerup", 40);
  end(preview);
  expect(screen.getByRole("article", { name: /Place C/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getByRole("article", { name: /Place B/ })).toBeInTheDocument();
});

it("keeps the full Bayard Street range even when the map only lists one building number", async () => {
  seedNYTrip();
  const address = "62-64 Bayard St, New York, NY 10013";
  const building = {
    properties: {
      osm_id: 250266965,
      osm_type: "W",
      osm_key: "building",
      osm_value: "yes",
      housenumber: "62",
      street: "Bayard Street",
      city: "New York",
      district: "Manhattan",
      postcode: "10013",
      countrycode: "US",
    },
    geometry: { coordinates: [-73.9978539, 40.7155786] },
  };
  const other = {
    ...building,
    properties: { ...building.properties, osm_id: 12, housenumber: "49" },
  };
  vi.mocked(searchCities).mockResolvedValueOnce([]);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (url.includes("photon.komoot.io") ? { features: [other, building] } : []),
    })),
  );
  visit("/explore?q=Mei%20Lai%20Xuan&category=Food&address=" + encodeURIComponent(address));
  expect(await screen.findByLabelText(/Place name/)).toHaveValue("Mei Lai Xuan");
  expect(screen.getByLabelText("Category")).toHaveValue("Food");
  expect(screen.getByLabelText("Street address and city")).toHaveValue(address);
  fireEvent.click(screen.getByRole("button", { name: "Find address" }));
  expect(await screen.findByText(/62 Bayard Street, Manhattan/)).toBeInTheDocument();
  expect(screen.queryByText(/49 Bayard Street/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Save to bucket list" }));
  const saved = JSON.parse(localStorage.getItem("ans2sans:v3")!);
  expect(saved.bucket[0].kind).toBe("restaurant");
  expect(saved.places[saved.bucket[0].refId]).toMatchObject({
    name: "Mei Lai Xuan",
    address,
    lat: 40.7155786,
    source: "custom",
  });
});

it("lets a traveler add an address without a name search or a directory match", async () => {
  seedNYTrip();
  visit("/trip/ny-trip/must-visit");
  fireEvent.click(await screen.findByText("Add by address"));
  const address = "12 Sample Street, New York";
  fireEvent.change(screen.getByLabelText(/Street address near/), { target: { value: address } });
  fireEvent.click(screen.getByRole("button", { name: "Find address" }));
  expect(await screen.findByText(/No matching street number/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Drop a pin" }));
  expect(screen.getByRole("button", { name: "Add to must-visits" })).toBeDisabled();
  await screen.findByText("Leaflet");
  fireEvent.click(screen.getByLabelText("Choose location on map"), { clientX: 1, clientY: 1 });
  fireEvent.click(screen.getByRole("button", { name: "Add to must-visits" }));
  const saved = JSON.parse(localStorage.getItem("ans2sans:v3")!);
  expect(saved.places[saved.trips[0].places[0].placeId]).toMatchObject({
    name: address,
    address,
    source: "custom",
  });
});

it("lets travelers find a pop-up, check its address and share a zero-minute wait", async () => {
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-18T17:00:00Z"));
  try {
    visit("/explore?popups=true");
    const filter = await screen.findByLabelText("Filter pop-ups");
    fireEvent.change(filter, { target: { value: "Blank Street" } });
    expect(screen.getByRole("link", { name: /Check live lines/ })).toHaveAttribute(
      "href",
      "https://www.whatisthislinefor.nyc/",
    );
    expect(await screen.findByText("No recent wait report")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Save pop-up"));
    expect(screen.getByDisplayValue("530 Fifth Avenue, New York, NY")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Report wait"));
    fireEvent.change(screen.getByLabelText(/Your current wait/), { target: { value: "0" } });
    fireEvent.click(screen.getByText("Share with travelers"));
    expect(await screen.findByText(/No wait reported/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("New York date"), { target: { value: "2026-12-19" } });
    expect(screen.queryByText("Report wait")).toBeNull();
    expect(screen.queryByText(/No wait reported/)).toBeNull();
  } finally {
    clock.mockRestore();
  }
});

it("shows free accommodation and restores the paid split when switching back", async () => {
  visit("/create-trip?tripId=test", 3);
  fireEvent.click(await screen.findByText("Own place"));
  fireEvent.click(screen.getByText("Split by category (optional)"));
  const stay = screen.getByRole("slider", { name: /Accommodation/ });
  expect(stay).toBeDisabled();
  expect(stay).toHaveValue("0");
  expect(screen.getByText("0% · $0")).toBeInTheDocument();
  fireEvent.click(screen.getByText("Hotel"));
  expect(stay).toBeEnabled();
  expect(stay).toHaveValue("40");
});

it("saves direct edits only to the selected day without an edit mode", async () => {
  seedNYTrip();
  const read = () => JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const state = read();
  const trip = state.trips[0];
  trip.endDate = "2027-06-13";
  trip.days.push({ date: trip.endDate, activities: [] });
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  visit("/trip/ny-trip/itinerary");
  fireEvent.click(await screen.findByRole("tab", { name: /Day 2/ }));
  expect(screen.queryByText(/Edit Day/)).toBeNull();
  fireEvent.change(screen.getByLabelText("Start time"), { target: { value: "10.5" } });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  fireEvent.click(screen.getByText(/Meal or café break/));
  const saved = read().trips[0];
  expect(saved.startHour).toBe(9);
  expect(saved.days[0]).toEqual(trip.days[0]);
  expect(saved.days[1]).toMatchObject({
    startHour: 10.5,
    activities: [{ kind: "meal", start: 630 }],
  });
  fireEvent.click(screen.getByRole("button", { name: "Edit activity" }));
  fireEvent.click(screen.getByRole("button", { name: "30 min" }));
  expect(read().trips[0].days[1].activities[0].duration).toBe(30);
  fireEvent.click(screen.getByRole("button", { name: "Remove activity" }));
  expect(read().trips[0].days[1].activities).toHaveLength(0);
  fireEvent.click(screen.getByRole("tab", { name: /Day 1/ }));
  expect(screen.getByLabelText("Start time")).toHaveValue("9");
  fireEvent.click(screen.getByRole("tab", { name: /Day 2/ }));
  expect(screen.getByLabelText("Start time")).toHaveValue("10.5");
});

it("shows zero planned costs for a single day with no stops or overnight stay", async () => {
  seedNYTrip();
  visit("/trip/ny-trip/budget");
  fireEvent.click(await screen.findByText("How is this calculated?"));
  expect(screen.getByText(/Walking is free/)).toBeInTheDocument();
  expect(screen.getByText(/spending limit you set/)).toBeInTheDocument();
  expect(screen.getByText("Estimated total").nextElementSibling).toHaveTextContent("$0");
});

it("previews the shorter trip and removes only the confirmed day", async () => {
  seedNYTrip();
  const read = () => JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const state = read();
  const trip = state.trips[0];
  trip.endDate = "2027-06-13";
  trip.days.push({ date: trip.endDate, activities: [] });
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  visit("/trip/ny-trip/itinerary");
  fireEvent.click(await screen.findByRole("tab", { name: /Day 2/ }));
  fireEvent.click(screen.getByText("Remove Day 2"));
  expect(screen.getByText(/New trip estimate/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("Keep day"));
  expect(read().trips[0].days).toEqual(trip.days);
  fireEvent.click(screen.getByText("Remove Day 2"));
  fireEvent.click(screen.getByText("Remove day"));
  expect(read().trips[0]).toMatchObject({ days: [trip.days[0]], endDate: trip.startDate });
  expect(screen.getByRole("tab", { name: /Day 1/ })).toHaveAttribute("aria-selected", "true");
  expect(screen.queryByText("Remove Day 1")).toBeNull();
});

it("saves a free ticket and restores the estimated price without moving the visit", async () => {
  seedNYTrip();
  const read = () => JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const state = read();
  state.places.met = {
    id: "met",
    name: "The Met",
    category: "Museum",
    cityId: "ny-test",
    description: "Museum",
    lat: 40.78,
    lng: -73.96,
    open: 10,
    close: 18,
    duration: 120,
    cost: 27,
    tags: [],
    image: "photo.jpg",
  };
  const visitStop = {
    id: "met-1",
    placeId: "met",
    kind: "place",
    duration: 120,
    start: 660,
    travelMin: 0,
    status: "pending",
  };
  state.trips[0].days[0].activities = [visitStop];
  state.trips[0].travelers = 2;
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  visit("/trip/ny-trip/itinerary");
  const edit = async () =>
    fireEvent.click(await screen.findByRole("button", { name: "Edit activity" }));
  const budget = () => screen.getByRole("link", { name: /Budget/ });
  await edit();
  const price = screen.getByLabelText(/Price per person/);
  fireEvent.change(price, { target: { value: "-1" } });
  expect(screen.getByRole("button", { name: "Save price" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Free" }));
  fireEvent.click(screen.getByRole("button", { name: "Save price" }));
  expect(read().trips[0].days[0].activities[0]).toEqual({ ...visitStop, costOverride: 0 });
  expect(budget()).toHaveTextContent("$0 est.");
  await edit();
  expect(screen.getByLabelText(/Price per person/)).toHaveValue("0");
  fireEvent.click(screen.getByRole("button", { name: "Use estimate" }));
  fireEvent.click(screen.getByRole("button", { name: "Save price" }));
  expect(budget()).toHaveTextContent("$54 est.");
  expect(read().trips[0].days[0].activities[0]).toEqual(visitStop);
});

it("counts selected food and attractions once and hides the manual meal spacing control", async () => {
  seedNYTrip();
  const read = () => JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const state = read();
  const stops = ["Park", "Museum", "Store", "Gallery", "Noodles", "Pizza"];
  state.trips[0].days[0].activities = stops.map((name, i) => {
    const id = "food-test-" + i;
    const duration = i < 4 ? 90 : 45;
    state.places[id] = {
      id,
      name,
      duration,
      category: i < 4 ? "Museum" : "Food",
      cityId: "ny-test",
      description: name,
      lat: 40.72,
      lng: -74,
      open: 0,
      close: 24,
      cost: 10,
      tags: [],
      image: "photo.jpg",
    };
    return {
      id,
      placeId: id,
      start: 540 + i * 90,
      kind: "place",
      duration,
      travelMin: 0,
      status: "pending",
    };
  });
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  visit("/trip/ny-trip/itinerary");
  await screen.findByLabelText("Start time");
  expect(screen.queryByRole("button", { name: "Space out meals" })).toBeNull();
  const budget = screen.getByRole("link", { name: /Budget/ });
  expect(budget).toHaveTextContent("$60 est. of $2,000");
  fireEvent.click(budget);
  fireEvent.click(await screen.findByText("How is this calculated?"));
  expect(screen.getByText("Estimated total").nextElementSibling).toHaveTextContent("$60");
  expect(screen.getByText(/Listed restaurant/).parentElement).toHaveTextContent("$20");
  expect(screen.getByText(/Listed admission/).parentElement).toHaveTextContent("$40");
});

it("maps the selected day and navigates to a chosen stop from the device location", async () => {
  seedNYTrip();
  const state = JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const trip = state.trips[0];
  trip.endDate = "2027-06-13";
  const activities = ["Visited museum", "Skipped shop", "Next park", "Dinner spot"].map(
    (name, i) => {
      const id = "day-map-" + i;
      state.places[id] = {
        id,
        name,
        duration: 45,
        category: "Museum",
        cityId: "ny-test",
        description: name,
        lat: 40 + i / 10,
        lng: -74,
        open: 0,
        close: 24,
        cost: 5,
        tags: [],
        image: "photo.jpg",
      };
      return {
        id,
        placeId: id,
        start: 540 + i * 90,
        kind: "place",
        duration: 45,
        travelMin: 0,
        status: i === 0 ? "done" : i === 1 ? "skipped" : "pending",
      };
    },
  );
  trip.days.push({ date: trip.endDate, activities });
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  visit("/trip/ny-trip/itinerary", 1, trip);
  fireEvent.click(await screen.findByRole("tab", { name: /Day 2/ }));
  expect(screen.queryByLabelText("Map of stops")).toBeNull();
  expect(screen.queryByText(/map & directions/i)).toBeNull();
  const mapTab = screen.getByRole("link", { name: "Map" });
  await waitFor(() => expect(mapTab.getAttribute("href")).toContain("day=1"));
  fireEvent.click(mapTab);
  expect(await screen.findByLabelText("Map of stops")).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Navigate to Next park in Google Maps" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Dinner spot/ }));
  fireEvent.click(screen.getByRole("button", { name: "Transit" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Transit" })).toHaveAttribute("aria-pressed", "true"),
  );
  const link = screen.getByRole("link", { name: "Navigate to Dinner spot in Google Maps" });
  const params = new URL(link.getAttribute("href")!).searchParams;
  expect(params.get("destination")).toBe("40.3,-74");
  expect(params.has("origin")).toBe(false);
  expect(params.get("dir_action")).toBe("navigate");
  expect(params.get("travelmode")).toBe("transit");

  expect(await screen.findByText("Day 2 itinerary")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "Itinerary" }));
  expect(await screen.findByRole("tab", { name: /Day 2/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

it.each([1, 2])(
  "shows the planned count of %i travelers even with one group member",
  async (travelers) => {
    seedNYTrip();
    const state = JSON.parse(localStorage.getItem("ans2sans:v3")!);
    state.trips[0].travelers = travelers;
    state.trips[0].group = {
      members: [{ id: "me", name: "You", role: "organizer", color: "chart-1" }],
      inviteCode: "TEST",
      suggestions: [],
      finalized: false,
    };
    localStorage.setItem("ans2sans:v3", JSON.stringify(state));
    visit("/trip/ny-trip/itinerary");
    expect(
      await screen.findByText(travelers === 1 ? "1 traveler" : "2 travelers"),
    ).toBeInTheDocument();
    expect(screen.queryByText("1 travelers")).toBeNull();
    const group = screen.getByRole("link", { name: /Group/ });
    expect(group).toHaveTextContent(`${travelers} traveler`);
    expect(group).toHaveAttribute("href", "/trip/ny-trip/group");
  },
);

it("finds a show in Explore and schedules a location on the chosen day", async () => {
  seedNYTrip();
  const read = () => JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const state = read();
  const t = state.trips[0];
  t.name = "NYC with friends";
  t.status = "planned";
  t.startDate = t.days[0].date = "2099-06-12";
  t.endDate = "2099-06-13";
  t.days.push({ date: t.endDate, startHour: 11, activities: [] });
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  visit("/explore");
  fireEvent.click(await screen.findByText("Movie & TV filming locations"));
  fireEvent.change(screen.getByLabelText("Search movies and shows"), {
    target: { value: "friends" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Find" }));
  expect(screen.getByText("Friends apartment exterior")).toBeInTheDocument();
  fireEvent.click(screen.getByText("Add to trip"));
  fireEvent.click(screen.getByRole("button", { name: /Day 2 · June 13/ }));
  const result = read();
  const trip = result.trips[0];
  expect(trip.days[0]).toEqual(t.days[0]);
  const stop = trip.days[1].activities[0];
  expect(stop.start).toBe(660);
  expect(result.places[stop.placeId]).toMatchObject({
    cityId: "ny-test",
    film: { title: "Friends" },
  });
  expect(trip.places[0].placeId).toBe(stop.placeId);
  fireEvent.click(screen.getByText("Add to trip"));
  expect(screen.getByText("Already added to Day 2")).toBeInTheDocument();
});

it("adds a filming location directly to must-visits", async () => {
  seedNYTrip();
  visit("/trip/ny-trip/must-visit");
  fireEvent.click(await screen.findByText("Movie & TV filming locations"));
  fireEvent.click(screen.getByText("Gossip Girl"));
  expect(screen.getByText("Grand Central Terminal")).toBeInTheDocument();
  fireEvent.click(screen.getAllByText("Add to must-visits")[0]!);
  const state = JSON.parse(localStorage.getItem("ans2sans:v3")!);
  expect(state.places[state.trips[0].places[0].placeId].film.title).toBe("Gossip Girl");
  expect(screen.getByText("Added")).toBeDisabled();
});

it("adds a filming stop through the day's Add menu", async () => {
  seedNYTrip();
  visit("/trip/ny-trip/itinerary");
  fireEvent.click(await screen.findByRole("button", { name: "Add" }));
  fireEvent.click(screen.getByText("Movie & TV filming locations"));
  fireEvent.click(screen.getByText("Only Murders in the Building"));
  fireEvent.click(screen.getByRole("button", { name: "Add to Day 1" }));
  expect(screen.getByText("The Belnord")).toBeInTheDocument();
  expect(screen.getByText(/Only Murders in the Building · The exterior/)).toBeInTheDocument();
});

it("uses live search for other titles and limits trip results to nearby locations", async () => {
  seedNYTrip();
  filmApi.session.mockResolvedValueOnce({ user: null, ai: true });
  const spot = {
    id: "live-spot",
    name: "Local scene",
    cityId: "pending:New York|United States",
    lat: 40.72,
    lng: -74,
    film: { title: "Test Series", kind: "TV", scene: "Opening scene" },
    source: "ai",
  };
  filmApi.search.mockResolvedValueOnce({
    title: "Test Series",
    places: [spot, { ...spot, id: "far", name: "Distant scene", lat: 51.5, lng: 0 }],
  });
  visit("/trip/ny-trip/must-visit");
  fireEvent.click(await screen.findByText("Movie & TV filming locations"));
  fireEvent.change(screen.getByLabelText("Search movies and shows"), {
    target: { value: "Test Series" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Find" }));
  expect(await screen.findByText("Local scene")).toBeInTheDocument();
  expect(screen.queryByText("Distant scene")).toBeNull();
  expect(filmApi.search).toHaveBeenCalledWith("Test Series", "New York, United States");
});

it("previews six hidden gems, then filters the full list and keeps filters when viewing a place", async () => {
  seedNYTrip();
  const state = JSON.parse(localStorage.getItem("ans2sans:v3")!);
  for (let i = 1; i <= 9; i++) {
    const id = "gem-" + i;
    state.places[id] = {
      id,
      name: "Spot " + i,
      category: i % 2 ? "Nature" : "Museum",
      cityId: "ny-test",
      lat: 40.7,
      lng: -74,
      image: "gem.jpg",
      open: 8,
      close: 20,
      description: i === 7 ? "SoHo garden" : "Other",
      tags: i === 9 ? [] : ["Hidden gems"],
      duration: i === 7 ? 45 : 90,
      cost: i > 5 ? 0 : 25,
    };
  }
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  visit("/explore");
  const more = await screen.findByRole("link", { name: "View more" });
  expect(screen.getAllByRole("button", { name: /View Spot/ })).toHaveLength(6);
  fireEvent.click(more);
  expect(await screen.findByText("8 of 8 places")).toBeInTheDocument();
  expect(screen.queryByText("Spot 9")).toBeNull();
  fireEvent.change(screen.getByLabelText("City"), { target: { value: "ny-test" } });
  fireEvent.change(screen.getByLabelText("Category"), { target: { value: "Nature" } });
  expect(screen.getByText("4 of 8 places")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Price per person"), { target: { value: "free" } });
  fireEvent.change(screen.getByLabelText("Visit length"), { target: { value: "short" } });
  fireEvent.change(screen.getByLabelText("Search hidden gems"), { target: { value: "soho" } });
  expect(screen.getByText("1 of 8 places")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "View Spot 7" }));
  expect(screen.getByRole("dialog", { name: "Spot 7" })).toBeInTheDocument();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.getByLabelText("Search hidden gems")).toHaveValue("soho");
  fireEvent.click(screen.getByText("Saved only"));
  expect(screen.getByText("No matching gems")).toBeInTheDocument();
  fireEvent.click(screen.getByText("Clear filters"));
  expect(screen.getByText("8 of 8 places")).toBeInTheDocument();
});

it("adds Times Square from a joined plural search even without map results", async () => {
  seedNYTrip();
  visit("/trip/ny-trip/must-visit");
  fireEvent.change(await screen.findByLabelText("Search places"), {
    target: { value: "timesquares" },
  });
  fireEvent.click(await screen.findByRole("button", { name: "Add Times Square" }));
  const saved = JSON.parse(localStorage.getItem("ans2sans:v3")!);
  expect(saved.places[saved.trips[0].places[0].placeId]).toMatchObject({
    name: "Times Square",
    category: "Landmark",
    lat: 40.75726,
    lng: -73.98601,
  });
});

it("lets travelers expand a day search beyond the trip radius and add a public square", async () => {
  seedNYTrip();
  const square = {
    properties: {
      osm_id: 123,
      osm_type: "W",
      osm_key: "place",
      osm_value: "square",
      name: "Trafalgar Square",
      city: "London",
      country: "United Kingdom",
    },
    geometry: { coordinates: [-0.128, 51.508] },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () =>
        url.includes("photon.komoot.io") ? { features: url.includes("bbox=") ? [] : [square] } : [],
    })),
  );
  visit("/trip/ny-trip/itinerary");
  fireEvent.click(await screen.findByRole("button", { name: "Add" }));
  fireEvent.change(screen.getByLabelText("Search places to add"), {
    target: { value: "Trafalgar Square" },
  });
  fireEvent.click(await screen.findByRole("button", { name: "Search worldwide" }));
  fireEvent.click(await screen.findByRole("button", { name: "Add Trafalgar Square" }));
  const saved = JSON.parse(localStorage.getItem("ans2sans:v3")!);
  expect(saved.places[saved.trips[0].days[0].activities[0].placeId]).toMatchObject({
    name: "Trafalgar Square",
    category: "Landmark",
    lng: -0.128,
  });
});

function mockNYCGeoSearchOnly() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("photon.komoot.io")) throw Error("offline");
      return {
        ok: true,
        json: async () =>
          url.includes("geosearch.planninglabs.nyc")
            ? {
                features: [
                  {
                    properties: {
                      gid: "nycpad:venue:181582",
                      name: "ROOSEVELT ISLAND",
                      borough: "Manhattan",
                      postalcode: "10044",
                    },
                    geometry: { coordinates: [-73.94954, 40.76232] },
                  },
                ],
              }
            : [],
      };
    }),
  );
}

it("finds Roosevelt Island by name in the address form when the global map service is down", async () => {
  seedNYTrip();
  mockNYCGeoSearchOnly();
  visit("/trip/ny-trip/must-visit");
  fireEvent.click(await screen.findByText("Add by address"));
  fireEvent.change(screen.getByLabelText(/Place name/), { target: { value: "roosevelt island" } });
  fireEvent.click(screen.getByRole("button", { name: "Find place" }));
  expect(await screen.findByText(/Roosevelt Island, Manhattan/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Add to must-visits" }));
  const saved = JSON.parse(localStorage.getItem("ans2sans:v3")!);
  expect(saved.places[saved.trips[0].places[0].placeId]).toMatchObject({
    name: "Roosevelt Island",
    category: "Landmark",
    lat: 40.76232,
    lng: -73.94954,
  });
});

it("offers Roosevelt Island directly in NYC place search when Photon fails", async () => {
  seedNYTrip();
  mockNYCGeoSearchOnly();
  visit("/trip/ny-trip/must-visit");
  fireEvent.change(await screen.findByLabelText("Search places"), {
    target: { value: "roosevelt island" },
  });
  fireEvent.click(await screen.findByRole("button", { name: "Add Roosevelt Island" }));
  expect(screen.getByText("Selected (1)")).toBeInTheDocument();
});

it("repairs the 3 PM café gap and updates arrivals after duration edits, reordering and deletion", async () => {
  seedNYTrip();
  const state = JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const trip = state.trips[0];
  trip.startHour = 10;
  trip.transport = "walk";
  const base = {
    cityId: trip.cityId,
    image: "place.jpg",
    description: "Test",
    lat: 40.72,
    lng: -74,
    tags: [],
    cost: 0,
    close: 20,
  };
  state.places = {
    genesis: {
      ...base,
      id: "genesis",
      name: "Genesis House",
      category: "Landmark",
      duration: 60,
      open: 10.75,
    },
    paradiso: {
      ...base,
      id: "paradiso",
      name: "Caffe Paradiso",
      category: "Food",
      duration: 30,
      open: 8,
      lat: 40.7315,
    },
  };
  trip.days[0].activities = [
    {
      id: "a",
      kind: "place",
      placeId: "genesis",
      start: 645,
      travelMin: 0,
      duration: 60,
      status: "pending",
    },
    {
      id: "b",
      kind: "place",
      placeId: "paradiso",
      start: 900,
      travelMin: 20,
      duration: 30,
      status: "pending",
      meal: "snack",
    },
  ];
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  visit("/trip/ny-trip/itinerary");
  expect(await screen.findByText("Arrive 12:05 PM")).toBeInTheDocument();
  expect(screen.getByText("Leave 12:35 PM")).toBeInTheDocument();
  expect(screen.getByText(/45 min free · opens at 10:45 AM/)).toBeInTheDocument();
  fireEvent.click(screen.getAllByLabelText("Edit activity")[0]!);
  fireEvent.click(screen.getByRole("button", { name: "1h 30m" }));
  expect(screen.getByText("Arrive 12:35 PM")).toBeInTheDocument();
  fireEvent.click(screen.getAllByLabelText("Move earlier")[1]!);
  expect(screen.getByText("Arrive 10:00 AM")).toBeInTheDocument();
  expect(screen.getByText("Arrive 10:50 AM")).toBeInTheDocument();
  fireEvent.click(screen.getAllByLabelText("Remove activity")[0]!);
  expect(screen.getByText("Arrive 10:45 AM")).toBeInTheDocument();
});

it("only requests location on tap, ranks coffee by vibe, and saves a nearby match", async () => {
  seedNYTrip();
  const locate = vi.fn((success) =>
    success({ coords: { latitude: 40.71427, longitude: -74.00597 } }),
  );
  const old = Object.getOwnPropertyDescriptor(navigator, "geolocation");
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition: locate },
  });
  try {
    const places = [
      { name: "Corner Coffee", amenity: "cafe" },
      { name: "Garden Café", amenity: "cafe", outdoor_seating: "yes" },
      { name: "Dinner House", amenity: "restaurant" },
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => ({
        ok: true,
        json: async () =>
          url.includes("overpass")
            ? {
                elements: places.map((tags, id) => ({
                  id,
                  type: "node",
                  lat: (40715 + id * 2) / 1000,
                  lon: -74.006,
                  tags: { ...tags, "addr:city": "New York" },
                })),
              }
            : [],
      })),
    );
    visit("/food");
    fireEvent.click(await screen.findByRole("button", { name: "Coffee" }));
    fireEvent.click(screen.getByRole("button", { name: "Outdoor seating" }));
    expect(locate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Use my location" }));
    expect((await screen.findAllByRole("heading", { level: 3 }))[0]).toHaveTextContent(
      "Garden Café",
    );
    expect(screen.queryByText("Dinner House")).toBeNull();
    expect(screen.getAllByRole("link", { name: "Directions" })[0]).toHaveAttribute(
      "href",
      expect.stringContaining("40.717,-74.006"),
    );
    fireEvent.click(screen.getByLabelText("Save Garden Café"));
    expect(await screen.findByLabelText("Unsave Garden Café")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Meal" }));
    expect(screen.getByText("Dinner House")).toBeInTheDocument();
    expect(screen.queryByText("Garden Café")).toBeNull();
  } finally {
    if (old) Object.defineProperty(navigator, "geolocation", old);
    else Reflect.deleteProperty(navigator, "geolocation");
  }
});

it("uses a trip destination and NYC listings when location and the map service are unavailable", async () => {
  seedNYTrip();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: url.includes("data.cityofnewyork"),
      json: async () => [{ ...cafe, latitude: "40.715", longitude: "-74.006" }],
    })),
  );
  visit("/food");
  fireEvent.click(await screen.findByRole("button", { name: "Use my location" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/search for a city/i);
  fireEvent.click(screen.getByRole("button", { name: "New York" }));
  expect(await screen.findByText("Caffe Paradiso")).toBeInTheDocument();
});

it.each(["offline", "empty", "outside radius"])(
  "finds Edison meals from device coordinates when the first source is %s",
  async (scenario) => {
    seedNYTrip();
    const tiles = await import("@/services/food-tiles");
    const { describeFood } = await import("@/services/food");
    const nearby = vi
      .spyOn(tiles, "tileFood")
      .mockImplementation(async (center, _signal, radius) => [
        describeFood({
          ...center,
          id: "edison-1",
          name: "Edison Grill",
          kind: "restaurant",
          category: "Food",
          countryCode: "US",
          address: "Edison",
        }),
        ...(radius === 2
          ? [
              describeFood({
                ...center,
                lat: 40.54,
                id: "edison-2",
                name: "Further Grill",
                kind: "restaurant",
                category: "Food",
                countryCode: "US",
                address: "Edison",
              }),
            ]
          : []),
      ]);
    const old = Object.getOwnPropertyDescriptor(navigator, "geolocation");
    const locate = vi.fn((success) =>
      success({ coords: { latitude: 40.51912, longitude: -74.41212, accuracy: 850 } }),
    );
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition: locate },
    });
    const requests = vi.fn(async (url: string) => ({
      ok: scenario !== "offline" && url.includes("overpass"),
      json: async () => ({
        elements:
          scenario === "outside radius"
            ? [
                {
                  id: 11,
                  type: "node",
                  lat: 40.8,
                  lon: -74.5,
                  tags: { name: "Far Away", amenity: "restaurant" },
                },
              ]
            : [],
      }),
    }));
    vi.stubGlobal("fetch", requests);
    try {
      visit("/food");
      fireEvent.click(await screen.findByRole("button", { name: "Meal" }));
      fireEvent.click(screen.getByRole("button", { name: "Use my location" }));
      expect(await screen.findByText("Edison Grill")).toBeInTheDocument();
      expect(screen.getByText(/may be off by/)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Check location on map" })).toHaveAttribute(
        "href",
        expect.stringContaining("40.519,-74.412"),
      );
      expect(locate).toHaveBeenCalledWith(
        expect.any(Function),
        expect.any(Function),
        expect.objectContaining({ maximumAge: 0, enableHighAccuracy: true }),
      );
      expect(requests.mock.calls.some(([url]) => url.includes("cityofnewyork"))).toBe(false);
      expect(screen.queryByText("Far Away")).toBeNull();
      fireEvent.change(screen.getByLabelText("Search radius"), { target: { value: "2" } });
      expect(await screen.findByText("Further Grill")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Refresh location" }));
      expect(locate).toHaveBeenCalledTimes(2);
    } finally {
      nearby.mockRestore();
      if (old) Object.defineProperty(navigator, "geolocation", old);
      else Reflect.deleteProperty(navigator, "geolocation");
    }
  },
);

it("keeps personal notes with a place after moving days and supports clearing them", async () => {
  seedNYTrip();
  const read = () => JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const state = read();
  const trip = state.trips[0];
  trip.endDate = "2027-06-13";
  trip.days.push({ date: trip.endDate, activities: [] });
  state.places.cafe = {
    id: "cafe",
    cityId: trip.cityId,
    name: "Lunch Café",
    category: "Food",
    image: "cafe.jpg",
    description: "Lunch spot",
    lat: 40.72,
    lng: -74,
    tags: [],
    cost: 12,
    open: 8,
    close: 20,
    duration: 60,
  };
  trip.days[0].activities = [
    {
      id: "visit",
      kind: "place",
      placeId: "cafe",
      start: 720,
      duration: 60,
      travelMin: 0,
      status: "pending",
    },
  ];
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  visit("/trip/ny-trip/itinerary");
  const edit = async () =>
    fireEvent.click(await screen.findByRole("button", { name: "Edit activity" }));
  const field = () => screen.getByLabelText("Note for this place");
  await edit();
  fireEvent.change(field(), { target: { value: "Lunch here. Try the pasta." } });
  fireEvent.click(screen.getByRole("button", { name: "Save note" }));
  expect(screen.getByText("Lunch here. Try the pasta.")).toBeInTheDocument();
  expect(read().trips[0].days[0].activities[0].start).toBe(720);
  const { toShared } = await import("@/lib/group");
  expect(toShared(read().trips[0], () => undefined, undefined)).not.toHaveProperty("placeNotes");
  await edit();
  expect(field()).toHaveValue("Lunch here. Try the pasta.");
  fireEvent.change(field(), { target: { value: "Bring a jacket." } });
  fireEvent.click(screen.getByRole("button", { name: /^Day 2/ }));
  fireEvent.click(screen.getByRole("tab", { name: /Day 2/ }));
  expect(screen.getByText("Bring a jacket.")).toBeInTheDocument();
  await edit();
  fireEvent.change(field(), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Remove note" }));
  expect(read().trips[0].placeNotes).toEqual({});
  expect(screen.queryByText("Bring a jacket.")).toBeNull();
});

it("shows the selected day’s wind in mph without fetching a second current weather card", async () => {
  const { localISO, addDays } = await import("@/lib/dates");
  seedNYTrip();
  const state = JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const trip = state.trips[0];
  const today = localISO(new Date());
  const time = [today, addDays(today, 1), addDays(today, 2)];
  trip.startDate = today;
  trip.endDate = time[2];
  trip.days = time.map((date) => ({ date, activities: [] }));
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  const request = vi.fn(async (_url: string) => ({
    ok: true,
    json: async () => ({
      daily: {
        time,
        weather_code: [3, 3, 3],
        temperature_2m_max: [7, 8, 7],
        temperature_2m_min: [3, 2, 1],
        precipitation_sum: [0, 0, 0],
        precipitation_probability_max: [40, 20, 0],
        wind_speed_10m_max: [17.3, 0, null],
      },
    }),
  }));
  vi.stubGlobal("fetch", request);
  visit("/trip/ny-trip/itinerary");
  expect(await screen.findByText(/Wind up to 17 mph/)).toHaveTextContent("40% chance of rain");
  expect(screen.queryByText(/Right now in/)).toBeNull();
  expect(request.mock.calls.some(([url]) => url.includes("current="))).toBe(false);
  expect(
    request.mock.calls.some(
      ([url]) => url.includes("wind_speed_10m_max") && url.includes("wind_speed_unit=mph"),
    ),
  ).toBe(true);
  fireEvent.click(screen.getByRole("tab", { name: /Day 2/ }));
  expect(screen.getByText(/Wind up to 0 mph/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: /Day 3/ }));
  expect(screen.queryByText(/Wind up to/)).toBeNull();
});

it("checks in at the chosen stop with a photo and includes it in the Memories scrapbook", async () => {
  seedNYTrip();
  const read = () => JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const state = read();
  const trip = state.trips[0];
  trip.status = "planned";
  trip.startDate = "2020-06-12";
  trip.endDate = "2020-06-13";
  trip.days = ["first", "last"].map((id, i) => {
    state.places[id] = {
      id,
      cityId: trip.cityId,
      name: i ? "Sunset Café" : "Museum",
      category: "Landmark",
      image: "place.jpg",
      description: "Test",
      tags: [],
      lat: 40.73,
      lng: -74,
      open: 8,
      close: 18,
      cost: 0,
    };
    return {
      date: i ? trip.endDate : trip.startDate,
      activities: [
        {
          id,
          kind: "place",
          placeId: id,
          start: 600,
          duration: 60,
          travelMin: 0,
          status: i ? "pending" : "skipped",
        },
      ],
    };
  });
  state.user = { id: "traveler", name: "Test" };
  filmApi.session.mockResolvedValueOnce({ user: state.user, ai: false });
  filmApi.upload
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce("/api/photos/sample");
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  const services = await import("@/services");
  const compress = vi
    .spyOn(services, "compressImage")
    .mockResolvedValue("data:image/jpeg;base64,/9j/test");
  try {
    visit("/trip/ny-trip/itinerary?day=1");
    fireEvent.click(await screen.findByRole("link", { name: "Add photo for Sunset Café" }));
    await screen.findByText("Photo check-in");
    expect(screen.queryByRole("button", { name: "Save Check-In" })).toBeNull();
    expect(screen.getByLabelText("Take photo")).toHaveAttribute("capture", "environment");
    fireEvent.change(screen.getByLabelText("Upload photo"), {
      target: { files: [new File(["test"], "trip.jpg", { type: "image/jpeg" })] },
    });
    fireEvent.change(await screen.findByLabelText("Caption"), {
      target: { value: "Our last lunch" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Check-In" }));
    fireEvent.click(await screen.findByRole("button", { name: "Save Check-In" }));
    expect(read().trips[0].photos).toHaveLength(0);
    expect(read().trips[0].days[1].activities[0].status).toBe("pending");
    expect(await screen.findByText(/1 of 2 places visited/)).toBeInTheDocument();
    expect(read().trips[0].photos[0]).toMatchObject({
      day: 1,
      activityId: "last",
      placeId: "last",
      caption: "Our last lunch",
      src: "/api/photos/sample",
    });
    fireEvent.click(screen.getByRole("link", { name: "View Memories" }));
    fireEvent.click(await screen.findByRole("link", { name: "Scrapbook" }));
    fireEvent.click(await screen.findByRole("button", { name: "Next page" }));
    expect(screen.getAllByText("Our last lunch").length).toBeGreaterThan(0);
    expect(read().trips[0].days[0].activities[0].status).toBe("skipped");
  } finally {
    compress.mockRestore();
  }
});

it("decorates one scrapbook page and keeps personal uploads separate from visits", async () => {
  seedNYTrip();
  const read = () => JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const state = read();
  const trip = state.trips[0];
  trip.status = "planned";
  trip.startDate = "2020-06-12";
  trip.endDate = "2020-06-13";
  state.user = { id: "traveler", name: "Test" };
  filmApi.session.mockResolvedValueOnce({ user: state.user, ai: false });
  filmApi.upload.mockResolvedValueOnce("/api/photos/ticket");
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  const services = await import("@/services");
  const compress = vi
    .spyOn(services, "compressImage")
    .mockResolvedValue("data:image/png;base64,test");
  try {
    visit("/trip/ny-trip/scrapbook");
    const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
    fireEvent.click(await screen.findByRole("button", { name: "Customize" }));
    const checked = () => screen.getByRole("button", { name: "Select Red gingham corner" });
    expect(checked()).toHaveStyle({
      left: "0px",
      bottom: "0px",
      transform: "translate(-12%,14%) rotate(0deg)",
    });
    click("Select Red gingham corner");
    const adjust = (label: string, times: number) => {
      const handle = screen.getByRole("button", { name: label + " selected item" });
      expect(handle.closest(".print-page")).toBeTruthy();
      for (let i = 0; i < times; i++) fireEvent.keyDown(handle, { key: "ArrowRight" });
    };
    adjust("Resize", 13);
    expect(checked()).toHaveStyle({ width: "35%", bottom: "0px" });
    fireEvent.keyDown(checked(), { key: "ArrowRight" });
    expect(checked().style.bottom).toBe("");
    click("Fit to bottom left");
    expect(checked()).toHaveStyle({ width: "35%", bottom: "0px" });
    click("Design");
    click("Blue camera roll");
    expect(
      screen.getByRole("button", { name: "Select Blue gingham corner" }).querySelector("img"),
    ).toHaveStyle({ transform: "scaleY(-1)" });
    click("Stickers");
    fireEvent.change(screen.getByLabelText("Sticker collection"), {
      target: { value: "Stars & flowers" },
    });
    expect(screen.getByText("Pink hibiscus")).toBeInTheDocument();
    click("Add Pink hibiscus");
    expect(screen.getByLabelText("Selected decoration")).toHaveDisplayValue(/Pink hibiscus/);
    fireEvent.keyDown(screen.getByRole("button", { name: "Select Pink hibiscus" }), {
      key: "ArrowRight",
    });
    adjust("Rotate", 7);
    click("Design");
    click("Film negatives");
    const cover = () => read().trips[0].scrapbook.designs.cover;
    expect(cover().frame).toBe("film");
    expect(cover().pieces.at(-1)).toMatchObject({ x: 51, angle: 35 });
    click("Stickers");
    const file = new File(["test"], "ticket.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText("Upload a sticker"), { target: { files: [file] } });
    await screen.findByRole("button", { name: "Select ticket.png" });
    expect(compress).toHaveBeenCalledWith(file, 600, "image/png");
    await waitFor(() => expect(cover().pieces.at(-1).src).toBe("/api/photos/ticket"));
    expect(read().trips[0].photos).toEqual(trip.photos);
    click("Next page");
    expect(screen.queryByRole("button", { name: "Select ticket.png" })).toBeNull();
    click("Previous page");
    click("Select ticket.png");
    click("Remove decoration");
    expect(cover().pieces).toHaveLength(4);
    click("Letters");
    click("Add letter N");
    click("Cherry red");
    click("Add number 2");
    expect(cover().pieces.slice(-2)).toMatchObject([
      { letter: "N", ink: "wine" },
      { letter: "2", ink: "wine" },
    ]);
    click("Design");
    click("Vinyl & burgundy");
    expect(cover().frame).toBe("merlot");
    expect(
      screen.getByLabelText("Select Cherry red number 2").querySelector("svg[data-bubble]"),
    ).toHaveAttribute("data-bubble", "2");
    expect(cover().pieces).toHaveLength(6);
    const search = screen.getByRole("searchbox", { name: "Search templates" });
    fireEvent.change(search, { target: { value: "NYC" } });
    click("Yellow cab");
    expect(cover().frame).toBe("cab");
    click("Stickers");
    fireEvent.change(screen.getByLabelText("Sticker collection"), {
      target: { value: "New York" },
    });
    click("Add Yellow taxi");
    adjust("Resize", 11);
    click("Design");
    fireEvent.change(screen.getByLabelText("Search templates"), { target: { value: "Monet" } });
    click("Monet’s garden");
    expect(cover().frame).toBe("garden");
    click("Undo");
    expect(cover().frame).toBe("cab");
    click("Redo");
    expect(cover().frame).toBe("garden");
    expect(cover().pieces.at(-1)).toMatchObject({ clipping: "City cab", size: 31 });
    expect(screen.getByLabelText("Select Yellow taxi").querySelector("image")).toHaveAttribute(
      "href",
      "/scrapbook/sheets/34.jpg",
    );
    click("Select Yellow taxi");
    click("Delete selected item");
    expect(screen.queryByLabelText("Select Yellow taxi")).toBeNull();
    fireEvent.keyDown(window, { key: "z", metaKey: true });
    expect(cover().pieces.at(-1)).toMatchObject({ clipping: "City cab", size: 31 });
    fireEvent.keyDown(window, { key: "z", ctrlKey: true, shiftKey: true });
    expect(screen.queryByLabelText("Select Yellow taxi")).toBeNull();
    click("Undo");
    click("Notes");
    expect(screen.queryByLabelText("Search templates")).toBeNull();
    fireEvent.change(screen.getByLabelText("Scrapbook title"), {
      target: { value: "Our city break" },
    });
    expect(read().trips[0].scrapbook.title).toBe("Our city break");
    fireEvent.click(screen.getByLabelText("Move title"));
    adjust("Rotate", 1);
    expect(read().trips[0].scrapbook.photoPositions.cover["@title"].angle).toBe(5);
    fireEvent.keyDown(screen.getByLabelText("Scrapbook title"), { key: "Backspace" });
    expect(screen.getByLabelText("Move title")).toBeVisible();
    fireEvent.keyDown(window, { key: "Delete" });
    expect(screen.queryByLabelText("Move title")).toBeNull();
    fireEvent.click(screen.getByText("Removed from this page (1)"));
    click("Restore title");
    fireEvent.click(screen.getByLabelText("Move title"));
    click("Reset selected item");
    const picker = screen.getByLabelText("Scrapbook page") as HTMLSelectElement;
    fireEvent.change(picker, { target: { value: String(picker.options.length - 1) } });
    expect(picker).toHaveDisplayValue(/Highlights/);
    expect(screen.queryByLabelText("Scrapbook title")).toBeNull();
    click("Done");
    expect(screen.getByRole("button", { name: "Customize" })).toBeInTheDocument();
  } finally {
    compress.mockRestore();
  }
});

it("previews a future stop photo without checking in or changing the real scrapbook", async () => {
  seedNYTrip();
  const read = () => JSON.parse(localStorage.getItem("ans2sans:v3")!).trips[0];
  const state = JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const trip = state.trips[0];
  trip.status = "planned";
  trip.confirmed = true;
  trip.startDate = trip.endDate = trip.days[0].date = "2099-12-28";
  state.places.square = {
    id: "square",
    cityId: trip.cityId,
    name: "Times Square",
    category: "Landmark",
    image: "place.jpg",
    description: "Test",
    tags: [],
    lat: 40.76,
    lng: -73.98,
  };
  trip.days[0].activities = [
    {
      id: "stop",
      kind: "place",
      placeId: "square",
      start: 600,
      duration: 60,
      travelMin: 0,
      status: "pending",
    },
  ];
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  const services = await import("@/services");
  const compress = vi
    .spyOn(services, "compressImage")
    .mockResolvedValue("data:image/jpeg;base64,/9j/test");
  try {
    visit("/trip/ny-trip/itinerary?day=0");
    fireEvent.click(await screen.findByRole("link", { name: "Add photo for Times Square" }));
    fireEvent.change(await screen.findByLabelText("Upload photo"), {
      target: { files: [new File(["test"], "test.jpg", { type: "image/jpeg" })] },
    });
    fireEvent.change(await screen.findByLabelText("Caption"), {
      target: { value: "December preview" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save test photo" }));
    fireEvent.click(await screen.findByRole("link", { name: "Preview scrapbook" }));
    fireEvent.click(await screen.findByRole("button", { name: "Next page" }));
    expect(screen.getAllByText("December preview").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Customize" }));
    fireEvent.click(screen.getByRole("button", { name: "Film negatives" }));
    expect(read().testScrapbook.designs["day0-0"].frame).toBe("film");
    fireEvent.click(screen.getByRole("button", { name: "Photos" }));
    fireEvent.change(screen.getByLabelText("Caption"), { target: { value: "Best day ever" } });
    fireEvent.click(screen.getByRole("button", { name: "Design" }));
    fireEvent.click(screen.getByRole("button", { name: "Collage" }));
    const print = screen.getByLabelText("Move photo Best day ever");
    const page = print.closest(".print-page")!;
    vi.spyOn(page, "getBoundingClientRect").mockReturnValue({
      left: 10,
      top: 20,
      width: 300,
      height: 400,
    } as DOMRect);
    vi.spyOn(print, "getBoundingClientRect").mockReturnValue({
      left: 20,
      top: 30,
      width: 100,
      height: 120,
    } as DOMRect);
    print.setPointerCapture = vi.fn();
    const pointer = (type: string, x: number, y: number) =>
      fireEvent(print, new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }));
    const positions = () => read().testScrapbook.photoPositions?.["day0-0"];
    fireEvent.click(print);
    const handle = screen.getByRole("button", { name: "Resize selected item" });
    handle.setPointerCapture = vi.fn();
    const resize = (type: string, x: number) =>
      fireEvent(handle, new MouseEvent(type, { bubbles: true, clientX: x, clientY: 90 }));
    resize("pointerdown", 120);
    resize("pointermove", 145);
    expect(positions()).toBeUndefined();
    resize("pointerup", 145);
    expect(Object.values(positions())[0]).toMatchObject({ scale: 1.5 });
    const rotate = screen.getByRole("button", { name: "Rotate selected item" });
    rotate.setPointerCapture = vi.fn();
    fireEvent(rotate, new MouseEvent("pointerdown", { bubbles: true, clientX: 120, clientY: 90 }));
    fireEvent(rotate, new MouseEvent("pointermove", { bubbles: true, clientX: 70, clientY: 140 }));
    fireEvent(rotate, new MouseEvent("pointerup", { bubbles: true, clientX: 70, clientY: 140 }));
    expect(Object.values(positions())[0]).toMatchObject({ scale: 1.5, angle: 90 });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(Object.values(positions())[0]).toMatchObject({ scale: 1.5, angle: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));

    pointer("pointerdown", 50, 50);
    pointer("pointermove", 110, 80);
    expect(positions()).toBeUndefined();
    expect(print.style.translate).toBe("60px 30px");
    pointer("pointerup", 110, 80);
    expect(Object.values(positions())).toEqual([{ x: 0.4, y: 0.25 }]);
    const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
    click("Undo");
    expect(positions()).toBeUndefined();
    click("Redo");
    expect(Object.values(positions())).toEqual([{ x: 0.4, y: 0.25 }]);
    fireEvent.keyDown(print, { key: "ArrowDown" });
    expect(Object.values(positions())).toEqual([{ x: 0.4, y: 0.26 }]);
    pointer("pointerdown", 110, 84);
    pointer("pointermove", 900, 900);
    pointer("pointerup", 900, 900);
    expect(Object.values(positions())).toEqual([{ x: 248 / 300, y: 338 / 400 }]);
    click("Delete selected item");
    expect(print).not.toBeVisible();
    expect(read().testPhotos).toHaveLength(1);
    click("Undo");
    expect(print).toBeVisible();
    expect(Object.values(positions())).toEqual([{ x: 248 / 300, y: 338 / 400 }]);
    click("Redo");
    expect(print).not.toBeVisible();
    click("Previous page");
    expect(screen.queryByRole("button", { name: "Reset photo positions" })).toBeNull();
    expect(screen.getByLabelText("Move photo Best day ever").style.translate).toBe("");
    click("Next page");
    click("Undo");
    click("Reset photo positions");
    expect(positions()).toEqual({});
    fireEvent.click(screen.getByRole("button", { name: "Midnight disco" }));
    expect(screen.getByRole("button", { name: "Template layout" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      document.querySelector(".memory-spread [data-mount=camera] .memory-shot"),
    ).toHaveAttribute("src", "data:image/jpeg;base64,/9j/test");
    expect(screen.getAllByText("Best day ever").length).toBeGreaterThan(0);
    expect(read().scrapbook).toBeNull();
    expect(read().testPhotos).toHaveLength(1);
    expect(read().photos).toHaveLength(0);
    expect(read().days[0].activities[0].status).toBe("pending");
    const { testPhotos } = await import("@/lib/checkins");
    expect(testPhotos(read(), "2099-12-28")).toEqual([]);
  } finally {
    compress.mockRestore();
  }
});

it("lets the organizer fit a voted pick into a gap without rebuilding the trip", async () => {
  seedNYTrip();
  const read = () => JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const state = read();
  const trip = state.trips[0];
  trip.status = "planned";
  trip.confirmed = true;
  trip.travelers = 2;
  trip.startDate = trip.endDate = trip.days[0].date = "2099-12-28";
  const ids = ["start", "finish", "pick"];
  for (const id of ids)
    state.places[id] = {
      id,
      cityId: trip.cityId,
      name: id,
      category: "Shopping",
      tags: [],
      description: id,
      open: 9,
      close: 18,
      duration: 30,
      lat: 40.72,
      lng: -74,
      image: "place.jpg",
      cost: 0,
    };
  trip.days[0].activities = ids.slice(0, 2).map((id, i) => ({
    id,
    placeId: id,
    kind: "place",
    status: "pending",
    start: 540 + i * 120,
    duration: 30,
    travelMin: i * 5,
  }));
  trip.group = {
    members: [
      { id: "me", role: "organizer", name: "You", color: "chart-1" },
      { id: "friend", role: "member", name: "Sam", color: "chart-2" },
    ],
    finalized: false,
    inviteCode: "TEST",
    suggestions: [{ placeId: "pick", by: "friend", votes: { friend: "yes", me: "no" } }],
  };
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  visit("/trip/ny-trip/group");
  expect(await screen.findByText("How to plan together")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Add approved places (0)" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Vote yes for pick" }));
  fireEvent.click(screen.getByRole("button", { name: "Add approved places (1)" }));
  expect(read().trips[0].days[0].activities.map((a: { start: number }) => a.start)).toEqual([
    540, 575, 660,
  ]);
  expect(screen.getByText("Day 1 at 9:35 AM")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Add approved places (0)" })).toBeDisabled();
});

it("fits only new review picks and keeps custom stop times and durations", async () => {
  seedNYTrip();
  const read = () => JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const state = read();
  const trip = state.trips[0];
  trip.startDate = trip.endDate = trip.days[0].date = "2099-12-28";
  trip.confirmed = true;
  trip.status = "planned";
  trip.places = ["original", "added"].map((placeId) => ({
    placeId,
    priority: false,
    source: "must",
  }));
  for (const id of ["original", "added"])
    state.places[id] = {
      id,
      cityId: trip.cityId,
      name: id,
      category: "Shopping",
      description: id,
      tags: [],
      open: 9,
      close: 18,
      duration: 20,
      lat: 40.72,
      lng: -74,
      image: "place.jpg",
      cost: 0,
    };
  const original = {
    id: "original-stop",
    placeId: "original",
    kind: "place",
    start: 570,
    duration: 55,
    status: "pending",
    travelMin: 0,
  };
  trip.days[0].activities = [original];
  trip.days[0].startHour = 9.5;
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  visit("/trip/ny-trip/review");
  fireEvent.click(await screen.findByRole("button", { name: "Fit new places into my itinerary" }));
  await screen.findByRole("button", { name: "Add" });
  const result = read().trips[0];
  expect(result.confirmed).toBe(true);
  expect(result.days[0].activities).toEqual([
    original,
    expect.objectContaining({ placeId: "added", start: 630 }),
  ]);
});

it("reviews a scanned receipt, splits it and settles up without changing spending", async () => {
  seedNYTrip();
  const read = () => JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const state = read();
  state.trips[0].group = {
    members: [
      { id: "me", name: "Sam", role: "organizer" },
      { id: "lee", name: "Lee", role: "member" },
    ],
    inviteCode: "",
    suggestions: [],
    finalized: false,
  };
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  vi.doMock("@/lib/scan-receipt", () => ({
    scanReceipt: async () => ({ amount: "30.50", category: "Shopping" }),
  }));
  vi.stubGlobal(
    "URL",
    class extends URL {
      static override createObjectURL() {
        return "blob:test";
      }
      static override revokeObjectURL() {}
    },
  );
  visit("/trip/ny-trip/budget");
  fireEvent.click(await screen.findByText("Add receipt"));
  fireEvent.change(screen.getByLabelText("Upload receipt"), {
    target: { files: [new File(["test"], "receipt.jpg", { type: "image/jpeg" })] },
  });
  await screen.findByText(/Check the total/);
  expect(screen.getByLabelText(/Amount \(/)).toHaveValue(30.5);
  expect(screen.getByLabelText("Category")).toHaveValue("Shopping");
  expect(read().trips[0].expenses).toEqual([]);
  fireEvent.change(screen.getByLabelText("Category"), { target: { value: "Food" } });
  fireEvent.click(screen.getByLabelText("Split with group"));
  fireEvent.click(screen.getByText("Add shared expense"));
  expect(screen.getByText(/Lee owes you/)).toHaveTextContent("$15.25");
  const food = () =>
    screen.getAllByText("Food").find((x) => x.parentElement?.textContent?.includes("/ est."));
  expect(food()?.parentElement).toHaveTextContent("$30.50");
  fireEvent.click(screen.getByText("Record payment"));
  fireEvent.click(screen.getByText("Confirm payment"));
  expect(screen.getByText(/All settled up/)).toBeInTheDocument();
  expect(food()?.parentElement).toHaveTextContent("$30.50");
  fireEvent.click(screen.getByText("Undo"));
  expect(screen.getByText(/Lee owes you/)).toHaveTextContent("$15.25");
  expect(read().trips[0].expenses).toEqual([]);
  vi.doUnmock("@/lib/scan-receipt");
});

it("starts a local guest planning session without registering", async () => {
  visit("/welcome");
  fireEvent.click(await screen.findByRole("button", { name: "Try as guest" }));
  expect(await screen.findByRole("heading", { name: "Your next adventure" })).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem("ans2sans:v3")!).user.id).toBe("local");
});

it("saves private preparation items, toggles completion and removes tasks", async () => {
  seedNYTrip();
  visit("/trip/ny-trip/prepare");
  const item = await screen.findByRole("checkbox", { name: "Confirm accommodation" });
  fireEvent.click(item);
  expect(item).toBeChecked();
  fireEvent.change(screen.getByLabelText("New checklist item"), {
    target: { value: "Pack camera" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(screen.getByRole("checkbox", { name: "Pack camera" })).toBeInTheDocument();
  expect(
    JSON.parse(localStorage.getItem("ans2sans:v3")!).trips[0].preparation.some(
      (p: { label: string }) => p.label === "Pack camera",
    ),
  ).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Hide completed" }));
  expect(screen.queryByRole("checkbox", { name: "Confirm accommodation" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Remove Pack camera" }));
  expect(screen.queryByRole("checkbox", { name: "Pack camera" })).toBeNull();
});

it("lets a traveler open a shared trip from My Trips using an invite link", async () => {
  localStorage.setItem(
    "ans2sans:v3",
    JSON.stringify({
      ...emptyState(),
      user: { id: "local", name: "Traveler", email: "", avatar: null },
    }),
  );
  visit("/trips");
  fireEvent.click(await screen.findByRole("button", { name: "Join a trip" }));
  const field = await screen.findByLabelText("Invite code or link");
  fireEvent.change(field, { target: { value: "not an invite!" } });
  fireEvent.click(screen.getByRole("button", { name: "Open invitation" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Enter the invite code");
  fireEvent.change(field, { target: { value: "https://ans2sans.vercel.app/join/newyo-kwpp" } });
  fireEvent.click(screen.getByRole("button", { name: "Open invitation" }));
  expect(await screen.findByRole("heading", { name: "You've been invited!" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Create account" })).toHaveAttribute(
    "href",
    expect.stringContaining("NEWYO-KWPP"),
  );
});

it("opens the trip actions menu without showing delete and duplicate controls on every card", async () => {
  seedNYTrip();
  visit("/trips");
  expect(screen.queryByRole("button", { name: "Delete trip" })).toBeNull();
  fireEvent.click(await screen.findByRole("button", { name: /More actions for/ }));
  expect(screen.getByRole("button", { name: "Duplicate trip" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Delete trip" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Prepare for trip" })).toHaveAttribute(
    "href",
    "/trip/ny-trip/prepare",
  );
});

it("rebalances category sliders and saves exactly 100% with a free stay", async () => {
  visit("/create-trip?tripId=test", 3);
  fireEvent.click(await screen.findByText("Split by category (optional)"));
  const get = (key: string) =>
    screen.getByLabelText(`${key} budget percentage`) as HTMLInputElement;
  const percentages = () =>
    ["Accommodation", "Food", "Transportation", "Attractions"].map((key) => Number(get(key).value));
  fireEvent.change(get("Food"), { target: { value: "50" } });
  expect(percentages()).toEqual([27, 50, 10, 13]);
  fireEvent.click(screen.getByRole("radio", { name: /Own place/ }));
  expect(get("Accommodation")).toBeDisabled();
  expect(percentages()[0]).toBe(0);
  expect(percentages().reduce((a, b) => a + b, 0)).toBe(100);
  fireEvent.change(get("Transportation"), { target: { value: "100" } });
  expect(percentages()).toEqual([0, 0, 100, 0]);
  fireEvent.click(screen.getByRole("button", { name: "Reset split" }));
  expect(percentages()).toEqual([0, 42, 25, 33]);
  fireEvent.click(screen.getByRole("radio", { name: /Hotel/ }));
  expect(get("Accommodation")).toBeEnabled();
  expect(percentages()[0]).toBe(40);
  expect(percentages().reduce((a, b) => a + b, 0)).toBe(100);
  expect(
    Object.values(
      JSON.parse(localStorage.getItem("ans2sans:v3")!).trips[0].budgetSplit as Record<
        string,
        number
      >,
    ).reduce((a, b) => a + b, 0),
  ).toBe(100);
});

it("offers the Trendy interest in trip planning and persists it", async () => {
  visit("/create-trip?tripId=test", 5);
  expect(
    await screen.findByRole("heading", { name: "What makes a trip for you?" }),
  ).toBeInTheDocument();
  const trendy = screen.getByRole("button", { name: /Trendy/ });
  fireEvent.click(trendy);
  expect(trendy).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(advance());
  expect(JSON.parse(localStorage.getItem("ans2sans:v3")!).trips[0].interests).toContain("Trendy");
  expect(
    screen.getByText(/itinerary uses|main transport|will use this option/i),
  ).toBeInTheDocument();
});

it.each([true, false])(
  "distinguishes a failed session from disabled trends (offline %s)",
  async (offline) => {
    seedNYTrip();
    const state = JSON.parse(localStorage.getItem("ans2sans:v3")!);
    state.trips[0].interests = ["Trendy"];
    localStorage.setItem("ans2sans:v3", JSON.stringify(state));
    if (offline) filmApi.session.mockRejectedValueOnce(new Error("server unavailable"));
    visit("/trip/ny-trip/must-visit");
    expect(
      await screen.findByText(
        offline
          ? /Couldn’t connect to the server to check live trends/
          : /Live trends aren’t configured/,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/GROQ_API_KEY/)).toBeNull();
  },
);

it("keeps local guides visible during a limit and enables retry after expiry", async () => {
  seedNYTrip();
  const state = JSON.parse(localStorage.getItem("ans2sans:v3")!);
  state.trips[0].interests = ["Trendy"];
  state.places.gallery = {
    id: "gallery",
    cityId: "ny-test",
    name: "Sample Gallery",
    category: "Museum",
    image: "gallery.jpg",
    description: "Art gallery",
    tags: ["Art"],
    lat: 40.76,
    lng: -73.98,
    cost: 0,
    duration: 30,
  };

  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  filmApi.session.mockResolvedValueOnce({ user: null, ai: true });
  filmApi.trends
    .mockImplementationOnce(async () => ({
      places: [],
      researched: 0,
      complete: false,
      guides: [{ title: "NYC guide", url: "https://travel.example/nyc", domain: "travel.example" }],
      errors: ["HTTP 429"],
      retryAt: Date.now() + 500,
    }))
    .mockResolvedValueOnce({ places: [], researched: 0, complete: true, errors: [] });
  visit("/trip/ny-trip/must-visit");
  await screen.findByRole("link", { name: /NYC guide/ });
  expect(screen.getByRole("link", { name: /NYC guide/ })).toHaveAttribute(
    "href",
    "https://travel.example/nyc",
  );
  expect(
    screen.queryByText(
      /429|Live updates are paused|Live trends are busy|No verified matches|Check again/,
    ),
  ).toBeNull();
  expect(screen.getByText("Suggested places based on your trip preferences")).toBeInTheDocument();
  expect(screen.getByText("Trending for your trip")).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole("button", { name: /^Add / })[0]!);
  await waitFor(() =>
    expect(JSON.parse(localStorage.getItem("ans2sans:v3")!).trips[0].places).toHaveLength(1),
  );
  const button = await screen.findByRole("button", { name: "Check again" }, { timeout: 2000 });
  expect(filmApi.trends).toHaveBeenCalledTimes(1);
  fireEvent.click(button);
  await waitFor(() => expect(filmApi.trends).toHaveBeenCalledTimes(2));
});

it("lets a guest add a seasonal NYC stop while live extraction is limited", async () => {
  seedNYTrip();
  const state = JSON.parse(localStorage.getItem("ans2sans:v3")!);
  const trip = state.trips[0];
  trip.interests = ["Trendy"];
  trip.startDate = trip.days[0].date = "2026-12-28";
  trip.endDate = "2026-12-29";
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  filmApi.session.mockResolvedValueOnce({ user: null, ai: true });
  filmApi.trends.mockClear().mockResolvedValueOnce({
    places: [],
    guides: [],
    complete: false,
    errors: ["HTTP 429"],
    retryAt: Date.now() + 60000,
  });
  visit("/trip/ny-trip/must-visit");
  expect(await screen.findByText("Trending for your trip")).toBeInTheDocument();
  expect(screen.getByText("Happening during your dates")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Add Costume Art at The Met" })).toBeVisible();
  expect(screen.getByRole("button", { name: /Add Holiday Train Show/ })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Add Holiday Shops at Bryant Park" }));
  await waitFor(() => {
    const saved = JSON.parse(localStorage.getItem("ans2sans:v3")!);
    const id = saved.trips[0].places[0]?.placeId;
    expect(saved.places[id]?.webTrend.activeThrough).toBe("2027-01-03");
  });
  fireEvent.click(screen.getByRole("button", { name: "Continue to recommendations" }));
  fireEvent.click(await screen.findByRole("button", { name: "Done Selecting Places" }));
  await screen.findByText("Review your places");
  expect(screen.getAllByText("Holiday Shops at Bryant Park")).toHaveLength(1);
  expect(filmApi.trends).toHaveBeenCalledTimes(1);
});

it("keeps search in Explore and clears the category on a second tap", async () => {
  seedNYTrip();
  visit("/trip/ny-trip/must-visit");
  const search = await screen.findByLabelText("Search places");
  expect(screen.getByText("Explore New York").closest("section")).toContainElement(search);
  expect(screen.queryByRole("button", { name: "Everything" })).toBeNull();
  const stores = screen.getByRole("button", { name: "Stores" });
  fireEvent.click(stores);
  expect(stores).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(stores);
  expect(stores).toHaveAttribute("aria-pressed", "false");
});
