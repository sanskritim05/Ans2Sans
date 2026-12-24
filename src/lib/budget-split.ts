import type { Trip } from "./types";

export type BudgetSplit = Trip["budgetSplit"];
export const BUDGET_CATEGORIES = [
  "Accommodation",
  "Food",
  "Transportation",
  "Attractions",
] as const;
type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];

export const DEFAULT_BUDGET_SPLIT: BudgetSplit = {
  Accommodation: 40,
  Food: 25,
  Transportation: 15,
  Attractions: 20,
};

/** Preserve relative weights and distribute rounding remainders so the result is exactly 100. */
export function normalizeBudgetSplit(
  split: Partial<BudgetSplit> | undefined,
  freeStay: boolean,
  change?: { category: BudgetCategory; percent: number },
): BudgetSplit {
  const active = BUDGET_CATEGORIES.filter((key) => !freeStay || key !== "Accommodation");
  const fixed = change && active.includes(change.category) ? change : undefined;
  const fixedPercent =
    fixed && Number.isFinite(fixed.percent)
      ? Math.min(100, Math.max(0, Math.round(fixed.percent)))
      : 0;
  const remaining = 100 - fixedPercent;
  const others = active.filter((key) => key !== fixed?.category);
  const result: BudgetSplit = { Accommodation: 0, Food: 0, Transportation: 0, Attractions: 0 };
  if (fixed) result[fixed.category] = fixedPercent;
  let weights = others.map((key) => {
    const value = split?.[key];
    return typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : 0;
  });
  if (!weights.some(Boolean)) weights = others.map((key) => DEFAULT_BUDGET_SPLIT[key]);
  const sum = weights.reduce((a, b) => a + b, 0);
  const portions = others.map((key, i) => {
    const exact = (remaining * weights[i]!) / sum;
    result[key] = Math.floor(exact);
    return { key, fraction: exact - result[key] };
  });
  const leftover = 100 - Object.values(result).reduce((a, b) => a + b, 0);
  portions.sort((a, b) => b.fraction - a.fraction);
  for (const p of portions.slice(0, leftover)) result[p.key]++;
  return result;
}

/** Budget amounts also sum to the total at cent precision. */
export function splitBudgetAmount(budget: number, split: BudgetSplit): BudgetSplit {
  const cents = Math.max(0, Math.round(budget * 100));
  const amounts = {} as BudgetSplit;
  const portions = BUDGET_CATEGORIES.map((key) => {
    const exact = (cents * split[key]) / 100;
    amounts[key] = Math.floor(exact);
    return { key, fraction: exact - amounts[key] };
  });
  const extra = cents - Object.values(amounts).reduce((a, b) => a + b, 0);
  portions.sort((a, b) => b.fraction - a.fraction);
  for (const p of portions.slice(0, extra)) amounts[p.key]++;
  for (const key of BUDGET_CATEGORIES) amounts[key] /= 100;
  return amounts;
}
