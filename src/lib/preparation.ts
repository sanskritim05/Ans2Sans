export const PREP_GROUPS = ["Before you go", "Packing", "Travel day"] as const;
export type PrepGroup = (typeof PREP_GROUPS)[number];
export type PrepItem = { id: string; label: string; group: PrepGroup; done: boolean };

const defaults: Record<PrepGroup, string[]> = {
  "Before you go": [
    "Confirm accommodation",
    "Check travel document and entry requirements",
    "Book transportation",
    "Save emergency contacts",
    "Check reservations and tickets",
  ],
  Packing: [
    "Travel documents and ID",
    "Phone charger and power bank",
    "Weather-appropriate clothing",
    "Toiletries and personal essentials",
    "Any regular medications",
  ],
  "Travel day": [
    "Download itinerary for offline access",
    "Check departure time and terminal",
    "Pack water and snacks",
    "Confirm transport to accommodation",
  ],
};
export function defaultPreparation(): PrepItem[] {
  return PREP_GROUPS.flatMap((group, i) =>
    defaults[group].map((label, j) => ({ id: `starter-${i}-${j}`, label, group, done: false })),
  );
}
export function preparationProgress(items: PrepItem[]) {
  const done = items.filter((i) => i.done).length;
  return {
    done,
    total: items.length,
    percent: items.length ? Math.round((done / items.length) * 100) : 0,
  };
}
