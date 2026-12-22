import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { MoveDiagonal2, RotateCw } from "lucide-react";

type Transform = { size: number; angle: number };
type Props = Transform & {
  target: HTMLElement | null;
  min: number;
  max: number;
  step: number;
  preview: (value: Transform | null) => void;
  commit: (value: Transform) => void;
};
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

// Keep touch targets upright and full sized even on tiny, rotated cutouts.
export function TransformHandles({ target, size, angle, min, max, step, preview, commit }: Props) {
  const page = target?.closest(".print-page");
  const overlay = useRef<HTMLDivElement>(null);

  const drag = useRef<{
    pointer: number;
    cx: number;
    cy: number;
    radius: number;
    direction: number;
    initial: Transform;
    next?: Transform;
  } | null>(null);
  useLayoutEffect(() => {
    const controls = overlay.current;
    if (!page || !target || !controls) return;

    const track = () => {
      const box = target.getBoundingClientRect(),
        paper = page.getBoundingClientRect();
      const center = box.left + box.width / 2 - paper.left;
      // Leave a usable grab area for small letters, even against the right edge.
      const x = clamp(
        center > paper.width - 46
          ? center - Math.max(28, box.width / 2)
          : center + Math.max(28, box.width / 2),
        18,
        Math.max(18, paper.width - 18),
      );
      const y = clamp(box.bottom - paper.top, 58, Math.max(58, paper.height - 18));
      controls.style.setProperty("--handle-x", x + "px");
      controls.style.setProperty("--size-y", y + "px");
      controls.style.setProperty("--turn-y", clamp(box.top - paper.top, 18, y - 40) + "px");
    };
    track();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(track);
    observer?.observe(page);
    observer?.observe(target);
    const movement = new MutationObserver(track);
    movement.observe(target, { attributes: true, attributeFilter: ["style", "class"] });
    return () => {
      observer?.disconnect();
      movement.disconnect();
    };
  }, [page, target]);
  if (!page || !target) return null;
  return createPortal(
    <div
      ref={overlay}
      className="book-controls"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {(["Resize", "Rotate"] as const).map((action) => {
        const resize = action === "Resize";
        const label = action + " selected item";
        return (
          <button
            key={action}
            type="button"
            aria-label={label}
            title={label + " · drag or use arrow keys"}
            style={{
              top: resize ? "var(--size-y)" : "var(--turn-y)",
              cursor: resize ? "nwse-resize" : "grab",
            }}
            onKeyDown={(e) => {
              const direction =
                Number(["ArrowRight", "ArrowUp"].includes(e.key)) -
                Number(["ArrowDown", "ArrowLeft"].includes(e.key));
              if (!direction) return;
              e.preventDefault();
              commit(
                resize
                  ? { size: clamp(size + direction * step, min, max), angle }
                  : { size, angle: angle + direction * 5 },
              );
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (e.button !== 0 || drag.current) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              const box = target.getBoundingClientRect();
              const cx = box.left + box.width / 2,
                cy = box.top + box.height / 2;
              const x = e.clientX - cx,
                y = e.clientY - cy;
              drag.current = {
                pointer: e.pointerId,
                cx,
                cy,
                radius: Math.max(1, Math.hypot(x, y)),
                direction: Math.atan2(y, x),
                initial: { size, angle },
              };
            }}
            onPointerMove={(e) => {
              e.stopPropagation();
              const d = drag.current;
              if (!d || d.pointer !== e.pointerId) return;
              const x = e.clientX - d.cx,
                y = e.clientY - d.cy;
              d.next = resize
                ? {
                    ...d.initial,
                    size: clamp((d.initial.size * Math.hypot(x, y)) / d.radius, min, max),
                  }
                : {
                    ...d.initial,
                    angle:
                      Math.round(
                        d.initial.angle + (180 * (Math.atan2(y, x) - d.direction)) / Math.PI,
                      ) % 360,
                  };
              preview(d.next);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              const d = drag.current;
              if (!d || d.pointer !== e.pointerId) return;
              drag.current = null;

              preview(null);
              if (d.next) commit(d.next);
            }}
            onLostPointerCapture={(e) => {
              e.stopPropagation();
              if (!drag.current) return;
              drag.current = null;

              preview(null);
            }}
            onPointerCancel={(e) => e.stopPropagation()}
          >
            {resize ? <MoveDiagonal2 size={18} /> : <RotateCw size={17} />}
          </button>
        );
      })}
    </div>,
    page,
  );
}
