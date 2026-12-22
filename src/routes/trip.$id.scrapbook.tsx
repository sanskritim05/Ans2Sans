import { MovablePhoto, PhotoPlacement } from "@/components/app/MovablePhoto";
import { MemoryPhoto, PaperArt, TemplatePhotos } from "@/components/app/BookArt";
import { BookTools, Decorations } from "@/components/app/BookDecor";
import { template, defaultTemplates } from "@/lib/book-design";
import type { BookDesign, BookPiece, PhotoPosition } from "@/lib/types";
import { hasPhoto, testPhotos } from "@/lib/checkins";
import { useEffect, useState, useRef } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  BookLock,
  ChevronLeft,
  ChevronRight,
  Download,
  Palette,
  Images,
  Sticker,
  Type,
  PenLine,
  Undo2,
  Redo2,
  Share2,
  Trash2,
  Plane,
  Shell,
  MapPin,
  Sun,
  Flower2,
  Mail,
  Waves,
  Camera,
  CalendarDays,
} from "lucide-react";
import { toast } from "sonner";
import { MapView } from "@/components/app/MapView";
import { Chip, EstimateNote, Page, PageHeader, inputCls, pillButton } from "@/components/app/ui";
import { getCity, getPlace } from "@/data/registry";
import { formatRange, formatShort } from "@/lib/dates";
import { isScrapbookReleased, scrapbookReleaseDate } from "@/lib/trip-status";
import { useApp } from "@/lib/store";
import type { PageLayout, Photo, Scrapbook, ScrapbookTheme, Trip } from "@/lib/types";
import { cn } from "@/lib/utils";
import { seo } from "@/lib/seo";
import { palette } from "@/lib/theme";

export const Route = createFileRoute("/trip/$id/scrapbook")({
  head: () => seo("Digital scrapbook", "Your trip, beautifully assembled into a travel journal."),
  component: ScrapbookPage,
});

const THEMES: Record<ScrapbookTheme, { bg: string; label: string; accent: string }> = {
  blush: { bg: "bg-primary-soft", label: "Blush pink", accent: "text-primary-strong" },
  sea: { bg: "bg-sea-soft", label: "Soft sage", accent: "text-sea" },
  sand: { bg: "bg-secondary", label: "Warm linen", accent: "text-foreground" },
};
const STICKERS = [Plane, Shell, MapPin, Sun, Flower2, Mail, Waves, Camera];
const LAYOUTS: { k: PageLayout; label: string }[] = [
  { k: "template", label: "Template layout" },
  { k: "grid", label: "Photo grid" },
  { k: "collage", label: "Collage" },
  { k: "hero", label: "Featured photo" },
  { k: "strip", label: "Film strip" },
];

export function assembleScrapbook(trip: Trip): Scrapbook {
  return {
    theme: "blush",
    coverPhotoId: trip.photos[0]?.id ?? null,
    order: [...trip.photos].sort((a, b) => a.day - b.day).map((p) => p.id),
    removed: [],
    captions: {},
    notes: {},
    layouts: {},
    title: trip.name,
  };
}

type PageDef = {
  key: string;
  kind: "cover" | "day" | "map" | "closing";
  day?: number;
  photos?: Photo[];
};

const tools = { Design: Palette, Photos: Images, Stickers: Sticker, Letters: Type, Notes: PenLine };
type Tool = keyof typeof tools;
type Snapshot = { book: Scrapbook; index: number; tool: Tool };

function EditorShortcuts({
  restore,
  remove,
  selected,
}: {
  restore: (undo: boolean) => void;
  remove: () => void;
  selected: string;
}) {
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.altKey ||
        (e.target instanceof Element && e.target.closest("input,textarea,select,[contenteditable]"))
      )
        return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        restore(!e.shiftKey);
      } else if (
        selected &&
        !e.metaKey &&
        !e.ctrlKey &&
        (e.key === "Delete" || e.key === "Backspace")
      ) {
        e.preventDefault();
        if (!e.repeat) remove();
      }
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [restore, remove, selected]);
  return null;
}

