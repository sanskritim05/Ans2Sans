import { placeCostLabel } from "@/lib/discovery";
import { trendBadge } from "@/lib/web-trends";
import { fmtMiles } from "@/lib/units";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Clock, Heart, Info, MapPin, RotateCcw, Sparkles, Wallet, X } from "lucide-react";
import type { Rec } from "@/lib/recommend";
import { fmtDuration, fmtHours } from "@/lib/dates";
import { Modal, Tag, money } from "./ui";
import { cn } from "@/lib/utils";

export function SwipeDeck({
  recs,
  onDecide,
  onUndo,
  canUndo,
}: {
  recs: Rec[];
  onDecide: (placeId: string, yes: boolean) => void;
  onUndo: () => void;
  canUndo: boolean;
}) {
  const [info, setInfo] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const deck = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ id: number; x: number; y: number; width: number } | null>(null);
  const pending = useRef<{ id: string; yes: boolean; timer: number } | null>(null);
  const top = recs[0];

  // Update only compositor-friendly transforms during a drag. Both cards use
  // the same displacement, so the reveal tracks the pointer in either direction.
  const move = (x: number, y: number, progress: number, dragging = false) => {
    const el = deck.current;
    if (!el) return;
    const amount = Math.min(1, progress);
    el.style.setProperty("--swipe-duration", dragging ? "0ms" : "240ms");
    el.style.setProperty(
      "--swipe-front",
      `translate3d(${x}px,${y}px,0) rotate(${Math.max(-14, Math.min(14, x / 23))}deg)`,
    );
    el.style.setProperty(
      "--swipe-back",
      `translate3d(0,${(1 - amount) * 9}px,0) scale(${0.95 + 0.05 * amount})`,
    );
    el.style.setProperty("--swipe-yes", String(x > 0 ? amount : 0));
    el.style.setProperty("--swipe-no", String(x < 0 ? amount : 0));
  };

  const finish = () => {
    const action = pending.current;
    if (!action) return;
    window.clearTimeout(action.timer);
    pending.current = null;
    setLeaving(false);
    onDecide(action.id, action.yes);
  };

  // Reset transforms only after the outgoing DOM node has been removed.
  useLayoutEffect(() => {
    gesture.current = null;
    move(0, 0, 0, true);
    setLeaving(false);
    return () => {
      if (pending.current) window.clearTimeout(pending.current.timer);
      pending.current = null;
    };
  }, [top?.place.id]);

  const decide = (yes: boolean, y = 0) => {
    if (!top || pending.current || gesture.current || info) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onDecide(top.place.id, yes);
      return;
    }
    setLeaving(true);
    const viewport = deck.current?.closest("main")?.clientWidth || window.innerWidth;
    const distance = (viewport + (deck.current?.clientWidth || 384)) / 2 + 90;
    move(yes ? distance : -distance, y, 1);
    // A hidden tab or a disabled CSS transition may never send transitionend.
    pending.current = { id: top.place.id, yes, timer: window.setTimeout(finish, 320) };
  };

  // Keyboard: right arrow = add, left arrow = skip, Backspace/Z = undo, I = more info.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (
        info ||
        pending.current ||
        gesture.current ||
        e.repeat ||
        t.tagName === "INPUT" ||
        t.tagName === "TEXTAREA"
      )
        return;
      if (e.key === "ArrowRight") decide(true);
      else if (e.key === "ArrowLeft") decide(false);
      else if ((e.key === "Backspace" || e.key.toLowerCase() === "z") && canUndo) onUndo();
      else if (e.key.toLowerCase() === "i" && top) setInfo(true);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (
      pending.current ||
      gesture.current ||
      e.button !== 0 ||
      (e.target as HTMLElement).closest("button")
    )
      return;
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      width: e.currentTarget.clientWidth || 384,
    };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const start = gesture.current;
    if (!start || start.id !== e.pointerId) return;
    const x = e.clientX - start.x;
    move(x, (e.clientY - start.y) * 0.18, Math.abs(x) / (start.width * 0.55), true);
  };
  const release = (e: React.PointerEvent) => {
    const start = gesture.current;
    if (!start || start.id !== e.pointerId) return;
    gesture.current = null;
    const x = e.clientX - start.x;
    if (e.type === "pointerup" && Math.abs(x) > Math.min(110, start.width * 0.28)) {
      decide(x > 0, (e.clientY - start.y) * 0.18);
    } else move(0, 0, 0);
  };

  return (
    <div>
      <div ref={deck} className="relative isolate mx-auto h-[min(66svh,560px)] w-full max-w-sm">
        {recs.slice(0, 2).map((card, index) => (
          <article
            key={card.place.id}
            aria-hidden={index !== 0}
            inert={index !== 0}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={release}
            onPointerCancel={release}
            onLostPointerCapture={release}
            onTransitionEnd={(e) => {
              if (index === 0 && e.target === e.currentTarget && e.propertyName === "transform")
                finish();
            }}
            style={{
              transform:
                index === 0
                  ? "var(--swipe-front, translate3d(0,0,0) rotate(0deg))"
                  : "var(--swipe-back, translate3d(0,9px,0) scale(0.95))",
              transitionDuration: "var(--swipe-duration, 0ms)",
            }}
            className={cn(
              "absolute inset-0 select-none overflow-hidden rounded-[2rem] bg-card shadow-lift transition-transform ease-out will-change-transform motion-reduce:transition-none",
              index === 0
                ? "z-10 cursor-grab touch-pan-y active:cursor-grabbing"
                : "pointer-events-none",
            )}
            aria-label={`${card.place.name}. Swipe right to add, left to skip.`}
          >
            <img
              src={card.place.image}
              alt={card.place.name}
              draggable={false}
              className="h-full w-full object-cover"
            />
            <div className="photo-fade absolute inset-0" />
            <span
              style={{ opacity: index === 0 ? "var(--swipe-yes, 0)" : 0 }}
              className="absolute left-5 top-6 -rotate-12 rounded-xl border-4 border-primary bg-card/85 px-3 py-1 font-display text-2xl font-bold text-primary-strong"
            >
              YES!
            </span>
            <span
              style={{ opacity: index === 0 ? "var(--swipe-no, 0)" : 0 }}
              className="absolute right-5 top-6 rotate-12 rounded-xl border-4 border-sea bg-card/85 px-3 py-1 font-display text-2xl font-bold text-sea-strong"
            >
              NOPE
            </span>
            <div className="absolute inset-x-0 bottom-0 space-y-2 p-5 text-on-photo">
              <div className="flex flex-wrap gap-1.5">
                <Tag tone="butter">{card.place.category}</Tag>
                {card.trending && <Tag tone="mint">{trendBadge(card.place.webTrend)}</Tag>}
              </div>
              <h2 className="text-3xl font-semibold leading-tight">{card.place.name}</h2>
              <p className="line-clamp-3 text-sm opacity-90">{card.place.description}</p>
              <div className="flex flex-wrap gap-3 text-xs font-bold">
                <span className="flex items-center gap-1">
                  <Wallet className="h-3.5 w-3.5" />
                  {placeCostLabel(card.place, money)}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {fmtDuration(card.place.duration)}
                </span>
                {card.nearestKm !== null && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {fmtMiles(card.nearestKm)} from your picks
                  </span>
                )}
              </div>
              <p className="flex items-start gap-1.5 rounded-2xl bg-on-photo/15 p-2 text-xs font-semibold">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {card.reasons[0]}
              </p>
              <button
                disabled={leaving}
                onClick={() => setInfo(true)}
                className="flex items-center gap-1 text-xs font-bold underline"
              >
                <Info className="h-3.5 w-3.5" />
                More Information
              </button>
            </div>
          </article>
        ))}
      </div>
      <div className="mt-5 flex items-center justify-center gap-5">
        <button
          aria-label="Undo"
          disabled={!canUndo || leaving}
          onClick={() => {
            if (!gesture.current && !pending.current) onUndo();
          }}
          className="tap flex h-12 w-12 items-center justify-center rounded-full bg-card text-muted-foreground shadow-soft disabled:opacity-40"
        >
          <RotateCcw className="h-5 w-5" />
        </button>
        <button
          aria-label="Skip"
          disabled={!top || leaving}
          onClick={() => decide(false)}
          className="tap flex h-16 w-16 items-center justify-center rounded-full bg-card text-sea shadow-lift disabled:opacity-40"
        >
          <X className="h-7 w-7" />
        </button>
        <button
          aria-label="Add to trip"
          disabled={!top || leaving}
          onClick={() => decide(true)}
          className={cn(
            "tap flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lift disabled:opacity-40",
          )}
        >
          <Heart className="h-7 w-7 fill-current" />
        </button>
      </div>
      {top && (
        <Modal open={info} onClose={() => setInfo(false)} title={top.place.name}>
          <img src={top.place.image} alt="" className="mb-3 h-44 w-full rounded-2xl object-cover" />
          <p>{top.place.description}</p>
          <ul className="mt-3 space-y-1 text-sm">
            <li>
              <b>Hours:</b> {fmtHours(top.place.open, top.place.close)} (planning estimate)
            </li>
            <li>
              <b>Suggested visit:</b> {fmtDuration(top.place.duration)}
            </li>
            <li>
              <b>Estimated cost:</b> {placeCostLabel(top.place, money)} per person
            </li>
            {top.place.discovery?.listedHours && (
              <li>
                <b>Mapped hours:</b> {top.place.discovery.listedHours} (check before visiting)
              </li>
            )}
            {top.place.discovery && (
              <li>
                <a
                  className="underline"
                  href={top.place.discovery.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View original listing
                </a>
              </li>
            )}
            {top.place.address && (
              <li>
                <b>Address:</b> {top.place.address}
              </li>
            )}
          </ul>
          {top.place.funFact && (
            <p className="mt-3 rounded-2xl bg-butter/70 p-3 text-sm">
              <b>Fun fact:</b> {top.place.funFact}
            </p>
          )}
          {top.trending && top.place.webTrend && (
            <div className="mt-3 rounded-2xl bg-card p-3 text-sm">
              <p className="font-bold">
                {top.place.webTrend.signal === "seasonal"
                  ? "Why visit during your trip"
                  : "Why it's trending"}
              </p>
              <p className="mt-1">{top.place.webTrend.reason}</p>
              <ul className="mt-2 space-y-1">
                {top.place.webTrend.sources.map((source) => (
                  <li key={source.url}>
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                    >
                      {source.title}
                    </a>
                    <span className="ml-1 text-xs text-muted-foreground">
                      {source.publishedDate}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">
                {top.place.webTrend.signal === "seasonal"
                  ? "Date-specific event or seasonal listing."
                  : "Recent web coverage, not live social engagement metrics."}
              </p>
            </div>
          )}
          <p className="mt-3 text-sm font-bold">Why we picked it</p>
          <ul className="list-inside list-disc text-sm text-muted-foreground">
            {top.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  );
}
