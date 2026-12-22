import { TransformHandles } from "./TransformHandles";
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
} from "react";
import type { PhotoPosition } from "@/lib/types";

type Placement = {
  hidden?: string[];
  remove?: () => void;
  selected?: string;
  select?: (id: string) => void;
  positions: Record<string, PhotoPosition>;
  move?: ((id: string, position: Point | null) => void) | undefined;
};
const PlacementContext = createContext<Placement>({ positions: {} });
export function PhotoPlacement({ children, ...value }: React.PropsWithChildren<Placement>) {
  return <PlacementContext.Provider value={value}>{children}</PlacementContext.Provider>;
}

type Point = PhotoPosition;

// Measure the original slot without disturbing the template's rotation or grid.
function measure(el: HTMLElement, art = false) {
  const page = el.closest(".print-page")!.getBoundingClientRect();
  const previous = el.style.translate;
  el.style.translate = "none";
  const box = el.getBoundingClientRect();
  el.style.translate = previous;
  // Film negatives sit inside a tilted strip. Convert screen movement to strip axes.
  const transform = getComputedStyle(el.parentElement!).transform;
  const inverse = transform && transform !== "none" ? new DOMMatrix(transform).inverse() : null;
  const origin = {
    x: box.left + box.width / 2 - page.left,
    y: box.top + box.height / 2 - page.top,
  };
  const bound = (value: number, extent: number, size: number) => {
    if (art || size >= extent) return Math.max(0, Math.min(extent, value));
    const margin = Math.min(extent / 2, size / 2 + 2);
    return Math.max(margin, Math.min(extent - margin, value));
  };
  const width = page.width || 1,
    height = page.height || 1;
  return {
    width,
    height,
    start: { x: origin.x / width, y: origin.y / height },
    place(point: Point) {
      const x = bound(point.x * width, width, box.width);
      const y = bound(point.y * height, height, box.height);
      const delta = { x: x - origin.x, y: y - origin.y };
      const local = inverse?.transformPoint(delta) ?? delta;
      el.style.translate = local.x + "px " + local.y + "px";
      return { x: x / width, y: y / height };
    },
  };
}

export function MovablePhoto({
  photoId,
  as: Tag = "figure",
  children,
  ...props
}: ComponentPropsWithoutRef<"figure"> & {
  photoId: string;
  as?: "figure" | "span" | "div" | "p" | "h3";
}) {
  const {
    positions,
    move: moveItem,
    selected,
    select,
    hidden,
    remove,
  } = useContext(PlacementContext);
  const art = photoId.startsWith("@");
  const key = "item:" + photoId;
  const removed = hidden?.includes(photoId);
  const move = removed ? undefined : moveItem;
  const active = !!move && selected === key;
  const position = positions[photoId];
  const [preview, setPreview] = useState<{ size: number; angle: number } | null>(null);
  const size = preview?.size ?? position?.scale ?? 1;
  const angle = preview?.angle ?? position?.angle ?? 0;
  const ref = useRef<HTMLElement>(null);
  const drag = useRef<{
    pointer: number;
    start: Point;
    origin: Point;
    bounds: ReturnType<typeof measure>;
    next?: Point;
  } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const sync = () => {
      if (drag.current) return;
      if (position) measure(el, art).place(position);
      else el.style.translate = "";
    };
    sync();
    if (!position) return;
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(sync);
    observer?.observe(el);
    observer?.observe(el.closest(".print-page")!);
    window.addEventListener("beforeprint", sync);
    return () => {
      observer?.disconnect();
      window.removeEventListener("beforeprint", sync);
    };
  });
  return (
    <>
      {" "}
      <Tag
        {...props}
        ref={(el) => {
          ref.current = el;
        }}
        style={{
          ...props.style,
          ...(removed ? { visibility: "hidden" } : {}),
          ...(size !== 1 ? { scale: String(size) } : {}),
          ...(angle ? { rotate: angle + "deg" } : {}),
          zIndex: position ? 10 + Object.keys(positions).indexOf(photoId) : props.style?.zIndex,
        }}
        tabIndex={move ? 0 : undefined}
        aria-label={
          move
            ? (art ? "Move " : "Move photo ") + (props["aria-label"] ?? photoId.slice(1))
            : undefined
        }
        data-book-selected={active ? "" : undefined}
        onClick={() => {
          if (move) select?.(key);
        }}
        data-movable={move ? "" : undefined}
        onPointerDown={(e) => {
          if (!move || e.button !== 0 || e.isPrimary === false) return;
          select?.(key);
          const el = e.currentTarget;
          el.setPointerCapture(e.pointerId);
          const bounds = measure(el, art);
          drag.current = {
            pointer: e.pointerId,
            start: { x: e.clientX, y: e.clientY },
            origin: position ? bounds.place(position) : bounds.start,
            bounds,
          };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.pointer !== e.pointerId) return;
          const dx = e.clientX - d.start.x,
            dy = e.clientY - d.start.y;
          if (!d.next && Math.hypot(dx, dy) < 3) return;
          d.next = d.bounds.place({
            x: d.origin.x + dx / d.bounds.width,
            y: d.origin.y + dy / d.bounds.height,
          });
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          if (!d || d.pointer !== e.pointerId) return;
          drag.current = null;
          if (d.next) move?.(photoId, { ...position, ...d.next });
        }}
        onLostPointerCapture={() => {
          const d = drag.current;
          if (!d) return;
          drag.current = null;
          if (position) d.bounds.place(position);
          else ref.current!.style.translate = "";
        }}
        onKeyDown={(e) => {
          if (!move) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            select?.(key);
            return;
          }
          if (e.key === "Home") {
            e.preventDefault();
            move(photoId, null);
            return;
          }
          const dx = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
          const dy = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp");
          if (!dx && !dy) return;
          e.preventDefault();
          const bounds = measure(e.currentTarget, art);
          const start = position ? bounds.place(position) : bounds.start;
          move(photoId, {
            ...position,
            ...bounds.place({ x: start.x + dx * 0.01, y: start.y + dy * 0.01 }),
          });
        }}
      >
        {children}
      </Tag>
      {active && remove && (
        <TransformHandles
          remove={remove}
          target={ref.current}
          size={position?.scale ?? 1}
          angle={position?.angle ?? 0}
          min={0.2}
          max={3}
          step={0.05}
          preview={setPreview}
          commit={(value) => {
            const bounds = measure(ref.current!, art);
            move(photoId, { ...(position ?? bounds.start), scale: value.size, angle: value.angle });
          }}
        />
      )}
    </>
  );
}
