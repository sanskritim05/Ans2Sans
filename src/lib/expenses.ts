import type { Expense, Group } from "./types";

export type SplitExpense = Expense & { paidBy: string; participants: string[] };
export type Settlement = { id: string; from: string; to: string; cents: number };
export type Ledger = { bills: SplitExpense[]; payments: Settlement[]; removed: string[] };

export function mergeLedger(a?: Ledger, b?: Ledger): Ledger {
  const removed = new Set([...(a?.removed ?? []), ...(b?.removed ?? [])]);
  // Keep deleted IDs so a stale copy cannot restore a removed bill or payment.
  const combine = <T extends { id: string }>(left: T[] = [], right: T[] = []) =>
    [...new Map([...left, ...right].map((item) => [item.id, item])).values()].filter(
      (item) => !removed.has(item.id),
    );
  return {
    bills: combine(a?.bills, b?.bills),
    payments: combine(a?.payments, b?.payments),
    removed: [...removed],
  };
}

export function updateLedger(group: Group | null, change: Partial<Ledger>) {
  if (!group) return null;
  return {
    ...group,
    ledger: mergeLedger(group.ledger, { bills: [], payments: [], removed: [], ...change }),
  };
}

export function shares(amount: number, ids: string[]) {
  const cents = Math.round(amount * 100);
  const people = [...new Set(ids)];
  return people.map((id, i) => ({
    id,
    cents: Math.floor(cents / people.length) + (i < cents % people.length ? 1 : 0),
  }));
}

// Positive balances are owed money. Payments never count as new spending.
export function balances(ledger: Ledger) {
  const net = new Map<string, number>();
  const credit = (id: string, cents: number) => net.set(id, (net.get(id) ?? 0) + cents);
  for (const bill of ledger.bills) {
    for (const part of shares(bill.amount, bill.participants)) {
      credit(bill.paidBy, part.cents);
      credit(part.id, -part.cents);
    }
  }
  for (const p of ledger.payments) {
    credit(p.from, p.cents);
    credit(p.to, -p.cents);
  }
  const sorted = [...net].sort(([id, a], [other, b]) => a - b || id.localeCompare(other));
  const transfers: Omit<Settlement, "id">[] = [];
  let i = 0,
    j = sorted.length - 1;
  while (i < j) {
    const debtor = sorted[i]!,
      creditor = sorted[j]!;
    const cents = Math.min(-debtor[1], creditor[1]);
    if (!Number.isSafeInteger(cents) || cents <= 0) break;
    transfers.push({ from: debtor[0], to: creditor[0], cents });
    debtor[1] += cents;
    creditor[1] -= cents;
    if (debtor[1] === 0) i++;
    if (creditor[1] === 0) j--;
  }
  return transfers;
}
