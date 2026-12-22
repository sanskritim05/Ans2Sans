import { describe, expect, it } from "vitest";
import {
  BUDGET_CATEGORIES,
  DEFAULT_BUDGET_SPLIT,
  normalizeBudgetSplit,
  splitBudgetAmount,
} from "./budget-split";

describe("automatic category allocation", () => {
  it("preserves the edited percentage and proportionally balances all others", () => {
    expect(
      normalizeBudgetSplit(DEFAULT_BUDGET_SPLIT, false, { category: "Food", percent: 50 }),
    ).toEqual({
      Accommodation: 27,
      Food: 50,
      Transportation: 10,
      Attractions: 13,
    });
  });
  it("keeps every edit nonnegative and at exactly 100%", () => {
    let split = DEFAULT_BUDGET_SPLIT;
    for (let percent = 0; percent <= 100; percent++) {
      for (const category of BUDGET_CATEGORIES) {
        split = normalizeBudgetSplit(split, false, { category, percent });
        expect(split[category]).toBe(percent);
        expect(Object.values(split).reduce((a, b) => a + b, 0)).toBe(100);
        expect(Object.values(split).every((v) => Number.isInteger(v) && v >= 0 && v <= 100)).toBe(
          true,
        );
      }
    }
  });
  it("redistributes accommodation when staying for free and fixes older broken splits", () => {
    expect(normalizeBudgetSplit(DEFAULT_BUDGET_SPLIT, true)).toEqual({
      Accommodation: 0,
      Food: 42,
      Transportation: 25,
      Attractions: 33,
    });
    const fixed = normalizeBudgetSplit(
      { Accommodation: 20, Food: 20, Transportation: 10, Attractions: 10 },
      true,
    );
    expect(fixed.Accommodation).toBe(0);
    expect(Object.values(fixed).reduce((a, b) => a + b, 0)).toBe(100);
    expect(normalizeBudgetSplit(undefined, false)).toEqual(DEFAULT_BUDGET_SPLIT);
  });
  it("allocates every cent including rounding remainders", () => {
    const amounts = splitBudgetAmount(19.99, {
      Accommodation: 0,
      Food: 33,
      Transportation: 33,
      Attractions: 34,
    });
    expect(Math.round(Object.values(amounts).reduce((a, b) => a + b, 0) * 100)).toBe(1999);
    expect(amounts.Accommodation).toBe(0);
  });
});
