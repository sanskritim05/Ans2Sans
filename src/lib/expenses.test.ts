import { it, expect } from "vitest";
import { balances, mergeLedger, shares, type SplitExpense } from "./expenses";
import { mergeShared, toShared, applyShared } from "./group";
import { newDraftTrip } from "./store";
import { readReceipt } from "./receipt";

it("suggests a receipt total including tip and ignores change, savings and subtotal", () => {
  expect(
    readReceipt(
      "CITY CAFE\nSub Total 24.00\nTotal: $26.00\nTip $4.50\nAmount paid $30.50\nChange 19.50\nTotal savings 5.00",
    ),
  ).toEqual({ amount: "30.50", category: "Food" });
  expect(readReceipt("Museum admission\nGRAND TOTAL\nUSD 1,234.56")).toEqual({
    amount: "1234.56",
    category: "Attractions",
  });
  expect(readReceipt("Glossier\nTotal €34,55")).toEqual({ amount: "34.55", category: "Shopping" });
  expect(readReceipt("Parking\nSubtotal 13.50\nTax 2.00")).toEqual({
    amount: "",
    category: "Transportation",
  });
  expect(readReceipt("Unknown merchant")).toEqual({ amount: "", category: "Other" });
});
const bill: SplitExpense = {
  id: "a",
  paidBy: "sam",
  participants: ["sam", "lee", "kim"],
  amount: 10,
  category: "Food",
  note: "Cafe",
  date: "2027-01-15",
};
it("divides cents exactly and combines expenses, including someone paying for others", () => {
  expect(shares(10, bill.participants).map((p) => p.cents)).toEqual([334, 333, 333]);
  const bills = [bill, { ...bill, id: "b", paidBy: "lee", participants: ["sam"], amount: 4 }];
  const ledger = { bills, payments: [], removed: [] };
  const due = balances(ledger);
  expect(due).toEqual([
    { from: "kim", to: "sam", cents: 266 },
    { from: "kim", to: "lee", cents: 67 },
  ]);
  expect(balances({ ...ledger, payments: due.map((p, i) => ({ ...p, id: String(i) })) })).toEqual(
    [],
  );
});
it("syncs shared charges without private notes, double counting, or restoring deleted bills", () => {
  const trip = newDraftTrip("split", "ny");
  trip.expenses = [{ ...bill, note: "private", id: "personal" }];
  trip.group = {
    inviteCode: "invite",
    members: [],
    finalized: false,
    suggestions: [],
    ledger: { bills: [bill], payments: [], removed: [] },
  };
  const a = toShared(trip, () => undefined, undefined);
  expect(JSON.stringify(a)).not.toContain("private");
  const b = structuredClone(a);
  b.group!.ledger!.bills = [{ ...bill, id: "second" }];
  const combined = mergeShared(mergeShared(a, b), a);
  expect(combined.group!.ledger!.bills).toHaveLength(2);
  expect(applyShared(trip, combined, 3).expenses[0]!.note).toBe("private");
  combined.group!.ledger = mergeLedger(combined.group!.ledger, {
    bills: [],
    payments: [],
    removed: ["a"],
  });
  expect(mergeShared(combined, a).group!.ledger!.bills.map((b) => b.id)).toEqual(["second"]);
});
