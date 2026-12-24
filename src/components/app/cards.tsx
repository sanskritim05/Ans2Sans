import { placeCostLabel } from "@/lib/discovery";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarHeart,
  Clapperboard,
  Clock,
  Heart,
  MapPin,
  Star,
  Wallet,
} from "lucide-react";
import type { City, Place, Trip } from "@/lib/types";
import { getCity, getPlace } from "@/data/registry";
import { daysUntil, fmtDuration, formatRange, formatShort, tripLength } from "@/lib/dates";
import { tripPhase, tripProgress } from "@/lib/trip-status";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";
import { ProgressBar, TONE_CYCLE, Tag, money, pillButton } from "./ui";

export function SaveHeart({
  refId,
  kind,
  className,
}: {
  refId: string;
  kind: "destination" | "attraction" | "restaurant" | "store";
  className?: string;
}) {
  const { isSaved, toggleSave } = useApp();
  const saved = isSaved(refId);
  return (
    <button
      aria-label={saved ? "Remove from bucket list" : "Save to bucket list"}
      aria-pressed={saved}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        toggleSave(refId, getPlace(refId)?.category === "Shopping" ? "store" : kind);
      }}
      className={cn(
        "tap flex h-10 w-10 items-center justify-center rounded-full bg-on-photo/90 backdrop-blur",
        className,
      )}
    >
      <Heart
        className={cn(
          "h-5 w-5 transition-all",
          saved ? "scale-110 fill-sea text-sea" : "text-foreground",
        )}
      />
    </button>
  );
}

export function DestinationCard({ city, wide }: { city: City; wide?: boolean }) {
  const navigate = useNavigate();
  const go = () => navigate({ to: "/destination/$id", params: { id: city.id } });
  return (
    <article
      role="link"
      tabIndex={0}
      aria-label={`Explore ${city.name}, ${city.country}`}
      onClick={go}
      onKeyDown={(e) => e.key === "Enter" && go()}
      className={cn(
        "tap group shrink-0 cursor-pointer snap-start overflow-hidden rounded-3xl bg-card shadow-soft hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        wide ? "w-full" : "w-60",
      )}
    >
      <div className="relative h-60 overflow-hidden">
        <img
          src={city.image}
          alt={`${city.name}, ${city.country}`}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <SaveHeart refId={city.id} kind="destination" className="absolute right-3 top-3" />
        <div className="photo-fade pointer-events-none absolute inset-0" />
        <div className="absolute bottom-3 left-4 text-on-photo">
          <h3 className="text-xl font-semibold leading-tight">{city.name}</h3>
          <p className="flex items-center gap-1 text-xs font-semibold">
            <MapPin className="h-3 w-3" />
            {city.country}
          </p>
        </div>
      </div>
      <div className="p-4">
        <p className="line-clamp-2 text-sm text-muted-foreground">{city.blurb}</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {city.tags.slice(0, 2).map((t, i) => (
              <Tag key={t} tone={TONE_CYCLE[(i + city.id.length) % TONE_CYCLE.length] ?? "blush"}>
                {t}
              </Tag>
            ))}
          </div>
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-strong transition-transform group-hover:translate-x-0.5"
            aria-hidden
          >
            <ArrowRight className="h-4 w-4" />
          </span>
        </div>
      </div>
    </article>
  );
}

export function PlaceRow({
  place,
  right,
  badge,
  onClick,
}: {
  place: Place;
  right?: React.ReactNode;
  badge?: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-3xl bg-card p-2.5 pr-3 shadow-soft",
        onClick && "tap cursor-pointer",
      )}
      onClick={onClick}
    >
      <img
        src={place.image}
        alt={place.name}
        loading="lazy"
        className="h-16 w-16 shrink-0 rounded-2xl object-cover"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{place.name}</p>
        <p className="line-clamp-2 text-xs text-muted-foreground">
          {place.address || place.description}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-bold text-muted-foreground">
          <span className="flex items-center gap-0.5">
            <Clock className="h-3 w-3" />
            {fmtDuration(place.duration)}
          </span>
          <span className="flex items-center gap-0.5">
            <Wallet className="h-3 w-3" />
            {placeCostLabel(place, money)}
          </span>
          {place.eventDate && (
            <span className="text-primary">Pop-up · {formatShort(place.eventDate)}</span>
          )}
          {badge}
        </div>
      </div>
      {right}
    </div>
  );
}

