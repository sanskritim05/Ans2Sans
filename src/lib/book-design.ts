import type { BookDesign, BookPiece } from "./types";

export const art = [
  "Gingham heart",
  "Chrome star",
  "Blue heart",
  "Stitched star",
  "Velvet bow",
  "Wax seal",
  "Butterfly",
  "Hibiscus",
  "Gingham note",
  "Blue paper",
  "Newsprint heart",
  "Envelope",
  "Camera",
  "Record",
  "Teddy bears",
  "Cats",
  "Silver bow",
  "Balloon dog",
  "Saturn",
  "Glitter star",
  "Lucky ticket",
  "Heart stamp",
  "Cassette",
  "Clipped note",
  "Checked corner",
  "Newspaper",
  "Balloons",
  "Tape",
  "Dogs",
  "Piglets",
  "Monkeys",
  "Penguins",
];

export const templates = {
  "Cherry picnic": ["gingham", 24, 4, 0],
  "Blue skies": ["blue", 9, 6, 2],
  Mixtape: ["film", 25, 1, 22],
  Postcard: ["plain", 10, 21, 11],
  "Love letters": ["lace", 11, 4, 5],
  "Side A": ["vinyl", 20, 3, 0],
  "Midnight disco": ["noir", 22, 1, 18],
  "Lucky night": ["checkers", 3, 1, 20],
  "Sepia days": ["cocoa", 25, 6, 7],
  "Side B": ["merlot", 21, 4, 19],
} as const;
export type Template = keyof typeof templates;
export const templateNames = Object.keys(templates) as Template[];

export function sticker(
  index: number,
  id: string,
  x = 50,
  y = 45,
  size = 20,
  angle = 0,
): BookPiece {
  return { id, name: art[index]!, src: `/scrapbook/${index}.png`, x, y, size, angle };
}

export function template(name: Template, cover: boolean): BookDesign {
  const [frame, corner, top, bottom] = templates[name];
  const paper = sticker(corner, "corner", 10, 90, 22);
  if (paperCorner(paper)) paper.fitCorner = true;
  if (!paper.fitCorner) Object.assign(paper, { x: 13, y: 89, size: 19, angle: -12 });
  return {
    frame,
    pieces: [
      paper,
      sticker(top, "top", cover ? 74 : 90, cover ? 13 : 9, cover ? 18 : 13, 10),
      sticker(bottom, "bottom", cover ? 27 : 88, cover ? 49 : 89, 14, -14),
    ],
  };
}

export function position(value: number) {
  return Math.min(97, Math.max(3, value));
}

// Insets to the opaque edges, including object-contain padding in the square
// sticker box. A small overlap lets the page clip the uneven paper edges.
const paperEdges: Record<string, { left: number; bottom: number; flip: boolean }> = {
  "/scrapbook/24.png": { left: 12, bottom: 14, flip: false },
  "/scrapbook/25.png": { left: 13, bottom: 14, flip: false },
  "/scrapbook/9.png": { left: 8, bottom: 16, flip: true },
};

export function paperCorner(piece: BookPiece) {
  return paperEdges[piece.src ?? ""];
}

export function pieceStyle(piece: BookPiece) {
  const paper = paperCorner(piece);
  // Existing templates saved the default corner at 10%, 90%. Honor pieces
  // that were dragged away from that position before corner fitting existed.
  const fit = piece.fitCorner ?? (piece.id === "corner" && piece.x === 10 && piece.y === 90);
  const width = piece.size + "%";
  if (paper && fit) {
    return {
      width,
      left: 0,
      bottom: 0,
      transform: `translate(-${paper.left}%,${paper.bottom}%) rotate(${piece.angle}deg)`,
    };
  }
  return {
    width,
    left: piece.x + "%",
    top: piece.y + "%",
    transform: `translate(-50%,-50%) rotate(${piece.angle}deg)`,
  };
}
