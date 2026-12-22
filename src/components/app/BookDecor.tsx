import { useRef, useState } from "react";
import { ArrowDownToLine, ArrowUpToLine, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { compressImage } from "@/services";
import { uploadPhotoFn } from "@/server/fns";
import { useApp } from "@/lib/store";
import type { BookDesign, BookPiece } from "@/lib/types";
import {
  art,
  paperCorner,
  pieceStyle,
  position,
  sticker,
  template,
  templateNames,
} from "@/lib/book-design";
import { Chip, pillButton } from "./ui";

type Props = {
  design: BookDesign;
  selected: string;
  select: (id: string) => void;
  change: (design: BookDesign) => void;
};
export function Decorations({
  design,
  selected,
  select,
  change,
  editing,
}: Props & { editing: boolean }) {
  const drag = useRef<{ x: number; y: number; piece: BookPiece; w: number; h: number } | null>(
    null,
  );
  const [moving, move] = useState<BookPiece | null>(null);
  function replace(piece: BookPiece) {
    change({ ...design, pieces: design.pieces.map((p) => (p.id === piece.id ? piece : p)) });
  }
  return (
    <div className="pointer-events-none absolute inset-0 z-[500]">
      {design.pieces.map((item) => {
        const p = moving?.id === item.id ? moving : item;
        const style = pieceStyle(p);
        const anchored = "bottom" in style;
        const flipY = p.flipY ?? (anchored && !!paperCorner(p)?.flip);
        // On the first drag or nudge, convert the fitted box to the ordinary
        // center coordinates so the sticker doesn't jump under the pointer.
        const movable = (element: HTMLElement) => {
          if (!anchored) return p;
          const page = element.parentElement!.getBoundingClientRect();
          const box = element.getBoundingClientRect();
          return {
            ...p,
            fitCorner: false,
            flipY,
            x: page.width ? (100 * (box.left + box.width / 2 - page.left)) / page.width : p.x,
            y: page.height ? (100 * (box.top + box.height / 2 - page.top)) / page.height : p.y,
          };
        };
        const content = p.letter ? (
          <span
            className="flex aspect-square w-full items-center justify-center font-display font-black leading-none shadow-md"
            style={{
              background: p.ink === "blue" ? "#223d53" : "#72243a",
              color: "#f7e7cb",
              fontSize: "80cqw",
              clipPath: "polygon(3% 2%,97% 0,100% 94%,5% 100%)",
            }}
          >
            {p.letter}
          </span>
        ) : (
          <img
            className="block aspect-square w-full select-none object-contain drop-shadow-sm"
            style={flipY ? { transform: "scaleY(-1)" } : undefined}
            draggable={false}
            alt=""
            src={p.src}
          />
        );
        if (!editing)
          return (
            <div key={p.id} aria-hidden className="absolute @container" style={style}>
              {content}
            </div>
          );
        return (
          <button
            key={p.id}
            aria-label={`Select ${p.name}`}
            aria-pressed={p.id === selected}
            className="pointer-events-auto absolute @container touch-none cursor-grab rounded-sm aria-pressed:outline-2 aria-pressed:outline-dashed aria-pressed:outline-primary active:cursor-grabbing"
            style={style}
            onClick={() => select(p.id)}
            onKeyDown={(e) => {
              const dx = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
              const dy = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp");
              if (dx || dy) {
                e.preventDefault();
                select(p.id);
                const piece = movable(e.currentTarget);
                replace({ ...piece, x: position(piece.x + dx), y: position(piece.y + dy) });
              }
            }}
            onPointerDown={(e) => {
              if (!e.isPrimary) return;
              const { width: w, height: h } =
                e.currentTarget.parentElement!.getBoundingClientRect();
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { piece: movable(e.currentTarget), x: e.clientX, y: e.clientY, w, h };
              select(p.id);
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d || d.piece.id !== p.id || !e.isPrimary) return;
              if (e.clientX === d.x && e.clientY === d.y) {
                move(null);
                return;
              }
              move({
                ...d.piece,
                x: position(d.piece.x + (100 * (e.clientX - d.x)) / d.w),
                y: position(d.piece.y + (100 * (e.clientY - d.y)) / d.h),
              });
            }}
            onPointerUp={() => {
              if (moving) replace(moving);
              move(null);
              drag.current = null;
            }}
            onPointerCancel={() => {
              move(null);
              drag.current = null;
            }}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}

const categories = {
  Favorites: [0, 4, 5, 7, 6, 1, 2, 3, 16, 17, 18, 19, 26],
  Paper: [8, 9, 10, 11, 20, 21, 23, 24, 25, 27],
  Keepsakes: [12, 13, 22, 14, 15, 28, 29, 30, 31],
  "Letters & numbers": [],
};
export function BookTools({
  design,
  selected,
  select,
  change,
  cover,
  tripId,
  append,
}: Props & { cover: boolean; tripId: string; append: (piece: BookPiece) => void }) {
  const { uid, state } = useApp();
  const [busy, setBusy] = useState(false);
  const [category, choose] = useState<keyof typeof categories>("Favorites");
  const [ink, setInk] = useState(false);
  const current = design.pieces.find((p) => p.id === selected);
  const update = (patch: Partial<BookPiece>) =>
    change({
      ...design,
      pieces: design.pieces.map((p) => (p.id === selected ? { ...p, ...patch } : p)),
    });
  function add(p: BookPiece) {
    append(p);
    select(p.id);
  }
  const rest = design.pieces.filter((p) => p.id !== selected);
  async function upload(file: File) {
    setBusy(true);
    try {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw Error();
      const data = await compressImage(file, 600, "image/png");
      const src =
        state.user && state.user.id !== "local"
          ? await uploadPhotoFn({ data: { tripId, src: data } })
          : data;
      add({ id: uid("piece"), name: file.name, src, x: 50, y: 45, size: 28, angle: 0 });
    } catch {
      toast.error("Couldn’t add that image. Try a PNG, JPG or WebP file.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="no-print mt-4 lg:mt-0 space-y-4 rounded-3xl bg-card p-4 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-xl font-semibold">Decorate this page</h3>
        <label
          className={pillButton({
            size: "sm",
            className: "relative cursor-pointer focus-within:ring-2",
          })}
        >
          <Upload className="size-4" />
          {busy ? "Uploading…" : "Upload image"}
          <input
            className="absolute inset-0 w-full cursor-pointer opacity-0"
            aria-label="Upload decoration"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void upload(file);
            }}
          />
        </label>
      </div>
      <p className="text-sm text-muted-foreground">
        Drag pieces on the page or use arrow keys. Changes save automatically.
      </p>
      {current && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-secondary p-3 text-sm font-bold">
          <select
            aria-label="Selected element"
            className="max-w-40 truncate rounded-lg bg-card p-2"
            value={selected}
            onChange={(e) => select(e.target.value)}
          >
            {design.pieces.map((p, i) => (
              <option key={p.id} value={p.id}>
                {i + 1}. {p.name}
              </option>
            ))}
          </select>
          <label>
            Size{" "}
            <input
              className="block w-28 accent-primary"
              type="range"
              min={6}
              max={70}
              value={current.size}
              onChange={(e) => update({ size: +e.target.value })}
            />
          </label>
          <label>
            Rotate{" "}
            <input
              className="block w-28 accent-primary"
              type="range"
              min={-180}
              max={180}
              value={current.angle}
              onChange={(e) => update({ angle: +e.target.value })}
            />
          </label>
          {paperCorner(current) && (
            <button
              className={pillButton({ size: "sm", variant: "outline" })}
              onClick={() =>
                update({ fitCorner: true, flipY: paperCorner(current)!.flip, angle: 0 })
              }
            >
              Fit to bottom left
            </button>
          )}
          <button
            className="p-2"
            aria-label="Bring to front"
            title="Bring to front"
            onClick={() => change({ ...design, pieces: [...rest, current] })}
          >
            <ArrowUpToLine size={18} />
          </button>
          <button
            className="p-2"
            aria-label="Send to back"
            title="Send to back"
            onClick={() => change({ ...design, pieces: [current, ...rest] })}
          >
            <ArrowDownToLine size={18} />
          </button>
          <button
            className="p-2 text-destructive"
            aria-label="Remove element"
            title="Remove element"
            onClick={() => {
              change({ ...design, pieces: rest });
              select("");
            }}
          >
            <Trash2 size={18} />
          </button>
        </div>
      )}
      <div>
        <h4 className="mb-2 text-sm font-bold">Templates · keeps your added pieces</h4>
        <div className="flex flex-wrap gap-2">
          {[...templateNames, "Plain" as const].map((name) => {
            const next: BookDesign =
              name === "Plain" ? { frame: "plain", pieces: [] } : template(name, cover);
            return (
              <button
                key={name}
                className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-bold hover:bg-secondary"
                onClick={() => {
                  change({
                    ...next,
                    pieces: [
                      ...next.pieces,
                      ...design.pieces.filter((p) => !["corner", "top", "bottom"].includes(p.id)),
                    ],
                  });
                  select("");
                }}
              >
                {next.pieces[1] && (
                  <img className="size-7 object-contain" alt="" src={next.pieces[1].src} />
                )}
                {name}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(categories) as (keyof typeof categories)[]).map((k) => (
          <Chip key={k} selected={category === k} onClick={() => choose(k)}>
            {k}
          </Chip>
        ))}
      </div>
      {category === "Letters & numbers" && (
        <button className="text-sm font-bold underline" onClick={() => setInk(!ink)}>
          Switch to {ink ? "burgundy" : "blue"} lettering
        </button>
      )}
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-7 lg:grid-cols-6">
        {categories[category].map((i) => (
          <button
            key={i}
            aria-label={`Add ${art[i]}`}
            title={art[i]}
            className="aspect-square rounded-xl bg-secondary/50 p-2 transition hover:scale-105 hover:bg-secondary"
            onClick={() => add(sticker(i, uid("piece")))}
          >
            <img src={`/scrapbook/${i}.png`} alt="" className="size-full object-contain" />
          </button>
        ))}
        {category === "Letters & numbers" &&
          Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789").map((letter, i) => (
            <button
              key={letter}
              aria-label={`Add letter ${letter}`}
              className="aspect-square rounded-sm font-display text-2xl font-bold text-[#f7e7cb]"
              style={{
                background: ink ? "#223d53" : "#72243a",
                transform: `rotate(${i % 2 ? 3 : -3}deg)`,
              }}
              onClick={() =>
                add({
                  id: uid("piece"),
                  name: letter,
                  letter,
                  ink: ink ? "blue" : "wine",
                  size: 11,
                  x: current?.letter && current.x < 84 ? current.x + 11 : 12,
                  y: current?.letter ? position(current.y + (current.x < 84 ? 0 : 10)) : 45,
                  angle: i % 2 ? 3 : -3,
                })
              }
            >
              {letter}
            </button>
          ))}
      </div>
    </section>
  );
}
