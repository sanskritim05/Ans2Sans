import type { ExpenseCategory } from "./types";

const clues: [ExpenseCategory, RegExp][] = [
  ["Accommodation", /\b(hotel|motel|hostel|airbnb|resort|lodging|room rate)\b/i],
  [
    "Transportation",
    /\b(uber(?! eats)|lyft|taxi|metrocard|subway fare|transit|parking|toll|amtrak|railroad|gasoline)\b/i,
  ],
  ["Attractions", /\b(admission|museum|zoo|aquarium|exhibit|theater|theatre|theme park)\b/i],
  [
    "Food",
    /\b(restaurant|café|cafe|coffee|bakery|pizza|dining|kitchen|diner|bistro|grill|burger|latte|server|gratuity|tip|uber eats|grocery)\b/i,
  ],
  [
    "Shopping",
    /\b(retail|store|apparel|clothing|boutique|cosmetics|glossier|merchandise|returns)\b/i,
  ],
];

export function readReceipt(text: string) {
  const category = clues.find(([, re]) => re.test(text))?.[0] ?? "Other";
  const lines = text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  let amount = "",
    rank = 0;
  for (const [index, line] of lines.entries()) {
    if (
      /\b(sub\s*total|tax total|total tax|total items|total savings|total discount|change|refund|suggested|tip guide)\b/i.test(
        line,
      )
    )
      continue;
    const label =
      /\b(grand total|final total|total paid|amount paid|amount charged|total amount|total due|amount due|total|balance due|charged|paid)\b/i.exec(
        line,
      );
    if (!label) continue;
    const score = /grand|final|total paid|amount paid|charged/i.test(label[0])
      ? 3
      : /total/i.test(label[0])
        ? 2
        : 1;
    const tail = line.slice(label.index + label[0].length);
    const value = /\d/.test(tail) ? tail : (lines[index + 1] ?? "");
    const match =
      /^[\s:.*#=]*(?:USD|EUR|GBP|CAD|AUD)?\s*[$€£]?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:[.,]\d{2})?)(?![\d.,%])/i.exec(
        value,
      );
    if (!match || rank > score) continue;
    const n = Number(match[1]!.replace(/,(?=\d{2}$)/, ".").replaceAll(",", ""));
    if (n > 0 && n < 1e7) {
      amount = n.toFixed(2);
      rank = score;
    }
  }
  return { amount, category };
}
