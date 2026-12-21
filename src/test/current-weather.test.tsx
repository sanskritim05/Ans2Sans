import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { emptyState, StoreProvider } from "@/lib/store";
import { seasonTemperature } from "@/lib/temperature";
import { CurrentWeather, WeatherChip } from "@/components/app/Weather";
import { getCurrentWeather } from "@/services/weather";

vi.mock("@/server/fns", () => ({ fetchSession: async () => ({ user: null }) }));

// jsdom lacks AbortSignal.any and AbortSignal.timeout.
vi.mock("@/services/http", () => ({
  timeoutSignal: (_ms: number, signal?: AbortSignal) => signal,
}));

const kyoto = { name: "Kyoto", lat: 35.0116, lng: 135.7681 };
const current = {
  time: "2026-12-19T01:45",
  temperature_2m: 6.7,
  apparent_temperature: 4.9,
  relative_humidity_2m: 79,
  weather_code: 0,
  is_day: 0,
  wind_speed_10m: 1.6,
};
const response = (values: Partial<typeof current>) => ({
  ok: true,
  json: async () => ({ current: { ...current, ...values } }),
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

it("requests the place coordinates, shows local nighttime conditions and refreshes", async () => {
  const fetchWeather = vi
    .fn()
    .mockResolvedValueOnce(response({}))
    .mockResolvedValueOnce(response({ weather_code: 61, temperature_2m: 4 }));
  vi.stubGlobal("fetch", fetchWeather);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <StoreProvider>
        <CurrentWeather location={kyoto} />
      </StoreProvider>
    </QueryClientProvider>,
  );
  expect(await screen.findByText("7°C · Clear")).toBeInTheDocument();
  const params = new URL(fetchWeather.mock.calls[0]![0]).searchParams;
  expect(params.get("latitude")).toBe(String(kyoto.lat));
  expect(params.get("longitude")).toBe(String(kyoto.lng));
  expect(params.get("timezone")).toBe("auto");
  expect(screen.getByText("2026-12-19 · 1:45 AM")).toBeInTheDocument();
  expect(screen.getByText("Feels like 5°C")).toBeInTheDocument();
  expect(screen.getByText("Humidity 79%")).toBeInTheDocument();
  expect(screen.getByText("Wind 1 mph")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Refresh weather" }));
  expect(await screen.findByText("4°C · Rain")).toBeInTheDocument();
});
it("rejects missing readings and provider errors instead of showing zero degrees", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ current: { ...current, temperature_2m: null } }),
      })
      .mockResolvedValueOnce({ ok: false, status: 503 }),
  );
  await expect(getCurrentWeather(35, 135)).rejects.toThrow();
  await expect(getCurrentWeather(35, 135)).rejects.toThrow("Weather 503");
});

it("uses the saved Fahrenheit setting for current conditions and daily highs and lows", async () => {
  const state = emptyState();
  state.settings.temperatureUnit = "F";
  localStorage.setItem("ans2sans:v3", JSON.stringify(state));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ temperature_2m: 6.4 })));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <StoreProvider>
        <CurrentWeather location={kyoto} />
        <WeatherChip
          w={{
            date: "2026-12-19",
            code: 0,
            icon: "sun",
            summary: "Clear",
            max: 10,
            min: 0,
            precip: 0,
            rainChance: 0,
            rainy: false,
            source: "forecast",
          }}
        />
      </StoreProvider>
    </QueryClientProvider>,
  );
  expect(await screen.findByText("44°F · Clear")).toBeInTheDocument();
  expect(screen.getByText("Feels like 41°F")).toBeInTheDocument();
  expect(screen.getByText("50°F / 32°F")).toBeInTheDocument();
  expect(seasonTemperature("-10–5°C", "F")).toBe("14–41°F");
});