function ScrapbookPage() {
  const { id } = Route.useParams();
  const { getTrip, updateTrip, today } = useApp();
  const saved = getTrip(id);
  const tests = saved ? testPhotos(saved, today) : [];
  const testing = tests.length > 0;
  const trip =
    testing && saved ? { ...saved, photos: tests, scrapbook: saved.testScrapbook ?? null } : saved;
  const updateBook = (edit: (t: Trip) => Trip) =>
    updateTrip(id, (t) => {
      if (!testing) return edit(t);
      const preview = edit({
        ...t,
        photos: testPhotos(t, today),
        scrapbook: t.testScrapbook ?? null,
      });
      return { ...t, testScrapbook: preview.scrapbook };
    });
  const [pageIdx, setPageIdx] = useState(0);
  const [selected, select] = useState("");
  const [editing, setEditing] = useState(false);
  const [tool, setTool] = useState<Tool>("Design");
  const [past, setPast] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  // An uploaded sticker may finish after other edits. Undo should only remove the upload.
  const latestBook = useRef<Scrapbook | null>(null);
  useEffect(() => {
    latestBook.current = trip?.scrapbook ?? null;
  }, [trip?.scrapbook]);
  const lastEdit = useRef({ key: "", time: 0 });
  useEffect(() => {
    setPast([]);
    setFuture([]);
    select("");
    setPageIdx(0);
    setEditing(false);
    setTool("Design");
    lastEdit.current = { key: "", time: 0 };
  }, [id, testing]);
  const released = testing || (!!trip && isScrapbookReleased(trip, today));

  useEffect(() => {
    if (trip && released && !trip.scrapbook)
      updateBook((t) => ({ ...t, scrapbook: assembleScrapbook(t) }));
  }, [released, trip?.scrapbook]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!trip)
    return (
      <Page>
        <PageHeader title="Trip not found" />
      </Page>
    );
  const city = getCity(trip.cityId);
  if (!released) {
    return (
      <Page>
        <PageHeader title="Digital Scrapbook" subtitle={trip.name} />
        <div className="paper rounded-[2rem] p-8 text-center shadow-lift">
          <BookLock className="mx-auto h-14 w-14 text-sea" />
          <p className="mt-4 font-display text-2xl font-semibold">
            Your scrapbook is being stitched together
          </p>
          <p className="mt-1 text-muted-foreground">
            It'll be ready on <b>{formatShort(scrapbookReleaseDate(trip))}</b>, exactly one day
            after your trip ends.
          </p>
        </div>
      </Page>
    );
  }
  const sb = trip.scrapbook ?? assembleScrapbook(trip);
  const theme = THEMES[sb.theme];
  const set = (patch: Partial<Scrapbook>, group = "") => {
    remember(group);
    updateBook((t) => ({
      ...t,
      scrapbook: { ...(t.scrapbook ?? assembleScrapbook(t)), ...patch },
    }));
  };
  const byId = Object.fromEntries(trip.photos.map((p) => [p.id, p]));
  const ordered = [
    ...sb.order.map((pid) => byId[pid]).filter((p): p is Photo => !!p),
    ...trip.photos.filter((p) => !sb.order.includes(p.id)),
  ].filter((p) => !sb.removed.includes(p.id));
  const cover = ordered.find((p) => p.id === sb.coverPhotoId) ?? ordered[0];
  const pages: PageDef[] = [{ key: "cover", kind: "cover" }];
  trip.days.forEach((_, di) => {
    const ps = ordered.filter((p) => p.day === di);
    for (let i = 0; i < ps.length; i += 4)
      pages.push({ key: `day${di}-${i}`, kind: "day", day: di, photos: ps.slice(i, i + 4) });
  });
  pages.push({ key: "map", kind: "map" }, { key: "closing", kind: "closing" });
  const index = Math.min(pageIdx, pages.length - 1);
  const page = pages[index]!;
  const go = (i: number) => {
    select("");
    setPageIdx(i);
  };
  const snapshot = { book: sb, index, tool };
  function remember(group = "") {
    const key = group && page.key + ":" + group;
    const time = Date.now();
    if (!key || key !== lastEdit.current.key || time - lastEdit.current.time > 700) {
      const before = { ...snapshot, book: latestBook.current ?? sb };
      setPast((items) => [...items.slice(-29), before]);
    }
    lastEdit.current = { key, time };
    setFuture([]);
  }
  function restore(undo: boolean) {
    const target = (undo ? past : future).at(-1);
    if (!target) return;
    lastEdit.current = { key: "", time: 0 };
    setPast(undo ? past.slice(0, -1) : [...past, snapshot]);
    setFuture(undo ? [...future, snapshot] : future.slice(0, -1));
    updateBook((t) => ({ ...t, scrapbook: target.book }));
    go(target.index);
    setTool(target.tool);
  }
  const pageName = (pg: PageDef) => {
    if (pg.kind === "cover") return "Cover";
    if (pg.kind === "map") return "Trip map";
    if (pg.kind === "closing") return "Highlights";
    const day = pg.day ?? 0;
    const sameDay = pages.filter((other) => other.day === day);
    return (
      "Day " +
      (day + 1) +
      " · " +
      formatShort(trip.days[day]?.date ?? trip.startDate) +
      (sameDay.length > 1 ? " (" + (sameDay.indexOf(pg) + 1) + "/" + sameDay.length + ")" : "")
    );
  };
  const designOf = (pg: PageDef) =>
    sb.designs?.[pg.key] ??
    (pg.kind === "map"
      ? { frame: "plain" as const, pieces: [] }
      : template(
          defaultTemplates[pages.indexOf(pg) % defaultTemplates.length]!,
          pg.kind === "cover",
        ));
  const editPage = (fn: (d: BookDesign) => BookDesign, applyTemplate = false, group = "") => {
    remember(group);
    updateBook((t) => {
      const book = t.scrapbook ?? assembleScrapbook(t);
      const designs = book.designs ?? {};
      return {
        ...t,
        scrapbook: {
          ...book,
          ...(applyTemplate && page.kind === "day"
            ? { layouts: { ...book.layouts, [page.key]: "template" as const } }
            : {}),
          designs: { ...designs, [page.key]: fn(designs[page.key] ?? designOf(page)) },
        },
      };
    });
  };
  const change = (design: BookDesign, applyTemplate = false, group = "") =>
    editPage(() => design, applyTemplate, group);
  const append = (piece: BookPiece) => editPage((d) => ({ ...d, pieces: [...d.pieces, piece] }));
  const visited = trip.days
    .flatMap((d) => d.activities)
    .filter((a) => a.status === "done" && a.placeId && hasPhoto(trip, a))
    .map((a, i) => ({ place: getPlace(a.placeId)!, n: i + 1, status: "done" as const }))
    .filter((s) => s.place);

  const layoutOf = (pg: PageDef) => sb.layouts?.[pg.key] ?? "template";
  const dayPhotos = ordered.filter((p) => p.day === page.day);
  const movePhoto = (pid: string, dir: -1 | 1) => {
    const arr = [...new Set([...sb.order, ...ordered.map((p) => p.id)])];
    const i = arr.indexOf(pid);
    const neighbor = dayPhotos[dayPhotos.findIndex((p) => p.id === pid) + dir];
    if (!neighbor) return;
    const j = arr.indexOf(neighbor.id);
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
    set({ order: arr });
  };
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share)
        await navigator.share({ title: sb.title, text: `My ${city?.name} scrapbook`, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied!");
      }
    } catch {
      /* user cancelled */
    }
  };

  function placePhoto(photoId: string, position: PhotoPosition | null) {
    const positions = { ...sb.photoPositions?.[page.key] };
    delete positions[photoId];
    if (position) positions[photoId] = position;
    set({ photoPositions: { ...sb.photoPositions, [page.key]: positions } });
  }
  const artPositions = Object.fromEntries(
    Object.entries(sb.photoPositions?.[page.key] ?? {}).filter(([id]) => id.startsWith("@")),
  );
  const hidden = sb.hiddenItems?.[page.key] ?? [];
  function removeSelected() {
    if (!selected) return;
    if (selected.startsWith("item:")) {
      const id = selected.slice(5);
      set({ hiddenItems: { ...sb.hiddenItems, [page.key]: [...hidden, id] } });
    } else {
      editPage((design) => ({
        ...design,
        pieces: design.pieces.filter((piece) => piece.id !== selected),
      }));
    }
    select("");
  }
  function showItems(ids: string[], key = page.key) {
    return {
      hiddenItems: {
        ...sb.hiddenItems,
        [key]: (sb.hiddenItems?.[key] ?? []).filter((id) => !ids.includes(id)),
      },
    };
  }
  const renderPage = (pg: PageDef, interactive = false) => {
    const design = designOf(pg);
    return (
      <div
        key={pg.key}
        data-frame={design.frame}
        onPointerDown={(e) => {
          if (interactive && editing && !(e.target as Element).closest("button,[data-movable]"))
            select("");
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") select("");
        }}
        className={cn(
          "print-page paper relative isolate aspect-[3/4] w-full overflow-hidden rounded-[1.5rem] p-6 shadow-lift mx-auto max-w-[38rem]",
          theme.bg,
        )}
      >
        <PhotoPlacement
          hidden={sb.hiddenItems?.[pg.key] ?? []}
          remove={removeSelected}
          selected={selected}
          select={select}
          positions={sb.photoPositions?.[pg.key] ?? {}}
          move={interactive && editing ? placePhoto : undefined}
        >
          <PaperArt frame={design.frame} />
          <Decorations
            remove={removeSelected}
            key={pg.key}
            editing={interactive && editing}
            design={design}
            selected={selected}
            select={(pieceId) => {
              select(pieceId);
              setTool(
                design.pieces.find((piece) => piece.id === pieceId)?.letter
                  ? "Letters"
                  : "Stickers",
              );
            }}
            change={change}
          />
          <MovablePhoto
            as="span"
            photoId="@tape"
            className="washi absolute -top-1 left-8 h-5 w-24 -rotate-3 rounded-sm"
          />
          {pg.kind === "cover" && (
            <div className="journal-cover flex h-full flex-col items-center justify-center text-center">
              {cover && (
                <MemoryPhoto
                  frame={design.frame}
                  index={0}
                  photo={cover}
                  caption={sb.captions[cover.id] ?? cover.caption}
                />
              )}
              <MovablePhoto as="div" photoId="@title" className="journal-cover-copy">
                <p className={cn("font-script text-[4.6cqw]", theme.accent)}>a travel journal</p>
                <h2 className="text-[6.6cqw] font-semibold leading-tight">{sb.title}</h2>
                <p className="mt-1 text-[2.8cqw] font-bold">
                  {city?.name}, {city?.country} · {formatRange(trip.startDate, trip.endDate)}
                </p>
              </MovablePhoto>
              {sb.notes["cover"] && (
                <MovablePhoto
                  as="p"
                  photoId="@note"
                  className="journal-label journal-note mt-2 font-script text-[4cqw]"
                >
                  {sb.notes["cover"]}
                </MovablePhoto>
              )}
              <MovablePhoto
                as="span"
                photoId="@postcard"
                className="absolute bottom-[5%] right-[6%] rotate-6 rounded-md border-2 border-dashed border-sea bg-[#fff8ea] px-2 py-1 font-display text-[2.2cqw] font-bold text-sea"
              >
                POSTCARD · {city?.country.toUpperCase()}
              </MovablePhoto>
            </div>
          )}
          {pg.kind === "day" && (
            <div className="book-content flex h-full flex-col">
              <MovablePhoto
                as="h3"
                photoId="@heading"
                className="journal-label text-2xl font-semibold"
              >
                Day {(pg.day ?? 0) + 1}{" "}
                <span className={cn("font-script text-xl", theme.accent)}>
                  {formatShort(trip.days[pg.day ?? 0]?.date ?? trip.startDate)}
                </span>
              </MovablePhoto>
              <DayPhotos
                frame={design.frame}
                photos={pg.photos ?? []}
                layout={layoutOf(pg)}
                caption={(p) => sb.captions[p.id] ?? p.caption}
                by={trip.group ? (p) => p.by : undefined}
              />
              {sb.notes[pg.key] && (
                <MovablePhoto
                  as="p"
                  photoId="@note"
                  className="journal-label journal-note mt-2 font-script"
                >
                  {sb.notes[pg.key]}
                </MovablePhoto>
              )}
            </div>
          )}
          {pg.kind === "map" && (
            <div className="book-content flex h-full flex-col">
              <MovablePhoto
                as="h3"
                photoId="@heading"
                className="journal-label text-2xl font-semibold"
              >
                Where we wandered
              </MovablePhoto>
              <MovablePhoto as="div" photoId="@map" className="mt-3 min-h-48 flex-1">
                <MapView
                  className="h-full pointer-events-none"
                  stops={visited}
                  interactive={false}
                />
              </MovablePhoto>
              {sb.notes["map"] && (
                <MovablePhoto
                  as="p"
                  photoId="@note"
                  className="journal-label journal-note mt-2 font-script"
                >
                  {sb.notes["map"]}
                </MovablePhoto>
              )}
            </div>
          )}
          {pg.kind === "closing" && (
            <div className="book-content flex h-full flex-col items-center justify-center text-center">
              <MovablePhoto as="div" photoId="@title" className="journal-cover-copy">
                <p className={cn("font-script text-3xl", theme.accent)}>until next time…</p>
                <h3 className="mt-2 text-3xl font-semibold">Trip highlights</h3>
                <ul className="mt-4 space-y-1 text-sm font-bold">
                  <li className="flex items-center justify-center gap-1.5">
                    <Camera className="h-4 w-4 text-primary" />
                    {ordered.length} memories captured
                  </li>
                  <li className="flex items-center justify-center gap-1.5">
                    <MapPin className="h-4 w-4 text-primary" />
                    {visited.length} places visited
                  </li>
                  <li className="flex items-center justify-center gap-1.5">
                    <CalendarDays className="h-4 w-4 text-primary" />
                    {trip.days.length} days in {city?.name}
                  </li>
                </ul>
              </MovablePhoto>
              <MovablePhoto as="p" photoId="@note" className="mt-6 max-w-sm font-script text-2xl">
                {sb.notes["closing"] ?? "What an adventure."}
              </MovablePhoto>
              <div className="mt-6 flex flex-wrap justify-center gap-3 text-primary">
                {STICKERS.slice(0, 4).map((Icon, i) => (
                  <MovablePhoto as="span" photoId={"@icon" + i} key={i}>
                    <Icon
                      className="h-7 w-7"
                      style={{ transform: `rotate(${[-8, 6, -4, 10][i]}deg)` }}
                    />
                  </MovablePhoto>
                ))}
              </div>
            </div>
          )}
        </PhotoPlacement>
      </div>
    );
  };

  return (
    <Page wide className={editing ? "max-lg:px-3 max-lg:pt-2" : ""}>
      {editing ? (
        <div className="no-print mb-3 flex items-center gap-2 text-xs font-bold">
          <EditorShortcuts selected={selected} restore={restore} remove={removeSelected} />
          <span className="mr-auto text-muted-foreground">
            {testing ? "Preview · " : ""}Auto-saves
          </span>
          <button
            title="Undo (⌘/Ctrl + Z)"
            disabled={!past.length}
            onClick={() => restore(true)}
            className="flex items-center gap-1 py-2 disabled:opacity-40"
          >
            <Undo2 size={16} /> Undo
          </button>
          <button
            title="Redo (⌘/Ctrl + Shift + Z)"
            disabled={!future.length}
            onClick={() => restore(false)}
            className="flex items-center gap-1 py-2 disabled:opacity-40"
          >
            <Redo2 size={16} /> Redo
          </button>
          <button
            className={pillButton({ size: "sm" })}
            onClick={() => {
              select("");
              setEditing(false);
            }}
          >
            Done
          </button>
        </div>
      ) : (
        <>
          <div className="no-print">
            <PageHeader
              title={testing ? "Scrapbook preview" : "Digital Scrapbook"}
              subtitle={`${city?.name} · ${ordered.length} photos`}
              action={
                <button
                  onClick={() => setEditing(true)}
                  className={pillButton({ variant: "dark", size: "sm" })}
                >
                  <Palette className="h-4 w-4" />
                  Customize
                </button>
              }
            />
          </div>
          {testing && (
            <p className="mb-4 rounded-2xl bg-secondary p-3 text-sm">
              Private test photos and edits stay separate from your real scrapbook. Each photo
              leaves this preview on its planned day.
            </p>
          )}
        </>
      )}
      <div className={cn("no-print", editing && "lg:grid lg:grid-cols-2 lg:items-start lg:gap-6")}>
        <div className={cn("min-w-0", editing && "lg:sticky lg:top-4")}>
          <nav
            aria-label="Scrapbook pages"
            className="mx-auto mb-3 flex items-center justify-between max-w-[38rem] gap-2"
          >
            <button
              aria-label="Previous page"
              disabled={!index}
              onClick={() => go(index - 1)}
              className={pillButton({ variant: "outline", size: "icon" })}
            >
              <ChevronLeft size={18} />
            </button>
            <select
              aria-label="Scrapbook page"
              className="min-w-0 rounded-xl bg-card p-2 text-center text-sm font-bold"
              value={index}
              onChange={(e) => go(+e.target.value)}
            >
              {pages.map((pg, i) => (
                <option key={pg.key} value={i}>
                  {i + 1} of {pages.length} · {pageName(pg)}
                </option>
              ))}
            </select>
            <button
              aria-label="Next page"
              disabled={index === pages.length - 1}
              onClick={() => go(index + 1)}
              className={pillButton({ variant: "outline", size: "icon" })}
            >
              <ChevronRight size={18} />
            </button>
          </nav>
          <div className={editing ? "book-workspace" : ""}>{renderPage(page, true)}</div>
        </div>
        {editing && (
          <section className="mt-4 rounded-3xl bg-card p-3 lg:p-4 shadow-soft lg:mt-0">
            <div
              role="group"
              aria-label="Editing tools"
              className="grid grid-cols-5 rounded-2xl bg-secondary p-1 mb-4"
            >
              {(Object.keys(tools) as Tool[]).map((name) => {
                const Icon = tools[name];
                return (
                  <button
                    key={name}
                    aria-pressed={tool === name}
                    onClick={() => {
                      select("");
                      setTool(name);
                    }}
                    className="flex flex-col items-center gap-1 py-2 text-[11px] sm:text-xs font-bold rounded-xl aria-pressed:bg-card aria-pressed:text-primary-strong aria-pressed:shadow-sm"
                  >
                    <Icon size={18} />
                    {name}
                  </button>
                );
              })}
            </div>
            <div className="space-y-4">
              {hidden.length > 0 && (
                <details className="text-sm">
                  <summary className="cursor-pointer font-bold">
                    Removed from this page ({hidden.length})
                  </summary>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {hidden.map((id) => (
                      <button
                        key={id}
                        className={pillButton({ variant: "outline", size: "sm" })}
                        onClick={() => set(showItems([id]))}
                      >
                        {byId[id] && (
                          <img alt="" src={byId[id].src} className="size-6 rounded object-cover" />
                        )}
                        Restore{" "}
                        {id.startsWith("@")
                          ? id.slice(1)
                          : sb.captions[id] || byId[id]?.caption || "photo"}
                      </button>
                    ))}
                  </div>
                </details>
              )}
              {(tool === "Design" || tool === "Photos" || selected.startsWith("item:")) && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <p>Select an item to resize, rotate or delete it. Drag to move it.</p>
                  {selected.startsWith("item:@") && artPositions[selected.slice(5)] && (
                    <button
                      className="text-xs font-bold underline"
                      onClick={() => placePhoto(selected.slice(5), null)}
                    >
                      Reset selected item
                    </button>
                  )}
                  {Object.keys(sb.photoPositions?.[page.key] ?? {}).some(
                    (key) => !key.startsWith("@"),
                  ) && (
                    <button
                      className="text-xs font-bold underline"
                      onClick={() =>
                        set({ photoPositions: { ...sb.photoPositions, [page.key]: artPositions } })
                      }
                    >
                      Reset photo positions
                    </button>
                  )}
                </div>
              )}
              {tool === "Notes" ? (
                <>
                  {page.kind === "cover" && (
                    <label className="block">
                      <span className="mb-1 block text-sm font-bold">Scrapbook title</span>
                      <input
                        className={inputCls}
                        value={sb.title}
                        onChange={(e) =>
                          set({ title: e.target.value, ...showItems(["@title"]) }, "title")
                        }
                      />
                    </label>
                  )}{" "}
                  <label className="block">
                    <span className="mb-1 block text-sm font-bold">Note on this page</span>
                    <input
                      className={inputCls}
                      placeholder="Write something sweet…"
                      value={sb.notes[page.key] ?? ""}
                      onChange={(e) =>
                        set(
                          {
                            notes: { ...sb.notes, [page.key]: e.target.value },
                            ...showItems(["@note"]),
                          },
                          "note",
                        )
                      }
                    />
                  </label>
                </>
              ) : tool === "Photos" ? (
                <div className="space-y-3">
                  {page.kind === "cover" ? (
                    <>
                      <p className="text-sm font-bold">
                        {ordered.length
                          ? "Pick a cover photo"
                          : "Add photos to visited stops to start your scrapbook."}
                      </p>
                      <div className="grid grid-cols-4 gap-2 max-h-60 overflow-auto p-1">
                        {ordered.map((p, i) => (
                          <button
                            key={p.id}
                            aria-label={"Use photo " + (i + 1) + " as cover"}
                            aria-pressed={cover?.id === p.id && !hidden.includes(p.id)}
                            onClick={() =>
                              set({
                                coverPhotoId: p.id,
                                ...showItems([p.id], "cover"),
                              })
                            }
                            className="rounded-xl aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-offset-2"
                          >
                            <img
                              src={p.src}
                              alt=""
                              className="w-full aspect-square object-cover rounded-xl"
                            />
                          </button>
                        ))}
                      </div>
                      {cover && (
                        <label className="block text-sm font-bold">
                          Photo caption
                          <input
                            className={inputCls}
                            value={sb.captions[cover.id] ?? cover.caption}
                            onChange={(e) =>
                              set(
                                { captions: { ...sb.captions, [cover.id]: e.target.value } },
                                "caption" + cover.id,
                              )
                            }
                          />
                        </label>
                      )}
                    </>
                  ) : page.kind === "day" ? (
                    <>
                      <p className="text-sm text-muted-foreground">
                        Use the arrows to reorder photos within this day.
                      </p>
                      <ul className="space-y-2">
                        {page.photos?.map((p) => (
                          <li
                            key={p.id}
                            className="flex gap-2 items-center rounded-2xl bg-secondary p-2"
                          >
                            <img src={p.src} alt="" className="size-16 rounded-xl object-cover" />
                            <div className="min-w-0 flex-1">
                              <input
                                aria-label="Caption"
                                placeholder="Add a caption…"
                                className="w-full rounded-xl bg-card px-3 py-2 text-sm"
                                value={sb.captions[p.id] ?? p.caption}
                                onChange={(e) =>
                                  set(
                                    { captions: { ...sb.captions, [p.id]: e.target.value } },
                                    "caption" + p.id,
                                  )
                                }
                              />
                              {sb.photoPositions?.[page.key]?.[p.id] && (
                                <button
                                  className="text-xs font-bold underline"
                                  onClick={() => placePhoto(p.id, null)}
                                >
                                  Reset position
                                </button>
                              )}
                              <div className="flex items-center gap-1 text-xs font-bold">
                                <button
                                  aria-label="Move earlier"
                                  disabled={dayPhotos[0] === p}
                                  onClick={() => movePhoto(p.id, -1)}
                                  className="p-2 disabled:opacity-30"
                                >
                                  <ArrowLeft size={16} />
                                </button>
                                <button
                                  aria-label="Move later"
                                  disabled={dayPhotos.at(-1) === p}
                                  onClick={() => movePhoto(p.id, 1)}
                                  className="p-2 disabled:opacity-30"
                                >
                                  <ArrowRight size={16} />
                                </button>
                                <button
                                  aria-label="Use as cover"
                                  aria-pressed={
                                    cover === p && !sb.hiddenItems?.["cover"]?.includes(p.id)
                                  }
                                  onClick={() =>
                                    set({
                                      coverPhotoId: p.id,
                                      ...showItems([p.id], "cover"),
                                    })
                                  }
                                >
                                  {cover === p && !sb.hiddenItems?.["cover"]?.includes(p.id)
                                    ? "On cover"
                                    : "Set cover"}
                                </button>
                                <button
                                  aria-label="Remove from scrapbook"
                                  title="Remove this photo from the entire scrapbook"
                                  onClick={() => set({ removed: [...sb.removed, p.id] })}
                                  className="ml-auto p-2 text-destructive"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="text-sm">
                      Choose a day to edit captions or{" "}
                      <button className="underline font-bold" onClick={() => go(0)}>
                        go to the cover
                      </button>{" "}
                      to pick its photo.
                    </p>
                  )}
                  {sb.removed.length > 0 && (
                    <button
                      onClick={() => set({ removed: [] })}
                      className="mt-2 text-xs font-bold text-primary-strong underline"
                    >
                      Restore {sb.removed.length} removed photo(s)
                    </button>
                  )}
                </div>
              ) : (
                <BookTools
                  tool={tool}
                  key={page.key}
                  design={designOf(page)}
                  selected={selected}
                  select={select}
                  change={change}
                  append={append}
                  tripId={id}
                  cover={page.kind === "cover"}
                />
              )}
              {tool === "Design" && (
                <>
                  {" "}
                  <div>
                    <p className="mb-2 text-sm font-bold">Paper color · whole book</p>
                    <div className="flex flex-wrap gap-2">
                      {(Object.keys(THEMES) as ScrapbookTheme[]).map((t) => (
                        <Chip key={t} selected={sb.theme === t} onClick={() => set({ theme: t })}>
                          {THEMES[t].label}
                        </Chip>
                      ))}
                    </div>
                  </div>
                  {page.kind === "day" && (
                    <div>
                      <p className="mb-2 text-sm font-bold">Layout for this page</p>
                      <div className="flex flex-wrap gap-2">
                        {LAYOUTS.map((l) => (
                          <Chip
                            key={l.k}
                            selected={layoutOf(page) === l.k}
                            onClick={() =>
                              set({ layouts: { ...(sb.layouts ?? {}), [page.key]: l.k } })
                            }
                          >
                            {l.label}
                          </Chip>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        )}
      </div>
      <div className="hidden print:block">{pages.map((pg) => renderPage(pg))}</div>
      {!editing && (
        <>
          {" "}
          <div className="no-print mt-4 flex gap-3">
            <button
              onClick={() => window.print()}
              className={pillButton({ variant: "outline", size: "lg", className: "flex-1" })}
            >
              <Download className="h-4 w-4" />
              Download
            </button>
            {!testing && (
              <button
                onClick={() => void share()}
                className={pillButton({ size: "lg", className: "flex-1" })}
              >
                <Share2 className="h-4 w-4" />
                Share
              </button>
            )}
          </div>
          <div className="no-print mt-4">
            <EstimateNote>
              Download opens your browser's print dialog. Choose "Save as PDF" to keep a copy of
              every page.
            </EstimateNote>
          </div>
        </>
      )}
    </Page>
  );
}

const TILT = [-3, 2, 3, -2, 1.5, -1.5];

function Polaroid({
  p,
  caption,
  by,
  className,
  style,
}: {
  p: Photo;
  caption: string;
  by?: string | undefined;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <MovablePhoto
      photoId={p.id}
      aria-label={caption || getPlace(p.placeId)?.name || p.id}
      className={cn("polaroid", className)}
      style={style}
    >
      <img
        src={p.src}
        alt={getPlace(p.placeId)?.name ?? ""}
        className="aspect-square w-full rounded-sm object-cover"
      />
      <figcaption className="mt-1 text-center">
        <span className="block font-script text-base leading-tight sm:text-lg">{caption}</span>
        <span className="text-[9px] font-bold text-muted-foreground">
          {getPlace(p.placeId)?.name}
          {by ? ` · photo by ${by}` : ""}
        </span>
      </figcaption>
    </MovablePhoto>
  );
}

/** One page of photos in the chosen layout. */
function DayPhotos({
  frame,
  photos,
  layout,
  caption,
  by,
}: {
  frame: BookDesign["frame"];
  photos: Photo[];
  layout: PageLayout;
  caption: (p: Photo) => string;
  by?: ((p: Photo) => string | undefined) | undefined;
}) {
  if (layout === "template")
    return <TemplatePhotos frame={frame} photos={photos} caption={caption} by={by} />;
  if (layout === "collage") {
    const spots = [
      { l: "2%", t: "4%" },
      { l: "50%", t: "0%" },
      { l: "8%", t: "48%" },
      { l: "52%", t: "44%" },
    ];
    return (
      <div className="relative mt-3 flex-1">
        {photos.map((p, i) => (
          <Polaroid
            key={p.id}
            p={p}
            caption={caption(p)}
            by={by?.(p)}
            className="absolute w-[46%]"
            style={{
              left: spots[i]!.l,
              top: spots[i]!.t,
              transform: `rotate(${TILT[i]! * 2}deg)`,
              zIndex: i,
            }}
          />
        ))}
      </div>
    );
  }
  if (layout === "hero") {
    const [first, ...rest] = photos;
    return (
      <div className="mt-3 grid flex-1 grid-cols-3 gap-3">
        {first && (
          <Polaroid
            p={first}
            caption={caption(first)}
            by={by?.(first)}
            className="col-span-2 row-span-2 self-center"
            style={{ transform: "rotate(-2deg)" }}
          />
        )}
        {rest.map((p, i) => (
          <Polaroid
            key={p.id}
            p={p}
            caption={caption(p)}
            by={by?.(p)}
            className="self-center"
            style={{ transform: `rotate(${TILT[i + 1]}deg)` }}
          />
        ))}
      </div>
    );
  }
  if (layout === "strip") {
    return (
      <div className="mt-4 flex flex-1 items-center">
        <div
          className="flex w-full gap-2 rounded-lg bg-foreground p-2 [background-position:0_2px] [background-size:14px_100%] [background-repeat:repeat-x]"
          style={{
            backgroundImage: `radial-gradient(circle, ${palette.background} 2px, transparent 2.5px)`,
          }}
        >
          {photos.map((p) => (
            <MovablePhoto
              photoId={p.id}
              aria-label={caption(p) || getPlace(p.placeId)?.name || p.id}
              key={p.id}
              className="flex-1 bg-foreground px-1 py-3"
            >
              <img
                src={p.src}
                alt={getPlace(p.placeId)?.name ?? ""}
                className="aspect-[3/4] w-full rounded-sm object-cover"
              />
              <figcaption className="mt-1 truncate text-center font-script text-sm text-background">
                {caption(p) || getPlace(p.placeId)?.name}
              </figcaption>
            </MovablePhoto>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="mt-3 grid flex-1 grid-cols-2 gap-4">
      {photos.map((p, i) => (
        <Polaroid
          key={p.id}
          p={p}
          caption={caption(p)}
          by={by?.(p)}
          className="self-center"
          style={{ transform: `rotate(${TILT[i % 4]}deg)` }}
        />
      ))}
    </div>
  );
}
