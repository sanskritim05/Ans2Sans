import type { City, Place, Trip } from "@/lib/types";
import { getPlace } from "@/data/registry";
import { distanceKm, layoutDay } from "@/lib/itinerary";
import { normalizeName } from "./place-search";
import { placeholderImage } from "./wiki";

const gossipGirl = "https://www.elitedaily.com/lifestyle/gossip-girl-filming-locations-nyc";
const spots = [
  {
    title: "Seinfeld",
    name: "Tom's Restaurant",
    address: "Broadway & W 112th St",
    lat: 40.80545,
    lng: -73.96545,
    scene: "The neon sign outside stands in for Monk’s Café. This stop is for the exterior view.",
    source:
      "https://www.tc.columbia.edu/admission/blog/content/2023/exploring-iconic-filming-locations-in-new-york-city/",
  },
  {
    title: "Gossip Girl",
    name: "Grand Central Terminal",
    address: "89 E 42nd St",
    lat: 40.7527,
    lng: -73.9772,
    scene:
      "Serena returns to New York in the pilot. Look for the staircase overlooking the Main Concourse.",
    source: gossipGirl,
  },
  {
    title: "Gossip Girl",
    name: "The Met steps",
    address: "1000 Fifth Ave",
    lat: 40.7794,
    lng: -73.9628,
    scene: "Blair and her friends gather on the front steps. This stop covers the exterior only.",
    source: gossipGirl,
  },
  {
    title: "Friends",
    name: "Friends apartment exterior",
    address: "90 Bedford St",
    lat: 40.732,
    lng: -74.0053,
    scene:
      "The corner building stands in for Monica’s apartment in exterior shots. View this private residence from the sidewalk.",
    source: "https://www.roadsideamerica.com/tip/65134",
  },
  {
    title: "Only Murders in the Building",
    name: "The Belnord",
    address: "225 W 86th St",
    lat: 40.7882,
    lng: -73.9756,
    scene:
      "The exterior of the fictional Arconia. The building is residential, so stay on the public sidewalk.",
    source:
      "https://www.belnordlandmarkconservancy.org/the-belnord-inside-the-real-life-arconia-featured-in-only-murders-in-the-building/",
  },
];

export const featuredShows = (city?: City) => [
  ...new Set(spots.filter((s) => !city || distanceKm(city, s) <= 40).map((s) => s.title)),
];
export function featuredLocations(query: string): Place[] {
  const q = normalizeName(query);
  if (!q) return [];
  return spots
    .filter((s) => normalizeName(s.title).includes(q))
    .map((s) => ({
      id: "film-" + normalizeName(s.title + " " + s.name).replaceAll(" ", "-"),
      cityId: "pending:New York|United States",
      name: s.name,
      category: "Landmark",
      description: s.scene,
      lat: s.lat,
      lng: s.lng,
      address: s.address + ", New York, NY",
      film: { title: s.title, kind: "TV", scene: s.scene, sourceUrl: s.source },
      tags: ["Filming locations", "Photography"],
      image: placeholderImage("Landmark", s.name),
      open: 9,
      close: 19,
      cost: 0,
      duration: 20,
    }));
}

export function nearFilmCity(place: Place, city: City) {
  return place.cityId === city.id || distanceKm(place, city) <= 40;
}

export function filmMatch(p: Place, q: Place) {
  return (
    p.id === q.id || (distanceKm(p, q) < 0.2 && normalizeName(p.name) === normalizeName(q.name))
  );
}

export function scheduledFilmDay(trip: Trip, p: Place) {
  return trip.days.findIndex((d) =>
    d.activities.some((a) => {
      const other = getPlace(a.placeId);
      return a.placeId === p.id || (!!other && filmMatch(p, other));
    }),
  );
}

/** Keep all existing days and append the spot only to the chosen date. */
export function addFilmSpot(trip: Trip, p: Place, date?: string): Trip {
  if (
    trip.cityId !== p.cityId ||
    scheduledFilmDay(trip, p) >= 0 ||
    (trip.days.length && !trip.days.some((d) => d.date === date))
  )
    return trip;
  const next = {
    ...trip,
    places: trip.places.some((s) => s.placeId === p.id)
      ? trip.places
      : [...trip.places, { placeId: p.id, source: "must" as const, priority: true }],
  };
  if (!date) return next;
  return {
    ...next,
    unscheduled: trip.unscheduled.filter((u) => u.placeId !== p.id),
    days: trip.days.map((day) => {
      if (day.date !== date) return day;
      const activities = layoutDay(
        [
          ...day.activities,
          {
            id: p.id + "-" + date,
            placeId: p.id,
            kind: "place",
            status: "pending",
            duration: p.duration,
            start: 0,
            travelMin: 0,
          },
        ],
        (id) => (id === p.id ? p : getPlace(id)),
        (day.startHour ?? trip.startHour) * 60,
        trip.transport,
      ).activities;
      return { ...day, activities };
    }),
  };
}
