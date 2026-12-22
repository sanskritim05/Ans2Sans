import { Link, useRouterState } from "@tanstack/react-router";
import {
  BookHeart,
  Compass,
  Home,
  Map,
  Plus,
  User,
  Utensils,
  Heart,
  Menu,
  ChevronRight,
  CloudOff,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { useState } from "react";
import { Brand } from "./Brand";
import { Modal } from "./ui";

const tabs = [
  { to: "/", label: "Home", icon: Home },
  { to: "/explore", label: "Explore", icon: Compass },
  { to: "/trips", label: "My trips", icon: Map },
  { to: "/bucket-list", label: "Saved", icon: Heart },
  { to: "/food", label: "Food & cafés", icon: Utensils },
  { to: "/memories", label: "Memories", icon: BookHeart },
  { to: "/profile", label: "Profile", icon: User },
] as const;

function useActiveTab() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (to: string) =>
    to === "/"
      ? path === "/"
      : to === "/trips"
        ? path === "/trips" || path.startsWith("/trip/") || path === "/create-trip"
        : to === "/explore"
          ? path.startsWith("/explore") || path.startsWith("/destination/")
          : path === to;
}

export function BottomNav() {
  const active = useActiveTab();
  const [more, setMore] = useState(false);
  return (
    <>
      <nav
        aria-label="Main navigation"
        className="app-nav no-print fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 shadow-[0_-6px_25px_-20px_#263c30] backdrop-blur lg:hidden"
      >
        <ul className="mx-auto flex max-w-2xl items-stretch px-1">
          {tabs.slice(0, 4).map(({ to, label, icon: Icon }) => (
            <li key={to} className="min-w-0 flex-1">
              <Link
                to={to}
                aria-current={active(to) ? "page" : undefined}
                className={`group flex h-full flex-col items-center justify-center gap-1 text-[11px] font-bold ${active(to) ? "text-primary" : "text-muted-foreground"}`}
              >
                <span
                  className={`grid h-8 w-12 place-items-center rounded-full transition-colors ${active(to) ? "bg-primary-soft" : "group-hover:bg-secondary"}`}
                >
                  <Icon className="size-5" strokeWidth={active(to) ? 2.4 : 1.8} />
                </span>
                {label}
              </Link>
            </li>
          ))}
          <li className="min-w-0 flex-1">
            <button
              onClick={() => setMore(true)}
              aria-haspopup="dialog"
              aria-expanded={more}
              className={`flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] font-bold ${tabs.slice(4).some((t) => active(t.to)) ? "text-primary" : "text-muted-foreground"}`}
            >
              <span className="grid h-8 w-12 place-items-center rounded-full">
                <Menu className="size-5" />
              </span>
              More
            </button>
          </li>
        </ul>
      </nav>
      <Modal open={more} onClose={() => setMore(false)} title="More">
        <div className="space-y-2 pb-3">
          {tabs.slice(4).map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              onClick={() => setMore(false)}
              className="flex min-h-14 items-center gap-3 rounded-2xl bg-secondary px-4 font-bold"
            >
              <Icon className="size-5 text-sea" /> {label}
              <ChevronRight className="ml-auto size-4" />
            </Link>
          ))}
          <Link
            to="/create-trip"
            onClick={() => setMore(false)}
            className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-primary font-bold text-primary-foreground"
          >
            <Plus className="size-5" /> Plan a trip
          </Link>
        </div>
      </Modal>
    </>
  );
}

export function SideNav() {
  const { state, online } = useApp();
  const active = useActiveTab();
  return (
    <aside className="no-print fixed inset-y-0 left-0 z-40 hidden w-64 flex-col overflow-y-auto border-r bg-card px-4 py-6 lg:flex">
      <Link to="/" className="mb-9 px-2" aria-label="Ans2Sans home">
        <Brand />
      </Link>
      <Link
        to="/create-trip"
        className="tap mb-8 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary font-bold text-primary-foreground shadow-soft"
      >
        <Plus className="size-5" /> Plan a trip
      </Link>
      <nav aria-label="Main navigation">
        <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[.16em] text-muted-foreground">
          Your travel space
        </p>
        <ul className="space-y-1.5">
          {tabs.slice(0, 6).map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <Link
                to={to}
                aria-current={active(to) ? "page" : undefined}
                className={`relative flex min-h-12 items-center gap-3 rounded-xl px-3.5 text-sm font-bold transition-colors hover:bg-secondary ${active(to) ? "bg-primary-soft text-primary" : "text-muted-foreground"}`}
              >
                <Icon className="size-[19px] shrink-0" strokeWidth={active(to) ? 2.4 : 1.8} />{" "}
                {label}
                {active(to) && <span className="ml-auto size-1.5 rounded-full bg-primary" />}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-auto pt-8">
        {(!online || state.user?.id === "local") && (
          <p className="mb-3 flex items-center gap-2 px-2 text-xs text-muted-foreground">
            <CloudOff className="size-4 shrink-0" />
            {state.user?.id === "local" ? "Guest · saved on this device" : "Connection unavailable"}
          </p>
        )}
        <Link
          to="/profile"
          className="flex items-center gap-3 rounded-2xl border bg-background p-3 hover:bg-secondary"
        >
          <Avatar
            name={state.user?.name ?? "Traveler"}
            src={state.user?.avatar ?? null}
            size="sm"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold">
              {state.user?.name ?? "Traveler"}
            </span>
            <span className="block truncate text-xs text-muted-foreground">Account & settings</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      </div>
    </aside>
  );
}

export function Avatar({
  name,
  src,
  size = "md",
}: {
  name: string;
  src: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const dim =
    size === "lg"
      ? "h-24 w-24 text-3xl"
      : size === "sm"
        ? "h-9 w-9 text-sm"
        : "h-11 w-11 text-base";
  return src ? (
    <img
      src={src}
      alt={name}
      className={`${dim} shrink-0 rounded-full object-cover ring-2 ring-card`}
    />
  ) : (
    <span
      className={`${dim} grid shrink-0 place-items-center rounded-full bg-sea-soft font-display font-bold text-sea-strong ring-2 ring-card`}
    >
      {name.trim().charAt(0).toUpperCase() || "T"}
    </span>
  );
}
