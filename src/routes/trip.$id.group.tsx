import { addStops, placement } from "@/lib/add-stop";
import { AddByAddress } from "@/components/app/AddByAddress";
import { VenueStatus } from "@/components/app/VenueResults";
import { asPlace, matchesPlace } from "@/services/place-search";
import { useVenues } from "@/lib/use-venues";
import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Check,
  Copy,
  Crown,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Share2,
  ThumbsDown,
  ThumbsUp,
  Users,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/app/Nav";
import {
  Card,
  EmptyState,
  Modal,
  Page,
  PageHeader,
  Tag,
  inputCls,
  pillButton,
} from "@/components/app/ui";
import { getCity, getPlace } from "@/data/registry";
import { memberColor, myMemberId } from "@/lib/group";
import { useGroupActions } from "@/lib/group-sync";
import { useCityPlaces } from "@/lib/hooks";
import { useApp } from "@/lib/store";
import type { Group as GroupT, Place } from "@/lib/types";
import { cn } from "@/lib/utils";
import { seo } from "@/lib/seo";
import { palette } from "@/lib/theme";

export const Route = createFileRoute("/trip/$id/group")({
  head: () => seo("Group trip", "Plan together: suggest places, vote and share memories."),
  component: Group,
});

function Group() {
  const { id } = Route.useParams();
  const { getTrip, updateTrip, state, online, savePlaces, today } = useApp();
  const actions = useGroupActions();
  const navigate = useNavigate();
  const trip = getTrip(id);
  const [busy, setBusy] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [q, setQ] = useState("");
  const city = getCity(trip?.cityId);
  const venues = useVenues(city && suggesting ? q : "", city);
  const { places } = useCityPlaces(trip?.cityId, trip);
  if (!trip)
    return (
      <Page>
        <PageHeader title="Trip not found" />
      </Page>
    );

  if (state.user?.id === "local")
    return (
      <Page>
        <PageHeader title="Plan together" subtitle={trip.name} />
        <EmptyState
          icon={<Users className="size-6" />}
          title="Invite friends with a free account"
          body="Your guest plan stays on this device. Create an account to keep it and share your trip with friends."
        >
          <Link
            to="/auth"
            search={{ mode: "signup", next: `/trip/${id}/group` }}
            className={pillButton()}
          >
            Create account
          </Link>
        </EmptyState>
      </Page>
    );
  const g = trip.group;
  const userId = state.user?.id;
  const canShare = !!userId && userId !== "local" && online;

  if (!g) {
    return (
      <Page>
        <PageHeader title="Plan together" subtitle={trip.name} />
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="Plan this trip together"
          body="Start a group, then create an invite link. Friends sign in or create an account and tap Join the trip. You’ll all see the same itinerary."
        >
          <button
            onClick={() =>
              updateTrip(id, (t) => ({
                ...t,
                travelerType: t.travelerType === "solo" ? "friends" : t.travelerType,
                group: {
                  inviteCode: "",
                  finalized: false,
                  members: [
                    {
                      id: userId ?? "me",
                      name: state.user?.name ?? "You",
                      role: "organizer",
                      color: memberColor(0),
                    },
                  ],
                  suggestions: [],
                },
              }))
            }
            className={pillButton()}
          >
            <Users className="h-4 w-4" />
            Start a group trip
          </button>
        </EmptyState>
      </Page>
    );
  }

  const me = myMemberId(trip, userId);
  const isOrganizer = g.members.find((m) => m.id === me)?.role === "organizer";
  const memberName = (mid: string) =>
    mid === me ? "You" : (g.members.find((m) => m.id === mid)?.name ?? "Someone");
  const link =
    typeof window !== "undefined" && g.inviteCode
      ? `${window.location.origin}/join/${g.inviteCode}`
      : "";
  const setGroup = (fn: (g: GroupT) => GroupT) =>
    updateTrip(id, (t) => ({ ...t, group: t.group && fn(t.group) }));
  const vote = (pid: string, v: "yes" | "no") =>
    setGroup((gr) => ({
      ...gr,
      suggestions: gr.suggestions.map((s) =>
        s.placeId === pid ? { ...s, votes: { ...s.votes, [me]: v } } : s,
      ),
    }));
  const suggest = (p: Place) => {
    savePlaces([p]);
    setGroup((gr) =>
      gr.suggestions.some((s) => s.placeId === p.id)
        ? gr
        : {
            ...gr,
            suggestions: [
              ...gr.suggestions,
              {
                placeId: p.id,
                by: me,
                votes: { [me]: "yes" },
                place: p,
              },
            ],
          },
    );
    toast.success(`Suggested ${p.name} to the group`);
    setSuggesting(false);
  };
  const tally = (votes: Record<string, "yes" | "no">) => ({
    yes: Object.values(votes).filter((v) => v === "yes").length,
    no: Object.values(votes).filter((v) => v === "no").length,
  });
  const approved = g.suggestions.flatMap((s) => {
    const counts = tally(s.votes);
    const place = getPlace(s.placeId) ?? s.place;
    return place &&
      counts.yes > counts.no &&
      !trip.places.some((x) => x.placeId === s.placeId) &&
      !placement(trip, s.placeId)
      ? [{ place, source: "group" as const }]
      : [];
  });
  const finalize = () => {
    if (!isOrganizer || !approved.length) return;
    savePlaces(approved.map((a) => a.place));
    const result = addStops(trip, approved, getPlace, { today });
    updateTrip(id, (t) => ({
      ...addStops(t, approved, getPlace, { today }),
      group: t.group && { ...t.group, finalized: true },
    }));
    const pending = approved.filter((a) => !placement(result, a.place.id)).length;
    if (!trip.days.length)
      toast.success("Added to your places. Review them to build the itinerary.");
    else if (pending) toast.info(`${pending} couldn’t fit. See Not in the plan on your itinerary.`);
    else toast.success("Added the group’s picks. Existing times stayed the same.");
  };
  const share = async () => {
    setBusy(true);
    try {
      const doc = await actions.share(trip);
      toast.success("Your trip is live! Send the invite link to your crew.");
      if (doc.trip.id !== id)
        void navigate({ to: "/trip/$id/group", params: { id: doc.trip.id }, replace: true });
    } catch {
      toast.error("Couldn't start sharing. Check your connection.");
    } finally {
      setBusy(false);
    }
  };
  const copy = async (shareLink = false) => {
    try {
      if (shareLink && navigator.share)
        await navigator.share({
          title: `Join ${trip.name} on Ans2Sans`,
          text: `Help plan our trip to ${city?.name}!`,
          url: link,
        });
      else {
        await navigator.clipboard.writeText(link);
        toast.success("Invite link copied");
      }
    } catch {
      if (!shareLink) toast.error("Select and copy the invite link above.");
    }
  };
  const inTrip = new Set([
    ...trip.places.map((p) => p.placeId),
    ...trip.days.flatMap((d) => d.activities.map((a) => a.placeId)),
    ...g.suggestions.map((s) => s.placeId),
  ]);

  const listed = city ? venues.hits.map((v) => asPlace(v, city.id)) : [];
  const local = places.filter((p) => matchesPlace(p, q));
  const options = [...new Map([...listed, ...local].map((p) => [p.id, p])).values()]
    .filter((p) => !inTrip.has(p.id))
    .slice(0, 30);

  return (
    <Page>
      <PageHeader
        back={false}
        title="Group trip"
        subtitle={`${trip.name} · ${trip.travelers} traveler${trip.travelers === 1 ? "" : "s"}`}
      />

      <Card className="relative overflow-hidden bg-gradient-to-br from-primary-soft to-sea-soft">
        {g.shared ? (
          <div className="relative">
            <p className="flex items-center gap-2 text-sm font-extrabold text-sea-strong">
              <Wifi className="h-4 w-4" />
              {online ? "Shared itinerary · updates automatically" : "Offline · reconnect to sync"}
            </p>
            <p className="mt-2 font-display text-2xl font-semibold">Invite friends</p>
            <p className="mt-1 text-sm">
              Anyone with this link can sign in and join. Send it only to your travel group.
            </p>
            <p className="mt-2 text-sm font-bold">
              Invite code: <span className="tracking-wide">{g.inviteCode}</span>
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => void copy()} className={pillButton({ size: "sm" })}>
                <Copy className="h-4 w-4" /> Copy invite link
              </button>
              {typeof navigator !== "undefined" && "share" in navigator && (
                <button
                  onClick={() => void copy(true)}
                  className={pillButton({ variant: "outline", size: "sm" })}
                >
                  <Share2 className="size-4" />
                  Share link
                </button>
              )}
              <button
                disabled={!online}
                onClick={() =>
                  void actions
                    .refresh(g.inviteCode)
                    .then(() => toast("Up to date"))
                    .catch(() => toast.error("Couldn’t sync. Try again."))
                }
                className={pillButton({ variant: "ghost", size: "sm" })}
              >
                <RefreshCw className="h-4 w-4" />
                Sync now
              </button>
            </div>
          </div>
        ) : (
          <div className="relative">
            <p className="font-display text-xl font-semibold">Invite your travel crew</p>
            <p className="mt-1 text-sm">
              Create a link and send it to your friends. They sign in or create an account, then tap
              Join the trip. Each person gets the shared plan in My Trips.
            </p>
            {canShare ? (
              <button
                disabled={busy}
                onClick={() => void share()}
                className={pillButton({ className: "mt-3" })}
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Share2 className="h-4 w-4" />
                )}
                Create invite link
              </button>
            ) : (
              <p className="mt-3 rounded-2xl bg-card/80 p-3 text-sm font-bold">
                Log in with an account (and be online) to share this trip.
              </p>
            )}
          </div>
        )}
      </Card>

      <section className="mt-6">
        <h2 className="mb-3 text-xl font-semibold">
          {g.members.length} joined · {trip.travelers} planned{" "}
          {trip.travelers === 1 ? "traveler" : "travelers"}
        </h2>
        <ul className="flex flex-wrap gap-3">
          {g.members.map((m) => (
            <li
              key={m.id}
              className="flex items-center gap-2 rounded-full bg-card py-1.5 pl-1.5 pr-4 shadow-soft"
            >
              <span className="rounded-full p-0.5" style={{ background: palette[m.color] }}>
                <Avatar name={m.name} src={null} size="sm" />
              </span>
              <span className="text-sm font-bold">{m.id === me ? "You" : m.name}</span>
              {m.role === "organizer" && (
                <span className="flex items-center gap-1 text-xs font-bold text-muted-foreground">
                  <Crown className="size-3.5" /> Organizer
                </span>
              )}
            </li>
          ))}
        </ul>
        {g.members.length > 1 && (
          <Link
            to="/trip/$id/budget"
            params={{ id }}
            hash="balances"
            className={pillButton({ size: "sm", variant: "outline", className: "mt-3" })}
          >
            Split expenses and see balances
          </Link>
        )}
      </section>

      <section className="mt-6">
        <div className="mb-3 flex flex-wrap gap-2 items-center justify-between">
          <h2 className="text-xl font-semibold">Suggestions & votes</h2>
          <button onClick={() => setSuggesting(true)} className={pillButton({ size: "sm" })}>
            <Plus className="h-4 w-4" />
            Suggest a place
          </button>
        </div>
        {!g.suggestions.length && (
          <p className="rounded-3xl bg-card p-6 text-center text-sm text-muted-foreground">
            No suggestions yet. Choose a place to start voting.
          </p>
        )}
        <ul className="space-y-3">
          {g.suggestions.map((s) => {
            const p = getPlace(s.placeId) ?? s.place;
            const t = tally(s.votes);
            const mine = s.votes[me];
            const pct = t.yes + t.no ? (t.yes / (t.yes + t.no)) * 100 : 0;
            const slot = placement(trip, s.placeId);
            const added = !!slot || trip.places.some((x) => x.placeId === s.placeId);
            return (
              <li key={s.placeId} className="rounded-3xl bg-card p-3 shadow-soft">
                <div className="flex items-center gap-3">
                  <img src={p?.image} alt="" className="h-16 w-16 rounded-2xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{p?.name ?? "A place"}</p>
                    <p className="text-xs text-muted-foreground">Suggested by {memberName(s.by)}</p>
                    <p className="text-xs font-bold text-primary-strong">
                      {slot ??
                        (added
                          ? trip.days.length
                            ? "Not in the plan"
                            : "In the place list"
                          : t.yes > t.no
                            ? "Ready to add"
                            : t.yes === t.no
                              ? "Tied · waiting for votes"
                              : "More no votes")}
                    </p>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      aria-pressed={mine === "yes"}
                      disabled={added}
                      aria-label={`Vote yes for ${p?.name}`}
                      onClick={() => vote(s.placeId, "yes")}
                      className={cn(
                        "tap flex h-10 min-w-10 items-center justify-center gap-1 rounded-full px-2 text-sm font-bold",
                        mine === "yes" ? "bg-primary text-primary-foreground" : "bg-secondary",
                      )}
                    >
                      <ThumbsUp className="h-4 w-4" />
                      {t.yes}
                    </button>
                    <button
                      aria-pressed={mine === "no"}
                      disabled={added}
                      aria-label={`Vote no for ${p?.name}`}
                      onClick={() => vote(s.placeId, "no")}
                      className={cn(
                        "tap flex h-10 min-w-10 items-center justify-center gap-1 rounded-full px-2 text-sm font-bold",
                        mine === "no" ? "bg-sea text-primary-foreground" : "bg-secondary",
                      )}
                    >
                      <ThumbsDown className="h-4 w-4" />
                      {t.no}
                    </button>
                  </div>
                </div>
                {Object.keys(s.votes).length > 0 && (
                  <p className="mt-2 text-[11px] font-bold text-muted-foreground">
                    {Object.entries(s.votes)
                      .map(([mid, v]) => `${memberName(mid)}: ${v}`)
                      .join(" · ")}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        {isOrganizer ? (
          <button
            onClick={finalize}
            disabled={!approved.length}
            className={pillButton({ size: "lg", className: "mt-6 w-full" })}
          >
            <Check className="h-4 w-4" />
            Add approved places ({approved.length})
          </button>
        ) : (
          <p className="mt-6 text-center text-sm text-muted-foreground">
            The organizer adds approved places to the plan.
          </p>
        )}
        {!trip.days.length && (
          <Link
            to="/trip/$id/review"
            params={{ id }}
            className={pillButton({ variant: "outline", className: "mt-3 w-full" })}
          >
            Review places and build itinerary
          </Link>
        )}
      </section>

      <details className="mt-5 space-y-3 rounded-2xl border bg-card p-4">
        <summary className="cursor-pointer font-bold">How to plan together</summary>
        <ol className="space-y-3 text-sm">
          {[
            [
              "Suggest a place",
              "Anyone can suggest a stop below. Your suggestion starts with your yes vote.",
            ],
            [
              "Vote together",
              "Votes are visible to everyone. You can change yours until a place is added. More yes than no votes qualifies it. Ties stay open.",
            ],
            [
              isOrganizer ? "Add approved places" : "The organizer adds the picks",
              trip.days.length
                ? "New stops go into open slots. If one won’t fit, check Not in the plan on the itinerary."
                : "Approved places go into the list for your first itinerary.",
            ],
          ].map(([title, body], i) => (
            <li key={title} className="flex items-start gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft font-bold text-primary-strong">
                {i + 1}
              </span>
              <div>
                <p className="font-bold">{title}</p>
                <p className="text-muted-foreground">{body}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="border-t pt-3 text-sm">
          Direct itinerary edits skip voting and apply to everyone.
        </p>
      </details>
      <div className="mt-6 flex flex-wrap gap-2">
        {trip.days.length > 0 && (
          <Link
            to="/trip/$id/itinerary"
            params={{ id }}
            className={pillButton({ variant: "soft", size: "sm" })}
          >
            Shared itinerary
          </Link>
        )}
        <Link
          to="/trip/$id/capsule"
          params={{ id }}
          className={pillButton({ variant: "soft", size: "sm" })}
        >
          Shared time capsule
        </Link>
        {g.shared && (
          <Tag tone="mint">
            Synced{" "}
            {trip.updatedAt
              ? new Date(trip.updatedAt).toLocaleTimeString([], {
                  hour: "numeric",
                  hour12: true,
                  minute: "2-digit",
                })
              : ""}
          </Tag>
        )}
      </div>

      <Modal open={suggesting} onClose={() => setSuggesting(false)} title="Suggest a place">
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Search ${city?.name ?? ""}…`}
            aria-label="Search places"
            className={`${inputCls} pl-12`}
          />
        </div>
        {city && (
          <AddByAddress
            key={q}
            query={q}
            city={city}
            action="Suggest to group"
            onChoose={(v) => suggest(asPlace(v, city.id))}
          />
        )}
        <VenueStatus search={venues} />
        <ul className="space-y-2">
          {options.map((p) => (
            <li key={p.id}>
              <button
                onClick={() => suggest(p)}
                className="tap flex w-full items-center gap-3 rounded-2xl bg-secondary p-2 text-left"
              >
                <img src={p.image} alt="" className="h-12 w-12 rounded-xl object-cover" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{p.name}</span>
                  <span className="text-xs text-muted-foreground">{p.address ?? p.category}</span>
                </span>
                <Plus className="h-5 w-5 text-primary" />
              </button>
            </li>
          ))}
          {!venues.loading && !venues.failed && !options.length && (
            <p className="p-4 text-center text-sm text-muted-foreground">No more places match.</p>
          )}
        </ul>
      </Modal>
    </Page>
  );
}
