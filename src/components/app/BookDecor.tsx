import { TransformHandles } from "./TransformHandles";
import { SheetPiece } from "./SheetPiece";
import { clippingGroups, sheetPieces } from "@/lib/book-clippings";
import { TemplatePreview } from "./BookArt";
import { BubbleLetter } from "./BubbleLetter";
import { useRef, useState } from "react";
import { ArrowDownToLine, ArrowUpToLine, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { compressImage } from "@/services";
import { uploadPhotoFn } from "@/server/fns";
import { useApp } from "@/lib/store";
import type { BookDesign, BookPiece } from "@/lib/types";
import {
  stickerName,
  pieceName,
  finishes,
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
  change: (design: BookDesign, applyTemplate?: boolean, group?: string) => void;
};
export function Decorations({
  design,
  selected,
  select,
  change,
  editing,
  remove,
}: Props & { editing: boolean; remove: () => void }) {
  const drag = useRef<{ x: number; y: number; piece: BookPiece; w: number; h: number } | null>(
    null,
  );
  const [target, setTarget] = useState<HTMLButtonElement | null>(null);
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
        const content = p.clipping ? (
          <SheetPiece name={p.clipping} />
        ) : p.letter ? (
          <BubbleLetter letter={p.letter} ink={p.ink} />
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
            ref={p.id === selected ? setTarget : undefined}
            aria-label={`Select ${pieceName(p)}`}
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
            {selected === p.id && (
              <TransformHandles
                remove={remove}
                target={target}
                size={item.size}
                angle={item.angle}
                min={4}
                max={110}
                step={1}
                preview={(v) => move(v ? { ...item, ...v } : null)}
                commit={(v) => replace({ ...item, ...v })}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

const categories = {
  "Hearts & bows": [0, 2, 4, 5, 11, 16, 21, 26],
  "Stars & flowers": [1, 3, 6, 7, 18, 19],
  "Paper & tape": [8, 9, 10, 20, 23, 24, 25, 27],
  "Music & cameras": [12, 13, 22],
  Animals: [14, 15, 17, 28, 29, 30, 31],
  "New York": sheetPieces(clippingGroups["New York"]),
  "Garden & sea": sheetPieces(clippingGroups["Garden & sea"]),
  "Art & night skies": sheetPieces(clippingGroups["Paint & stars"]),
  "Vintage keepsakes": sheetPieces(clippingGroups.Vintage),
};
export function BookTools({
  tool,
  design,
  selected,
  select,
  change,
  cover,
  tripId,
  append,
}: Props & {
  tool: "Design" | "Stickers" | "Letters";
  cover: boolean;
  tripId: string;
  append: (piece: BookPiece) => void;
}) {
  const { uid, state } = useApp();
  const [busy, setBusy] = useState(false);
  const [category, choose] = useState<keyof typeof categories>("Hearts & bows");
  const [filter, setFilter] = useState("");
  const [ink, setInk] = useState<NonNullable<BookPiece["ink"]>>("chrome");
  const current = design.pieces.find((p) => p.id === selected);
  const update = (patch: Partial<BookPiece>) =>
    change(
      {
        ...design,
        pieces: design.pieces.map((p) => (p.id === selected ? { ...p, ...patch } : p)),
      },
      false,
      selected + ":" + Object.keys(patch)[0],
    );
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
  if (tool === "Design")
    return (
      <div>
        <h4 className="mb-2 text-sm font-bold">Choose a template</h4>
        <p className="mb-2 text-xs text-muted-foreground">
          Try one on this page. Your photos and added stickers stay in place.
        </p>
        <input
          type="search"
          className="mb-2 w-full rounded-xl border bg-card px-3 py-2 text-sm"
          aria-label="Search templates"
          placeholder="Search templates, e.g. New York or garden"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <div className="grid max-h-64 lg:max-h-80 overflow-y-auto grid-cols-3 gap-2 p-1 sm:grid-cols-5 lg:grid-cols-4">
          {[...templateNames, "Plain" as const].map((name) => {
            const next: BookDesign =
              name === "Plain" ? { frame: "plain", pieces: [] } : template(name, cover);
            const hints = ["cab", "liberty", "broadway"].includes(next.frame) ? "New York NYC" : "";
            if (
              ![name, hints, ...next.pieces.flatMap((p) => [pieceName(p), p.clipping])]
                .join(" ")
                .toLowerCase()
                .includes(filter.trim().toLowerCase())
            )
              return null;
            return (
              <button
                key={name}
                aria-pressed={
                  design.frame === next.frame &&
                  (next.frame !== "plain" ||
                    (name === "Plain") === !design.pieces.some((p) => p.id === "corner"))
                }
                className="rounded-xl border p-1.5 text-xs font-bold hover:bg-secondary aria-pressed:border-primary aria-pressed:bg-secondary"
                onClick={() => {
                  change(
                    {
                      ...next,
                      pieces: [
                        ...next.pieces,
                        ...design.pieces.filter((p) => !["corner", "top", "bottom"].includes(p.id)),
                      ],
                    },
                    true,
                  );
                  select("");
                }}
              >
                <TemplatePreview design={next} />
                <span className="mt-1 block">{name}</span>
              </button>
            );
          })}
          <p className="hidden only:block col-span-full text-sm text-muted-foreground">
            No templates found. Try another word or clear the search.
          </p>
        </div>
      </div>
    );
  return (
    <section className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {current
          ? "Drag to move. Use the corner handles to resize or rotate."
          : tool === "Letters"
            ? "Tap letters or numbers to spell a word, then drag each one into place."
            : "Tap a sticker to add it. Select it on the page to move or resize it."}
      </p>
      {current && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-secondary p-3 text-sm font-bold">
          <div className="flex w-full gap-2">
            <select
              aria-label="Selected decoration"
              className="w-full min-w-0 truncate rounded-lg bg-card p-2"
              value={selected}
              onChange={(e) => select(e.target.value)}
            >
              {design.pieces.map((p, i) => (
                <option key={p.id} value={p.id}>
                  {i + 1}. {pieceName(p)}
                </option>
              ))}
            </select>
            <button onClick={() => select("")} className="px-1 underline">
              Deselect
            </button>
          </div>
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
            className="flex items-center gap-1 p-1.5"
            aria-label="Bring to front"
            title="Bring to front"
            onClick={() => change({ ...design, pieces: [...rest, current] })}
          >
            <ArrowUpToLine size={15} /> Front
          </button>
          <button
            className="flex items-center gap-1 p-1.5"
            aria-label="Send to back"
            title="Send to back"
            onClick={() => change({ ...design, pieces: [current, ...rest] })}
          >
            <ArrowDownToLine size={15} /> Back
          </button>
          <button
            className="flex items-center gap-1 p-1.5 text-destructive"
            aria-label="Remove decoration"
            title="Remove decoration"
            onClick={() => {
              change({ ...design, pieces: rest });
              select("");
            }}
          >
            <Trash2 size={15} /> Remove
          </button>
        </div>
      )}
      {tool === "Stickers" && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Sticker collection"
            value={category}
            className="min-w-0 flex-auto rounded-xl border px-2 py-2 text-sm font-bold"
            onChange={(e) => choose(e.target.value as keyof typeof categories)}
          >
            {Object.keys(categories).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <label
            className={pillButton({
              size: "sm",
              className: "relative cursor-pointer focus-within:ring-2",
            })}
          >
            <Upload className="size-4" />
            {busy ? "Uploading…" : "Upload a sticker"}
            <input
              className="absolute inset-0 w-full cursor-pointer opacity-0"
              aria-label="Upload a sticker"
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
      )}
      {tool === "Letters" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold">Lettering color</span>
          {(["chrome", "wine", "blue"] as const).map((color) => (
            <Chip
              key={color}
              selected={(current?.letter ? (current.ink ?? "chrome") : ink) === color}
              onClick={() => {
                setInk(color);
                if (current?.letter) update({ ink: color });
              }}
            >
              {finishes[color]}
            </Chip>
          ))}
        </div>
      )}
      <div
        className={
          tool === "Letters"
            ? "grid grid-cols-6 gap-1 sm:grid-cols-8 lg:grid-cols-7"
            : "grid max-h-72 overflow-auto grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-4"
        }
      >
        {tool === "Stickers" &&
          categories[category].map((i) => (
            <button
              key={i}
              aria-label={`Add ${stickerName(i)}`}
              title={stickerName(i)}
              className="flex flex-col items-center gap-1 rounded-xl bg-secondary/50 p-2 text-xs font-bold leading-tight hover:bg-secondary"
              onClick={() => add(sticker(i, uid("piece")))}
            >
              {typeof i === "number" ? (
                <img
                  src={`/scrapbook/${i}.png`}
                  alt=""
                  className="aspect-square w-full object-contain"
                />
              ) : (
                <SheetPiece name={i} />
              )}
              <span className="w-full break-words">{stickerName(i)}</span>
            </button>
          ))}
        {tool === "Letters" &&
          Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789").map((letter, i) => (
            <button
              key={letter}
              aria-label={`Add ${i < 26 ? "letter" : "number"} ${letter}`}
              className="aspect-square rounded-xl bg-secondary/60 p-1 transition hover:scale-110"
              onClick={() =>
                add({
                  id: uid("piece"),
                  name: letter,
                  letter,
                  ink: current?.letter ? (current.ink ?? "chrome") : ink,
                  size: 11,
                  x: current?.letter && current.x < 84 ? current.x + 11 : 12,
                  y: current?.letter ? position(current.y + (current.x < 84 ? 0 : 10)) : 45,
                  angle: i % 2 ? 3 : -3,
                })
              }
            >
              <BubbleLetter
                letter={letter}
                ink={current?.letter ? (current.ink ?? "chrome") : ink}
              />
            </button>
          ))}
      </div>
    </section>
  );
}
