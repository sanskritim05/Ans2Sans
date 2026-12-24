import { useState } from "react";
import { ReceiptScan } from "@/components/app/ReceiptScan";
import { balances, mergeLedger, shares, updateLedger, type Settlement } from "@/lib/expenses";
import { myMemberId } from "@/lib/group";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowRight, PiggyBank, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  Card,
  EstimateNote,
  Field,
  Modal,
  Page,
  PageHeader,
  ProgressBar,
  inputCls,
  money,
  pillButton,
} from "@/components/app/ui";
import { addDays, formatShort } from "@/lib/dates";
import { useApp } from "@/lib/store";
import { EXPENSE_CATEGORIES, type ExpenseCategory } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Chip } from "@/components/app/ui";
import { getPlace } from "@/data/registry";
import { budgetBreakdown, cheaperOptions, STAY, total } from "@/lib/budget";
import { changeDayMode, layoutDay } from "@/lib/itinerary";
import type { Accommodation, Mode } from "@/lib/types";
import { seo } from "@/lib/seo";
import { palette, type PaletteColor } from "@/lib/theme";

export const Route = createFileRoute("/trip/$id/budget")({
  head: () => seo("Budget", "Track estimated and actual spending for your trip."),
  component: Budget,
});

const COLORS: Record<ExpenseCategory, string> = {
  Accommodation: "bg-chart-1",
  Food: "bg-chart-2",
  Transportation: "bg-chart-3",
  Attractions: "bg-chart-4",
  Shopping: "bg-chart-5",
  Other: "bg-chart-6",
};

