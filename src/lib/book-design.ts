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
  return {
    frame,
    pieces: [
      sticker(corner, "corner", 10, 90, 22),
      sticker(top, "top", cover ? 65 : 91, 10, 13, 10),
      sticker(bottom, "bottom", cover ? 33 : 90, cover ? 48 : 89, 14, -14),
    ],
  };
}

export function position(value: number) {
  return Math.min(97, Math.max(3, value));
}
