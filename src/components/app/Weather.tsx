import { miles } from "@/lib/units";
import { fmtLocalTime } from "@/lib/dates";
import { useApp } from "@/lib/store";
import { temperature } from "@/lib/temperature";
import {
  Cloud,
  CloudMoon,
  Moon,
  RefreshCw,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudSnow,
  CloudSun,
  Sun,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { getCurrentWeather, type DayWeather, type WeatherIcon } from "@/services/weather";
import { cn } from "@/lib/utils";

const WEATHER_ICON: Record<WeatherIcon, typeof Sun> = {
  sun: Sun,
  partly: CloudSun,
  cloud: Cloud,
  fog: CloudFog,
  rain: CloudDrizzle,
  storm: CloudLightning,
  snow: CloudSnow,
};

export function WeatherChip({
  w,
  compact,
  className,
}: {
  w: DayWeather;
  compact?: boolean;
  className?: string;
}) {
  const unit = useApp().state.settings.temperatureUnit;
  const I = WEATHER_ICON[w.icon];
  const tone = w.rainy
    ? "text-sea"
    : w.icon === "sun" || w.icon === "partly"
      ? "text-amber-500"
      : "text-muted-foreground";
  if (compact)
    return (
      <span
        title={`${w.summary}, ${temperature(w.max, unit)}`}
        className={cn("inline-flex items-center gap-0.5 text-[11px] font-bold", className)}
      >
        <I className={cn("h-3.5 w-3.5", tone)} />
        {temperature(w.max, unit)}
      </span>
    );
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-xs font-extrabold shadow-soft",
        className,
      )}
    >
      <I className={cn("h-4 w-4", tone)} />
      {temperature(w.max, unit)} / {temperature(w.min, unit)}
    </span>
  );
}

const quarterHour = 15 * 60_000;

export function CurrentWeather({
  location: { lat, lng, name },
  className,
}: {
  location: { lat: number; lng: number; name: string };
  className?: string;
}) {
  const unit = useApp().state.settings.temperatureUnit;
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["current-weather", lat, lng],
    queryFn: ({ signal }) => getCurrentWeather(lat, lng, signal),
    staleTime: quarterHour,
    refetchInterval: quarterHour,
    retry: 1,
    networkMode: "always",
  });
  const Icon =
    data?.night && data.icon === "sun"
      ? Moon
      : data?.night && data.icon === "partly"
        ? CloudMoon
        : data
          ? WEATHER_ICON[data.icon]
          : Cloud;
  return (
    <section
      aria-label={`Current weather in ${name}`}
      className={cn("rounded-2xl bg-sea-soft px-4 py-3 text-sea-strong", className)}
    >
      <div className="flex items-center gap-3">
        <Icon aria-hidden className="size-7 shrink-0" />
        <div className="min-w-0 flex-1" aria-live="polite">
          <h3 className="font-sans text-xs font-bold">
            {isError && data ? "Last weather update" : "Right now"} in {name}
          </h3>
          {data ? (
            <p className="text-lg font-extrabold">
              {temperature(data.temperature, unit)} · {data.summary}
            </p>
          ) : (
            <p className="text-sm">
              {isFetching ? "Checking the weather…" : "Weather unavailable."}
            </p>
          )}
        </div>
        <button
          type="button"
          disabled={isFetching}
          onClick={() => void refetch()}
          aria-label={isError ? "Retry weather" : "Refresh weather"}
          className="tap inline-flex min-h-10 min-w-10 items-center justify-center gap-1 rounded-full px-2 text-xs font-bold hover:bg-card/60 disabled:opacity-60"
        >
          <RefreshCw className={cn("size-4", isFetching && "motion-safe:animate-spin")} />
          {isError && "Retry"}
        </button>
      </div>
      {data && (
        <>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <span>Feels like {temperature(data.feelsLike, unit)}</span>
            <span>Humidity {data.humidity}%</span>
            <span>Wind {Math.round(miles(data.wind))} mph</span>
          </div>
          <p className="mt-2 text-xs">
            <time dateTime={data.time}>{fmtLocalTime(data.time)}</time> local time ·{" "}
            <a
              className="underline underline-offset-2"
              href="https://open-meteo.com/"
              target="_blank"
              rel="noreferrer"
            >
              Open-Meteo
            </a>
          </p>
        </>
      )}
    </section>
  );
}
