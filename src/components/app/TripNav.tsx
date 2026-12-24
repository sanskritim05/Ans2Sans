import { useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  CalendarDays,
  Map,
  Luggage,
  Wallet,
  Users,
  Navigation,
  Camera,
  BookHeart,
  LayoutGrid,
  ChevronRight,
  PencilLine,
  Sparkles,
} from "lucide-react";
import type { Trip } from "@/lib/types";
import { useApp } from "@/lib/store";
import { tripPhase } from "@/lib/trip-status";
import { Modal } from "./ui";

const links = [
  {
    to: "/trip/$id/itinerary",
    label: "Itinerary",
    Icon: CalendarDays,
    description: "Your day-by-day plan",
  },
  { to: "/trip/$id/map", label: "Map", Icon: Map, description: "Routes and directions" },
  {
    to: "/trip/$id/prepare",
    label: "Prepare",
    Icon: Luggage,
    description: "Packing, checklist and downloads",
  },
  { to: "/trip/$id/budget", label: "Budget", Icon: Wallet, description: "Estimates and expenses" },
  {
    to: "/trip/$id/group",
    label: "Group planning",
    Icon: Users,
    description: "Invite friends, share and vote",
  },
  {
    to: "/trip/$id/active",
    label: "Today",
    Icon: Navigation,
    description: "Travel mode and check-ins",
  },
  {
    to: "/trip/$id/assistant",
    label: "Travel assistant",
    Icon: Sparkles,
    description: "Help while you're away",
  },
  {
    to: "/trip/$id/capsule",
    label: "Time capsule",
    Icon: Camera,
    description: "Photos and trip highlights",
  },
  {
    to: "/trip/$id/scrapbook",
    label: "Scrapbook",
    Icon: BookHeart,
    description: "Your travel journal",
  },
] as const;

export function TripNav({ trip }: { trip: Trip }) {
  const id = trip.id;
  const { today } = useApp();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const day = useRouterState({ select: (s) => s.location.search.day });
  const [open, setOpen] = useState(false);
  const phase = tripPhase(trip, today);
  const visible = [
    links[0],
    ...(trip.days.length ? [links[1]] : []),
    phase === "active" && trip.days.length ? links[5] : links[2],
  ];
  const current = links.find((l) => path === l.to.replace("$id", id));
  const extra = !!current && !visible.some((l) => l.to === current.to);
  const tab =
    "flex min-h-12 min-w-0 flex-1 items-center justify-center gap-1.5 border-b-2 border-transparent px-1.5 text-xs font-bold text-muted-foreground hover:text-primary sm:flex-none sm:px-5 sm:text-sm";
  const toolGroups = [
    { title: "Plan & organize", items: [links[2], links[3], links[4]] },
    { title: "While traveling", items: [links[1], links[5], links[6]] },
    { title: "After your trip", items: [links[7], links[8]] },
  ];
  return (
    <div className="no-print border-b bg-card/90 px-4 pt-3 sm:px-8">
      <div className="mx-auto max-w-[82rem]">
        <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <Link className="shrink-0 hover:text-primary" to="/trips">
            My trips
          </Link>
          <span>/</span>
          <span className="truncate font-bold text-foreground">{trip.name || "Trip"}</span>
        </div>
        <nav aria-label="Trip workspace" className="mt-1 flex items-stretch gap-0.5">
          {visible.map(({ to, label, Icon }) => (
            <Link
              key={to}
              to={to}
              params={{ id }}
              search={
                (to === links[0].to || to === links[1].to) && typeof day === "number" ? { day } : {}
              }
              activeOptions={{ exact: true, includeSearch: false }}
              className={
                tab + " data-[status=active]:border-primary data-[status=active]:text-primary"
              }
            >
              <Icon className="size-4 shrink-0" />
              <span>{label}</span>
            </Link>
          ))}
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={open}
            className={tab + (extra ? " !border-primary !text-primary" : "")}
          >
            <LayoutGrid className="size-4 shrink-0" />
            <span>Tools</span>
          </button>
        </nav>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Trip tools">
        <div className="space-y-4">
          {toolGroups.map(({ title, items }) => {
            const available = items.filter(
              (l) =>
                !visible.some((v) => v.to === l.to) &&
                (trip.days.length > 0 ||
                  ![links[1].to, links[5].to, links[6].to, links[7].to, links[8].to].some(
                    (to) => to === l.to,
                  )),
            );
            if (!available.length && title !== "Plan & organize") return null;
            return (
              <section key={title}>
                <h3 className="mb-1.5 text-xs font-bold text-muted-foreground">{title}</h3>
                <div className="divide-y rounded-2xl border bg-card">
                  {available.map(({ to, label, Icon, description }) => (
                    <Link
                      key={to}
                      to={to}
                      params={{ id }}
                      onClick={() => setOpen(false)}
                      className="flex min-h-14 items-center gap-3 p-3 hover:bg-secondary"
                      activeOptions={{ exact: true }}
                    >
                      <Icon className="size-5 shrink-0 text-sea-strong" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold">{label}</span>
                        <span className="block text-xs text-muted-foreground">{description}</span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                    </Link>
                  ))}
                  {title === "Plan & organize" && (
                    <Link
                      to="/create-trip"
                      search={{ tripId: id, step: 1 }}
                      onClick={() => setOpen(false)}
                      className="flex min-h-14 items-center gap-3 p-3 hover:bg-secondary"
                    >
                      <PencilLine className="size-5 shrink-0 text-sea-strong" />
                      <span className="flex-1">
                        <span className="block text-sm font-bold">Trip settings</span>
                        <span className="block text-xs text-muted-foreground">
                          Dates, travelers and preferences
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                    </Link>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </Modal>
    </div>
  );
}