export function FilmCard({
  place,
  cityLabel,
  action,
  onAdd,
  added,
}: {
  place: Place;
  cityLabel: string;
  action: string;
  onAdd: () => void;
  added: boolean;
}) {
  const film = place.film;
  if (!film) return null;
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border bg-card">
      {place.image && !place.image.startsWith("data:") && (
        <img
          loading="lazy"
          className="h-36 w-full object-cover"
          alt={place.name}
          src={place.image}
        />
      )}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="flex items-center gap-2 text-xs font-bold text-primary-strong">
          <Clapperboard className="size-4 shrink-0" />
          {film.title} · {cityLabel}
        </p>
        <h3 className="text-lg font-semibold">{place.name}</h3>
        <p className="text-sm">{film.scene}</p>
        {place.address && (
          <p className="flex gap-1 text-xs text-muted-foreground">
            <MapPin className="size-3 shrink-0" />
            {place.address}
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-3 pt-2 text-xs font-bold">
          <button className={pillButton({ size: "sm" })} disabled={added} onClick={onAdd}>
            {added ? "Added" : action}
          </button>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`}
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            View map
          </a>
          {place.source === "ai" && (
            <a
              className="underline"
              target="_blank"
              rel="noreferrer"
              href={`https://www.google.com/search?q=${encodeURIComponent(film.title + " " + place.name + " filming location")}`}
            >
              Check filming details
            </a>
          )}
          {film.sourceUrl?.startsWith("https://") && (
            <a href={film.sourceUrl} target="_blank" rel="noreferrer" className="underline">
              Source
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

const statusTone = { active: "sea", upcoming: "blush", draft: "butter", past: "sand" } as const;
const statusLabel = {
  active: "In progress",
  upcoming: "Upcoming",
  draft: "Draft",
  past: "Completed",
} as const;

export function TripCard({ trip, actions }: { trip: Trip; actions?: React.ReactNode }) {
  const { today } = useApp();
  const city = getCity(trip.cityId);
  const phase = tripPhase(trip, today);
  const days =
    trip.startDate && trip.endDate >= trip.startDate ? tripLength(trip.startDate, trip.endDate) : 0;
  const prog = tripProgress(trip);
  const view: TripView =
    phase === "draft"
      ? resumeView(trip)
      : phase === "active"
        ? "active"
        : phase === "past"
          ? "capsule"
          : "itinerary";
  return (
    <article className="journal-card group overflow-hidden rounded-3xl transition-shadow hover:shadow-lift">
      <div className="travel-gradient relative h-44 overflow-hidden sm:h-48">
        {city && (
          <img
            src={city.image}
            alt={city.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        )}
        <div className="photo-fade absolute inset-0" />
        <Tag tone={statusTone[phase]} className="absolute left-3 top-3">
          {statusLabel[phase]}
        </Tag>
        {trip.group && (
          <Tag tone="lilac" className="absolute right-3 top-3">
            Group
          </Tag>
        )}
        <div className="absolute bottom-3 left-4 right-4 text-on-photo">
          <h3 className="truncate text-xl font-semibold">
            {trip.name || city?.name || "New trip"}
          </h3>
          <p className="flex items-center gap-1 text-xs font-semibold">
            <MapPin className="h-3 w-3" />
            {city ? `${city.name}, ${city.country}` : "Destination not set"}
          </p>
        </div>
      </div>
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-muted-foreground">
          {days > 0 ? (
            <span className="flex items-center gap-1">
              <CalendarHeart className="h-3.5 w-3.5" />
              {formatRange(trip.startDate, trip.endDate)}
            </span>
          ) : (
            <span>Dates not set</span>
          )}
          {days > 0 && (
            <span>
              {days} {days === 1 ? "day" : "days"}
            </span>
          )}
          {phase === "upcoming" && (
            <span className="text-sea">{daysUntil(trip.startDate, today)} days to go</span>
          )}
          {phase === "draft" && <span>Edited {formatShort(trip.updatedAt.slice(0, 10))}</span>}
        </div>
        {phase === "active" && <ProgressBar value={prog.pct} />}
        {phase === "draft" && <ProgressBar value={(Math.min(trip.step, 9) / 9) * 100} tone="sea" />}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TripLink
            trip={trip}
            view={view}
            className={pillButton({ size: "sm", variant: "primary" })}
          >
            {phase === "draft"
              ? "Continue Planning"
              : phase === "active"
                ? "Continue Exploring"
                : phase === "past"
                  ? "View Memories"
                  : "View itinerary"}
          </TripLink>
          {actions}
        </div>
      </div>
    </article>
  );
}

export type TripView =
  | "wizard"
  | "must-visit"
  | "swipe"
  | "review"
  | "itinerary"
  | "active"
  | "capsule"
  | "scrapbook"
  | "map"
  | "budget"
  | "group";

function resumeView(trip: Trip): TripView {
  if (trip.step <= 6) return "wizard";
  if (trip.step === 7) return "must-visit";
  if (trip.step === 8) return "swipe";
  if (trip.step === 9) return "review";
  return "itinerary";
}

export function TripLink({
  trip,
  view,
  className,
  children,
}: {
  trip: Pick<Trip, "id">;
  view: TripView;
  className?: string;
  children: React.ReactNode;
}) {
  const params = { id: trip.id };
  switch (view) {
    case "wizard":
      return (
        <Link to="/create-trip" search={{ tripId: trip.id }} className={className}>
          {children}
        </Link>
      );
    case "must-visit":
      return (
        <Link to="/trip/$id/must-visit" params={params} className={className}>
          {children}
        </Link>
      );
    case "swipe":
      return (
        <Link to="/trip/$id/swipe" params={params} className={className}>
          {children}
        </Link>
      );
    case "review":
      return (
        <Link to="/trip/$id/review" params={params} className={className}>
          {children}
        </Link>
      );
    case "itinerary":
      return (
        <Link to="/trip/$id/itinerary" params={params} className={className}>
          {children}
        </Link>
      );
    case "active":
      return (
        <Link to="/trip/$id/active" params={params} className={className}>
          {children}
        </Link>
      );
    case "capsule":
      return (
        <Link to="/trip/$id/capsule" params={params} className={className}>
          {children}
        </Link>
      );
    case "scrapbook":
      return (
        <Link to="/trip/$id/scrapbook" params={params} className={className}>
          {children}
        </Link>
      );
    case "map":
      return (
        <Link to="/trip/$id/map" params={params} className={className}>
          {children}
        </Link>
      );
    case "budget":
      return (
        <Link to="/trip/$id/budget" params={params} className={className}>
          {children}
        </Link>
      );
    case "group":
      return (
        <Link to="/trip/$id/group" params={params} className={className}>
          {children}
        </Link>
      );
  }
}

export function PriorityStar({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      aria-label={on ? "Unmark high priority" : "Mark high priority"}
      className={cn(
        "tap flex h-9 w-9 items-center justify-center rounded-full",
        on ? "bg-butter" : "bg-secondary",
      )}
    >
      <Star className={cn("h-4 w-4", on ? "fill-sea text-sea" : "text-muted-foreground")} />
    </button>
  );
}
