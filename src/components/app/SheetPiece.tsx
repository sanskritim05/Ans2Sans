import { useId } from "react";
import { clippings, sheetSize, sheetUrl, type Clipping } from "@/lib/book-clippings";

export function SheetPiece({
  name,
  className = "block w-full aspect-square drop-shadow-sm",
}: {
  name: Clipping;
  className?: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [sheet, x, y, w, h, path] = clippings[name];
  const [width, height] = sheetSize(sheet);
  // The inner viewport crops the source before the square sticker box centers it.
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox={`${x} ${y} ${w} ${h}`}
      data-clipping={name}
    >
      <defs>
        <clipPath id={id}>
          {path ? <path d={path} /> : <rect x={x} y={y} width={w} height={h} />}
        </clipPath>
      </defs>
      <image href={sheetUrl(sheet)} width={width} height={height} clipPath={`url(#${id})`} />
    </svg>
  );
}
