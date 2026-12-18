import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { allCities } from "@/data/registry";
import { distanceKm } from "@/lib/itinerary";
import { useApp } from "@/lib/store";
import type { Place } from "@/lib/types";
import { buildCity, searchCities } from "@/services/geo";
import { asPlace, normalizeName, type Venue } from "@/services/place-search";

export function useVenueChoice(onPick?: (place: Place) => void) {
  const app = useApp();
  const navigate = useNavigate();

  const [busy, setBusy] = useState<string | null>(null);
  const choose = async (v: Venue, save: boolean) => {
    setBusy(v.id);
    try {
      let city = allCities().find(
        (c) => normalizeName(c.name) === normalizeName(v.city) && distanceKm(c, v) < 30,
      );
      if (!city) {
        const matches = (await searchCities(v.city)).filter(
          (c) => (!v.countryCode || c.countryCode === v.countryCode) && distanceKm(c, v) < 30,
        );
        const closest = matches.sort((a, b) => distanceKm(a, v) - distanceKm(b, v))[0];
        if (!closest) throw new Error("City not found");
        city = await buildCity(closest, app.today);
        app.saveCity(city);
      }
      const place = app.state.places[v.id] ?? asPlace(v, city.id);
      if (save && (place.source === "custom" || place.eventDate) && app.isSaved(place.id)) {
        toast.info("Already on your bucket list");
        return true;
      }
      app.savePlaces([place]);
      if (save)
        app.toggleSave(
          place.id,
          place.category === "Shopping"
            ? "store"
            : place.category === "Food"
              ? "restaurant"
              : "attraction",
        );
      else if (onPick) onPick(place);
      else void navigate({ to: "/create-trip", search: { city: place.cityId, place: place.id } });
      return true;
    } catch {
      toast.error("Couldn’t load the city. Try again or search inside a trip.");
      return false;
    } finally {
      setBusy(null);
    }
  };

  return { app, choose, busy };
}