function Budget() {
  const { id } = Route.useParams();
  const { getTrip, updateTrip, uid, today, state } = useApp();
  const trip = getTrip(id);
  const [busy, setBusy] = useState(false);
  const [split, setSplit] = useState(false);
  const [payer, setPayer] = useState("");
  const [people, setPeople] = useState<string[]>([]);
  const [payment, setPayment] = useState<Omit<Settlement, "id"> | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    category: "Food" as ExpenseCategory,
    amount: "",
    note: "",
    date: today,
  });
  const [err, setErr] = useState<string | undefined>();
  if (!trip)
    return (
      <Page>
        <PageHeader title="Trip not found" />
      </Page>
    );
  const { estimate: est, perDay } = budgetBreakdown(trip);
  const estTotal = total(est);
  const savings = estTotal > trip.budget * 0.95 ? cheaperOptions(trip) : [];
  const applySaving = (sv: (typeof savings)[number]) => {
    if (sv.kind === "swap") {
      updateTrip(id, (t) => ({
        ...t,
        places: [
          ...t.places.filter((p) => p.placeId !== sv.from.id),
          { placeId: sv.to.id, source: "swipe", priority: false },
        ],
        days: t.days.map((d, i) =>
          i === sv.dayIdx
            ? {
                ...d,
                activities: layoutDay(
                  d.activities.map((a) =>
                    a.id === sv.activityId
                      ? {
                          ...a,
                          id: `${sv.to.id}-save`,
                          placeId: sv.to.id,
                          costOverride: undefined,
                          duration: sv.to.duration,
                        }
                      : a,
                  ),
                  getPlace,
                  (d.startHour ?? t.startHour) * 60,
                  t.transport,
                ).activities,
              }
            : d,
        ),
      }));
      toast.success(`Swapped ${sv.from.name} for ${sv.to.name}`);
    } else if (sv.kind === "stay") {
      updateTrip(id, (t) => ({ ...t, accommodation: sv.to }));
      toast.success(`Switched to ${STAY[sv.to].label.toLowerCase()}`);
    } else {
      updateTrip(id, (t) => ({
        ...t,
        transport: "transit",
        days: t.days.map((d) => changeDayMode(d, getPlace, t.startHour, "transit")),
        transportModes: [...new Set<Mode>([...(t.transportModes ?? [t.transport]), "transit"])],
      }));
      toast.success("Switched to public transit");
    }
  };
  const members = trip.group?.members ?? [];
  const me = myMemberId(trip, state.user?.id);
  const memberName = (key: string) =>
    key === me ? "You" : (members.find((m) => m.id === key)?.name ?? "Traveler");
  const ledger = trip.group?.ledger ?? mergeLedger();
  const transfers = balances(ledger);
  const expenses = [...trip.expenses, ...ledger.bills];
  const startExpense = (shared = false) => {
    setForm({
      category: "Food",
      amount: "",
      note: "",
      date:
        trip.startDate && today < trip.startDate
          ? trip.startDate
          : trip.endDate && today > trip.endDate
            ? trip.endDate
            : today,
    });
    setSplit(shared);
    setPayer(me);
    setPeople(members.map((m) => m.id));
    setErr(undefined);
    setBusy(false);
    setOpen(true);
  };
  const removeShared = (key: string) =>
    updateTrip(id, (t) => ({ ...t, group: updateLedger(t.group, { removed: [key] }) }));
  const sumSpent = (items: typeof expenses) =>
    items.reduce((cents, e) => cents + Math.round(e.amount * 100), 0) / 100;
  const actual = sumSpent(expenses);
  const remaining = trip.budget - actual;
  const byCat = EXPENSE_CATEGORIES.map((c) => ({
    c,
    actual: sumSpent(expenses.filter((e) => e.category === c)),
    est: (est as Record<string, number>)[c] ?? 0,
  }));
  const maxCat = Math.max(1, ...byCat.map((x) => Math.max(x.actual, x.est)));
  const days = trip.days.length
    ? trip.days.map((d) => d.date)
    : trip.startDate
      ? [trip.startDate]
      : [];
  const daily = days.map((d) => ({
    d,
    v: sumSpent(expenses.filter((e) => e.date === d)),
  }));
  const maxDay = Math.max(1, ...daily.map((x) => x.v));
  const pct = trip.budget ? (actual / trip.budget) * 100 : 0;
  // conic donut from actual by category
  let acc = 0;
  const stops = byCat
    .filter((x) => x.actual > 0)
    .map((x) => {
      const from = (acc / Math.max(1, actual)) * 360;
      acc += x.actual;
      return `${palette[COLORS[x.c].replace("bg-", "") as PaletteColor]} ${from}deg ${(acc / Math.max(1, actual)) * 360}deg`;
    });

  const add = () => {
    const amount = Number(form.amount);
    if (busy) return;
    if (
      !Number.isSafeInteger(Math.round(amount * 100)) ||
      amount <= 0 ||
      !/^([0-9]+([.][0-9]{0,2})?|[.][0-9]{1,2})$/.test(form.amount)
    ) {
      setErr("Enter a positive amount with up to two decimal places");
      return;
    }
    if (!form.date) {
      setErr("Choose an expense date.");
      return;
    }
    if (
      split &&
      (!people.length || ![payer, ...people].every((key) => members.some((m) => m.id === key)))
    ) {
      setErr("Choose a payer and at least one person to split with.");
      return;
    }
    const bill = {
      id: uid("e"),
      category: form.category,
      amount,
      note: form.note.trim(),
      date: form.date,
    };
    updateTrip(id, (t) =>
      split
        ? {
            ...t,
            group: updateLedger(t.group, {
              bills: [{ ...bill, paidBy: payer, participants: people }],
            }),
          }
        : { ...t, expenses: [...t.expenses, bill] },
    );
    setOpen(false);
    setForm({ ...form, amount: "", note: "" });
    setErr(undefined);
    toast.success("Expense added");
  };

  return (
    <Page>
      <PageHeader
        title="Budget"
        back={false}
        subtitle={trip.name}
        action={
          <button onClick={() => startExpense()} className={pillButton({ size: "sm" })}>
            <Plus className="h-4 w-4" />
            Add expense
          </button>
        }
      />
      <Card>
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-5">
          <div
            className="relative h-28 w-28 shrink-0 rounded-full"
            style={{
              background: stops.length ? `conic-gradient(${stops.join(",")})` : palette.secondary,
            }}
            aria-hidden
          >
            <div className="absolute inset-3 flex flex-col items-center justify-center rounded-full bg-card">
              <span className="text-[10px] font-bold text-muted-foreground">spent</span>
              <span className="font-display text-lg font-semibold">{Math.round(pct)}%</span>
            </div>
          </div>
          <div className="grid w-full flex-1 grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs font-bold text-muted-foreground">Total budget</p>
              <p className="font-display text-xl font-semibold">
                {money(trip.budget, trip.currency)}
              </p>
            </div>
            <div>
              <p className="text-xs font-bold text-muted-foreground">Estimated</p>
              <p className="font-display text-xl font-semibold">{money(estTotal, trip.currency)}</p>
            </div>
            <div>
              <p className="text-xs font-bold text-muted-foreground">Actual spent</p>
              <p className="font-display text-xl font-semibold">{money(actual, trip.currency)}</p>
            </div>
            <div>
              <p className="text-xs font-bold text-muted-foreground">Remaining</p>
              <p
                className={cn(
                  "font-display text-xl font-semibold",
                  remaining < 0 && "text-destructive",
                )}
              >
                {money(remaining, trip.currency)}
              </p>
            </div>
          </div>
        </div>
        <ProgressBar value={pct} tone={pct > 100 ? "sea" : "blush"} className="mt-4" />
        <details className="mt-4 border-t pt-3 text-sm">
          <summary className="cursor-pointer font-bold">How is this calculated?</summary>
          <p className="my-3">
            Your total budget is the spending limit you set for everyone. Logged expenses reduce
            your remaining budget. The estimate below changes as you edit your itinerary.
          </p>
          <dl className="space-y-2">
            {(
              [
                [
                  "Accommodation",
                  "Estimated nightly cost for your selected stay and group size. Own place is free.",
                ],
                [
                  "Food",
                  "Listed restaurant and café prices or your edits, per traveler. Breaks without a venue cost nothing.",
                ],
                [
                  "Transportation",
                  "Estimated fares between scheduled stops only. Walking is free.",
                ],
                [
                  "Attractions",
                  "Listed admission prices per traveler, unless you set a custom price.",
                ],
                [
                  "Shopping",
                  "Each shopping stop uses your price or the listed estimate per traveler.",
                ],
              ] as const
            ).map(([category, explanation]) => (
              <div key={category}>
                <dt className="flex justify-between gap-2 font-semibold">
                  <span>{category}</span>
                  <span>{money(est[category], trip.currency)}</span>
                </dt>
                <dd className="text-xs text-muted-foreground">{explanation}</dd>
              </div>
            ))}
            <div className="flex justify-between border-t pt-2 font-bold">
              <dt>Estimated total</dt>
              <dd>{money(estTotal, trip.currency)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-muted-foreground">
            Skipped stops and places outside the itinerary are excluded.
            {trip.currency !== "USD" &&
              " Prices use USD amounts. Changing the currency changes the display symbol without converting prices."}
          </p>
        </details>
      </Card>

      {savings.length > 0 && (
        <Card className="mt-4 bg-mint/60">
          <p className="flex items-center gap-2 font-bold">
            <PiggyBank className="h-5 w-5 text-primary-strong" />
            {estTotal > trip.budget
              ? `About ${money(estTotal - trip.budget, trip.currency)} over. Here's how to save`
              : "Close to your limit? Easy ways to save"}
          </p>
          <ul className="mt-3 space-y-2">
            {savings.map((sv, i) => (
              <li
                key={i}
                className="flex items-center gap-3 rounded-2xl bg-card p-3 text-sm shadow-soft"
              >
                <span className="flex-1">
                  {sv.kind === "swap" ? (
                    <>
                      <b>{sv.from.name}</b> <ArrowRight className="inline h-3.5 w-3.5" />{" "}
                      <b>{sv.to.name}</b>{" "}
                      <span className="text-muted-foreground">(similar, nearby)</span>
                    </>
                  ) : sv.kind === "stay" ? (
                    <>
                      Stay in a <b>{STAY[sv.to].label.toLowerCase()}</b> instead
                    </>
                  ) : (
                    <>
                      Use <b>public transit</b> instead of driving
                    </>
                  )}
                </span>
                <span className="font-extrabold text-sea-strong">
                  −{money(sv.save, trip.currency)}
                </span>
                <button onClick={() => applySaving(sv)} className={pillButton({ size: "xs" })}>
                  Apply
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="mt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold">By category</p>
          <button
            className={pillButton({ variant: "outline", size: "sm" })}
            onClick={() => startExpense()}
          >
            Add receipt
          </button>
        </div>
        <div className="space-y-3">
          {byCat.map((x) => (
            <div key={x.c}>
              <div className="flex justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5">
                  <span className={cn("h-2.5 w-2.5 rounded-full", COLORS[x.c])} />
                  {x.c}
                </span>
                <span>
                  {money(x.actual, trip.currency)}{" "}
                  <span className="text-muted-foreground">
                    / est. {money(x.est, trip.currency)}
                  </span>
                </span>
              </div>
              <div className="relative mt-1 h-2.5 rounded-full bg-secondary">
                <div
                  className="absolute inset-y-0 left-0 rounded-full border-2 border-dashed border-border"
                  style={{ width: `${(x.est / maxCat) * 100}%` }}
                />
                <div
                  className={cn("absolute inset-y-0 left-0 rounded-full", COLORS[x.c])}
                  style={{ width: `${(x.actual / maxCat) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">
          Solid bars show spending. Dashed outlines show estimates.
          {members.length > 1 &&
            " Spending includes your private expenses and the full amount of shared bills."}
        </p>
      </Card>

      <Card className="mt-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="balances" className="scroll-mt-24 text-xl font-semibold">
            Group balances
          </h2>
          {members.length > 1 && (
            <button className={pillButton({ size: "sm" })} onClick={() => startExpense(true)}>
              Split an expense
            </button>
          )}
        </div>
        {members.length < 2 ? (
          <p className="text-sm">
            <Link className="font-bold underline" to="/trip/$id/group" params={{ id }}>
              Invite friends
            </Link>{" "}
            to split bills once they join.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {!ledger.bills.length
              ? "Choose who paid and who shared each bill."
              : transfers.length
                ? "These payments settle the group’s combined balances."
                : "All settled up!"}{" "}
            Private expenses stay out of the split.
          </p>
        )}
        {transfers.map((p) => (
          <div
            key={p.from + "-" + p.to}
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-secondary p-3 text-sm"
          >
            <span>
              {memberName(p.from)} {p.from === me ? "owe" : "owes"}{" "}
              {p.to === me ? "you" : memberName(p.to)} <b>{money(p.cents / 100, trip.currency)}</b>
            </span>
            <button
              className={pillButton({ variant: "outline", size: "sm" })}
              onClick={() => setPayment(p)}
            >
              Record payment
            </button>
          </div>
        ))}
        {ledger.payments.map((p) => (
          <div key={p.id} className="flex justify-between gap-2 text-sm">
            <span>
              {memberName(p.from)} paid {p.to === me ? "you" : memberName(p.to)}{" "}
              {money(p.cents / 100, trip.currency)}
            </span>
            <button className="underline" onClick={() => removeShared(p.id)}>
              Undo
            </button>
          </div>
        ))}
      </Card>
      <Modal open={!!payment} title="Record repayment?" onClose={() => setPayment(null)}>
        {payment && (
          <>
            <p>
              {memberName(payment.from)} paid {payment.to === me ? "you" : memberName(payment.to)}{" "}
              <b>{money(payment.cents / 100, trip.currency)}</b>. This updates balances for
              everyone. No money is transferred.
            </p>
            <button
              className={pillButton({ className: "mt-4" })}
              disabled={
                !transfers.some(
                  (p) =>
                    p.from === payment.from && p.to === payment.to && p.cents === payment.cents,
                )
              }
              onClick={() => {
                const paid = { ...payment, id: uid("payment") };
                updateTrip(id, (t) => ({
                  ...t,
                  group: updateLedger(t.group, { payments: [paid] }),
                }));
                setPayment(null);
              }}
            >
              Confirm payment
            </button>
          </>
        )}
      </Modal>

      <section className="mt-6">
        <h2 className="mb-3 text-xl font-semibold">Actual expenses</h2>
        {!expenses.length && (
          <p className="rounded-3xl bg-card p-5 text-center text-sm text-muted-foreground">
            No expenses logged yet.
          </p>
        )}
        <ul className="space-y-2">
          {[...expenses]
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((e) => {
              const shared = ledger.bills.find((b) => b.id === e.id);
              return (
                <li
                  key={e.id}
                  className="flex items-center gap-3 rounded-2xl bg-card p-3 shadow-soft"
                >
                  <span
                    className={cn("h-9 w-9 shrink-0 rounded-full", COLORS[e.category])}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{e.note || e.category}</p>
                    <p className="text-xs text-muted-foreground">
                      {e.category} · {formatShort(e.date)} · {shared ? "Shared" : "Private"}
                    </p>
                    {shared && (
                      <p className="text-xs">
                        {memberName(shared.paidBy)} paid ·{" "}
                        {shares(shared.amount, shared.participants)
                          .map((x) => memberName(x.id) + " " + money(x.cents / 100, trip.currency))
                          .join(" · ")}
                      </p>
                    )}
                  </div>
                  <p className="font-bold">{money(e.amount, trip.currency)}</p>
                  <button
                    aria-label="Delete expense"
                    onClick={() =>
                      shared
                        ? window.confirm("Delete this expense for everyone?") && removeShared(e.id)
                        : updateTrip(id, (t) => ({
                            ...t,
                            expenses: t.expenses.filter((x) => x.id !== e.id),
                          }))
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-sea"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
        </ul>
      </section>
      <details className="mt-6 rounded-2xl border bg-card p-4">
        <summary className="cursor-pointer font-bold">
          Spending breakdown &amp; stay preferences
        </summary>
        <Card className="mt-4">
          <p className="mb-2 font-bold">Where you're staying</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(STAY) as Accommodation[]).map((k) => (
              <Chip
                key={k}
                selected={(trip.accommodation ?? "hotel") === k}
                onClick={() => updateTrip(id, (t) => ({ ...t, accommodation: k }))}
              >
                {STAY[k].label}
                {k === "own" && ` · ${money(0, trip.currency)}`}
              </Chip>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Estimated stay: {money(est.Accommodation, trip.currency)} for {trip.travelers} traveler
            {trip.travelers > 1 ? "s" : ""}.
          </p>
        </Card>

        {perDay.length > 0 && (
          <Card className="mt-4">
            <p className="mb-3 font-bold">Estimated cost per day</p>
            <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              {perDay.map((v, i) => (
                <li key={i} className="rounded-2xl bg-secondary p-2 text-center">
                  <span className="block text-[11px] font-bold text-muted-foreground">
                    Day {i + 1}
                  </span>
                  <span className="font-display text-lg font-semibold">
                    {money(v, trip.currency)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {daily.length > 0 && (
          <Card className="mt-4">
            <p className="mb-3 font-bold">Daily spending</p>
            <div className="flex h-36 items-end gap-2">
              {daily.map((x, i) => (
                <div key={x.d} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[10px] font-bold">
                    {x.v ? money(x.v, trip.currency) : ""}
                  </span>
                  <div
                    className="w-full rounded-t-xl bg-primary transition-all"
                    style={{ height: `${(x.v / maxDay) * 100}px`, minHeight: 4 }}
                  />
                  <span className="text-[10px] font-bold text-muted-foreground">D{i + 1}</span>
                </div>
              ))}
            </div>
          </Card>
        )}
      </details>
      <div className="mt-4">
        <EstimateNote>
          Estimates use your itinerary and selected stay. Actual expenses are what you log.
        </EstimateNote>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add expense">
        <div className="space-y-4">
          <ReceiptScan
            onBusy={setBusy}
            onRead={(data) => {
              setForm((f) => ({ ...f, ...data }));
              setErr(undefined);
            }}
          />
          <Field label={`Amount (${trip.currency})`}>
            <input
              autoFocus
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              disabled={busy}
              className={inputCls}
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
            />
          </Field>
          <Field label="Category">
            <select
              className={inputCls}
              disabled={busy}
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Date">
            <input
              type="date"
              className={inputCls}
              min={trip.startDate || undefined}
              max={trip.endDate ? addDays(trip.endDate, 0) : undefined}
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
          </Field>
          <Field label="Note (optional)">
            <input
              className={inputCls}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="Gelato stop"
            />
          </Field>
          {members.length > 1 && (
            <div className="space-y-3 rounded-2xl bg-secondary p-3 text-sm">
              <label className="flex items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={split}
                  onChange={(e) => setSplit(e.target.checked)}
                />
                Split with group
              </label>
              {split && (
                <>
                  <p>Everyone in this trip can see the amount, category, date, note and split.</p>
                  <Field label="Paid by">
                    <select
                      className={inputCls}
                      value={payer}
                      onChange={(e) => setPayer(e.target.value)}
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {memberName(m.id)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <fieldset className="space-y-2">
                    <legend className="mb-2 font-bold">Split equally between</legend>
                    {members.map((m) => {
                      const part = shares(Number(form.amount), people).find((x) => x.id === m.id);
                      return (
                        <label key={m.id} className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={!!part}
                            onChange={() =>
                              setPeople(
                                part ? people.filter((key) => key !== m.id) : [...people, m.id],
                              )
                            }
                          />
                          {memberName(m.id)}
                          {part && Number(form.amount) > 0 && (
                            <span className="ml-auto">
                              {money(part.cents / 100, trip.currency)}
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </fieldset>
                </>
              )}
            </div>
          )}
          {err && (
            <p role="alert" className="text-sm text-destructive">
              {err}
            </p>
          )}
          <button
            disabled={busy}
            onClick={add}
            className={pillButton({ size: "lg", className: "w-full" })}
          >
            {busy ? "Reading receipt…" : split ? "Add shared expense" : "Add expense"}
          </button>
        </div>
      </Modal>
    </Page>
  );
}
