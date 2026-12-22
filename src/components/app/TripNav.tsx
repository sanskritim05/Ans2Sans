import { useEffect, useRef } from "react";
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
} from "lucide-react";
import type { Trip } from "@/lib/types";

export function TripNav({ trip }: { trip: Trip }) {
  const id = trip.id;
  const path = useRouterState({ select: (s) => s.location.pathname });
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = navRef.current;
    const tab = nav?.querySelector<HTMLElement>('[data-status="active"]');
    if (!nav || !tab) return;
    const left =
      tab.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft;
    if (left < nav.scrollLeft || left + tab.offsetWidth > nav.scrollLeft + nav.clientWidth)
      nav.scrollLeft = Math.max(0, left - (nav.clientWidth - tab.offsetWidth) / 2);
  }, [path]);
  const links = [
    { to: "/trip/$id/itinerary", label: "Itinerary", Icon: CalendarDays },
    { to: "/trip/$id/map", label: "Map", Icon: Map },
    { to: "/trip/$id/prepare", label: "Prepare", Icon: Luggage },
    { to: "/trip/$id/budget", label: "Budget", Icon: Wallet },
    { to: "/trip/$id/group", label: "Group", Icon: Users },
    { to: "/trip/$id/active", label: "Travel mode", Icon: Navigation },
    { to: "/trip/$id/capsule", label: "Capsule", Icon: Camera },
    { to: "/trip/$id/scrapbook", label: "Scrapbook", Icon: BookHeart },
  ] as const;
  return (
    <div className="no-print border-b bg-card/85 px-5 pt-3 backdrop-blur sm:px-8">
      <div className="mx-auto max-w-[82rem]">
        <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <Link className="shrink-0 hover:text-primary" to="/trips">
            My trips
          </Link>
          <span>/</span>
          <span className="truncate font-bold text-foreground">{trip.name || "Trip"}</span>
        </div>
        <nav
          ref={navRef}
          aria-label="Trip workspace"
          className="no-scrollbar -mx-2 flex gap-1 overflow-x-auto px-2 pt-2"
        >
          {links
            .filter(
              (l) =>
                trip.days.length ||
                ![
                  "/trip/$id/active",
                  "/trip/$id/map",
                  "/trip/$id/capsule",
                  "/trip/$id/scrapbook",
                ].includes(l.to),
            )
            .map(({ to, label, Icon }) => (
              <Link
                key={to}
                to={to}
                params={{ id }}
                activeOptions={{ exact: true }}
                className="flex min-h-12 shrink-0 items-center gap-1.5 border-b-2 border-transparent px-3 text-sm font-bold text-muted-foreground transition-colors hover:text-primary data-[status=active]:border-primary data-[status=active]:text-primary"
              >
                <Icon className="size-4" />
                {label}
              </Link>
            ))}
        </nav>
      </div>
    </div>
  );
}
