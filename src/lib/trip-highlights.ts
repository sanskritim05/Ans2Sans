import type { City, Place } from "./types";
import { normalizeName } from "./place-identity";
import { overlapsWindow, type TripWindow } from "./web-trends";
import { placeholderImage } from "@/services/wiki";

// Published runs, not live popularity signals. Keep the source and date bounds
// on the saved stop so editing a trip cannot schedule it outside its season.
const nyc = [
  {
    key: "bryant-shops",
    name: "Holiday Shops at Bryant Park",
    category: "Shopping",
    lat: 40.7536,
    lng: -73.9836,
    address: "Bryant Park, New York, NY",
    cost: 0,
    open: 11,
    close: 20,
    description: "Browse artisan gifts and winter food stalls around the rink.",
    from: "2026-10-28",
    through: "2027-01-03",
    url: "https://bryantpark.org/activities/holiday-shops",
    venue: "Bryant Park",
  },
  {
    key: "costume-art",
    name: "Costume Art at The Met",
    category: "Museum",
    lat: 40.7794,
    lng: -73.9631,
    address: "1000 Fifth Avenue, New York, NY",
    cost: 30,
    open: 10,
    close: 17,
    description:
      "See fashion paired with works from The Met’s collection. Included with museum admission.",
    from: "2026-05-10",
    through: "2027-01-10",
    url: "https://www.metmuseum.org/exhibitions/costume-art",
    venue: "The Met",
  },
  {
    key: "nybg-trains",
    name: "Holiday Train Show at New York Botanical Garden",
    category: "Entertainment",
    lat: 40.8634,
    lng: -73.8828,
    address: "2900 Southern Boulevard, Bronx, NY",
    cost: 40,
    open: 10,
    close: 18,
    description:
      "Watch model trains weave through miniature New York landmarks inside the conservatory.",
    from: "2026-11-14",
    through: "2027-01-10",
    url: "https://www.nybg.org/event/holiday-train-show-2026/",
    venue: "New York Botanical Garden",
  },
] as const;

export function seasonalHighlights(city: City, dates: TripWindow): Place[] {
  if (
    !["new york", "new york city", "nyc"].includes(normalizeName(city.name)) ||
    Math.abs(city.lat - 40.75) > 0.2 ||
    Math.abs(city.lng + 73.98) > 0.2
  )
    return [];
  return nyc
    .filter((e) => overlapsWindow(e.from, e.through, dates))
    .map(({ key, from, through, url, venue, ...p }) => ({
      ...p,
      id: `web-event-${city.id}-2026-${key}`,
      cityId: city.id,
      source: "web",
      image: placeholderImage(p.category, p.name),
      duration: 75,
      tags: [p.category === "Museum" ? "Art" : p.category],
      webTrend: {
        checkedAt: "2026-12-23T00:00:00Z",
        curatedUntil: through,
        reason: p.description,
        signal: "seasonal",
        activeFrom: from,
        activeThrough: through,
        newOrSeasonal: true,
        sources: [{ title: venue, url, publishedDate: "" }],
      },
    }));
}

export function guideMentions(
  city: City,
  places: Place[],
  guides: { title: string; url: string; domain: string; excerpt?: string }[],
) {
  const articles = guides.map((guide) => ({
    guide,
    text: ` ${normalizeName(guide.title + " " + (guide.excerpt ?? ""))} `,
  }));
  const names = places.map((p) => normalizeName(p.name));
  return places
    .flatMap((place, i) => {
      const name = names[i]!;
      if (
        name === normalizeName(city.name) ||
        name.length < 6 ||
        !name.includes(" ") ||
        names.indexOf(name) !== names.lastIndexOf(name) ||
        place.category === "Neighborhood"
      )
        return [];
      const hit = articles.find(({ text }) => text.includes(` ${name} `));
      return hit ? [{ place, guide: hit.guide }] : [];
    })
    .slice(0, 4);
}
