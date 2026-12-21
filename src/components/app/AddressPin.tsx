import { fmtMiles } from "@/lib/units";
import { useEffect, useRef, useState } from "react";
import { useCitySearch } from "@/lib/hooks";
import type { City } from "@/lib/types";
import { distanceKm } from "@/lib/itinerary";
import { Field, inputCls, pillButton } from "./ui";

type Center = Pick<City, "name" | "lat" | "lng"> & { countryCode?: string };
type Point = Pick<City, "lat" | "lng">;

export function AddressPin({
  city,
  action,
  disabled,
  onChoose,
}: {
  city: City | undefined;
  action: string;
  disabled: boolean;
  onChoose: (location: Point & { city: string; countryCode: string }) => void;
}) {
  const [term, setTerm] = useState("");
  const [center, setCenter] = useState<Center | undefined>(city);
  const search = useCitySearch(center ? "" : term);
  const [point, setPoint] = useState<Point | null>(null);
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!center || !element.current) return;
    let disposed = false;
    let map: import("leaflet").Map | undefined;
    void import("leaflet").then((mod) => {
      if (disposed || !element.current) return;
      const L = mod.default ?? mod;
      map = L.map(element.current, { scrollWheelZoom: false }).setView(
        [center.lat, center.lng],
        13,
      );
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      const pin = L.marker([center.lat, center.lng], {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: "rounded-full border-2 border-white bg-primary shadow-lift",
          iconSize: [20, 20],
        }),
      });
      const mark = (coords: import("leaflet").LatLng) => {
        if (!map) return;
        pin.setLatLng(coords).addTo(map);
        setPoint({ lat: coords.lat, lng: coords.lng });
      };
      map.on("click", (e) => mark(e.latlng));
      map.on("keydown", (e) => {
        if (e.originalEvent.key === "Enter" && map) mark(map.getCenter());
      });
    });
    return () => {
      disposed = true;
      map?.remove();
    };
  }, [center]);
  if (!center)
    return (
      <div className="space-y-2">
        <Field label="City for the map">
          <input className={inputCls} value={term} onChange={(e) => setTerm(e.target.value)} />
        </Field>
        {search.isFetching && <p>Finding cities…</p>}
        {search.isError && (
          <button type="button" onClick={search.retry}>
            Retry city search
          </button>
        )}
        {search.data?.length === 0 && <p>Try another city name.</p>}
        {search.data?.map((c) => (
          <button
            key={c.geoId}
            type="button"
            className="block w-full rounded-xl bg-card p-3 text-left"
            onClick={() => setCenter(c)}
          >
            {c.name}, {c.region}, {c.country}
          </button>
        ))}
      </div>
    );
  const tooFar = point && distanceKm(center, point) > 30;
  return (
    <div className="space-y-2">
      <p>
        Tap the map to place a pin near {center.name}, or use the arrow keys and press Enter to pin
        the center.
      </p>
      {!city && (
        <button
          type="button"
          className="underline"
          onClick={() => {
            setPoint(null);
            setCenter(undefined);
          }}
        >
          Change city
        </button>
      )}
      <div
        ref={element}
        className="isolate h-64 w-full rounded-xl"
        aria-label="Choose location on map"
      />
      {tooFar && (
        <p role="alert">
          Choose a point within {fmtMiles(30)} of {center.name}.
        </p>
      )}
      <button
        type="button"
        className={pillButton({ size: "sm" })}
        disabled={disabled || !point || !!tooFar}
        onClick={() =>
          point && onChoose({ ...point, city: center.name, countryCode: center.countryCode ?? "" })
        }
      >
        {action}
      </button>
    </div>
  );
}
