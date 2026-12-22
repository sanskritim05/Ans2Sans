import type { Clipping } from "./book-clippings";
import type { BookDesign, BookPiece } from "./types";

// Saved books refer to the original PNG number or sheet key. Resolve display
// names at render time so older books get the same labels as the picker.
const art = [
  "Red gingham heart",
  "Chrome star",
  "Blue balloon heart",
  "Red stitched star",
  "Velvet ribbon bow",
  "Heart wax seal",
  "Butterfly",
  "Pink hibiscus",
  "Gingham notepad",
  "Blue gingham corner",
  "Newsprint heart",
  "Love letter",
  "Digital camera",
  "Vinyl record",
  "Teddy bear hug",
  "Cat duo",
  "Silver ribbon bow",
  "Chrome balloon dog",
  "Silver Saturn",
  "Red glitter star",
  "Lucky ticket",
  "Heart postage stamp",
  "Cassette tape",
  "Binder clip note",
  "Red gingham corner",
  "Newsprint corner",
  "Heart balloons",
  "Crossed paper tape",
  "Dog duo",
  "Piglet pair",
  "Monkey duo",
  "Penguin pair",
];

const labels: Partial<Record<Clipping, string>> = {
  "Memories heading": "Memories cutout",
  "Chess queen": "Black chess queen",
  "Memory ticket": "Memories ticket",
  "Little bear": "Vintage teddy",
  "Retro cassette": "Retro mixtape",
  "Red star": "Red striped star",
  "Vintage flower": "Burgundy hibiscus",
  "Rose sprig": "Dried roses",
  "Good times": "Good times tickets",
  "Pink citrus": "Grapefruit slices",
  "Love note": "Love note cutout",
  Pushpin: "Red pushpin",
  "Pink butterfly paper": "Butterfly paper",
  "Painted sea": "Ocean paper",
  "Koi pond": "Painted koi",
  "Blossom paper": "Cherry blossom paper",
  "Crescent sky": "Crescent moon",
  "Star whale": "Starry whale",
  Galaxy: "Spiral galaxy",
  "Moon seal": "Moon wax seal",
  Starfish: "Pearl starfish",
  "Spiral shell": "Nautilus shell",
  "Lily pads": "Water lily pond",
  "Water lily": "Lavender water lily",
  "Painted bridge": "Garden footbridge",
  "City cab": "Yellow taxi",
  "NYC plate": "NYC license plate",
  "New York skyline": "NYC skyline sketch",
  Manhattan: "Manhattan skyline",
  "Movie slate": "Film clapperboard",
  "Mirror ball": "Disco ball",
  Liberty: "Statue of Liberty",
  "Empire State": "Empire State Building",
  "Metro card": "NYC MetroCard",
  Broadway: "Broadway street signs",
  "Central Park": "Central Park sign",
  "Big Apple": "New York apple",
  "Brooklyn Bridge": "Brooklyn Bridge postcard",
  "New York pizza": "NYC pizza slice",
  "Boarding pass": "JFK boarding pass",
  "Liberty stamp": "Liberty postmark",
};

export function stickerName(index: number | Clipping) {
  return typeof index === "number" ? art[index]! : (labels[index] ?? index);
}

export const finishes = { chrome: "Silver chrome", wine: "Cherry red", blue: "Ocean blue" };
export function pieceName(piece: BookPiece) {
  if (piece.clipping) return stickerName(piece.clipping);
  if (piece.letter)
    return `${finishes[piece.ink ?? "chrome"]} ${/^[0-9]$/.test(piece.letter) ? "number" : "letter"} ${piece.letter}`;
  const png = piece.src?.match(/^\/scrapbook\/(\d+)\.png$/);
  return (png && art[Number(png[1])]) || piece.name;
}

const classic = {
  "Cherry gingham": ["gingham", 24, 4, 0],
  "Blue camera roll": ["blue", 9, 6, 2],
  "Film negatives": ["film", 25, 1, 22],
  "Vintage postcard": ["plain", 10, 21, 11],
  "Lace & love letters": ["lace", 11, 4, 5],
  "Vinyl & cream": ["vinyl", 20, 3, 0],
  "Midnight disco": ["noir", 22, 1, 18],
  "Lucky checkers": ["checkers", 3, 1, 20],
  "Sepia snapshots": ["cocoa", 25, 6, 7],
  "Vinyl & burgundy": ["merlot", 21, 4, 19],
} as const;
export const defaultTemplates = Object.keys(classic) as (keyof typeof classic)[];
const additions = {
  "Memory box": ["archive", "Chess queen", "Memories heading", "Memory ticket"],
  "Honey film roll": ["honey", "Little bear", "Memory ticket", "Vintage flower"],
  "Cherry soda": ["soda", "Retro cassette", "Red star", "Mirror ball"],
  "Rose gingham": ["heirloom", "Rose sprig", "Vintage flower", 4],
  "Pink lemonade": ["citrus", "Pink citrus", "Good times", "Pushpin"],
  "Painted coast": ["coast", "Spiral shell", "Starfish", "Water lily"],
  "Written in the stars": ["cosmos", "Star whale", "Crescent sky", "Shooting star"],
  "Lily pond": ["pond", "Lily pads", "Pink lotus", "Water lily"],
  "Monet’s garden": ["garden", "Water lily", "Vintage flower", "Lily pads"],
  "Yellow cab": ["cab", "Boarding pass", "Liberty stamp", "Big Apple"],
  "Liberty & disco": ["liberty", "Metro card", "Broadway", "City cab"],
  "Broadway nights": ["broadway", "New York pizza", "Broadway", "Movie slate"],
} as const satisfies Record<string, readonly [BookDesign["frame"], ...Array<number | Clipping>]>;
export const templates = { ...classic, ...additions };
export type Template = keyof typeof templates;
export const templateNames = Object.keys(templates) as Template[];

export function sticker(
  index: number | Clipping,
  id: string,
  x = 50,
  y = 45,
  size = 20,
  angle = 0,
): BookPiece {
  if (typeof index === "string")
    return { id, name: stickerName(index), clipping: index, x, y, size, angle };
  return { id, name: stickerName(index), src: `/scrapbook/${index}.png`, x, y, size, angle };
}

export function template(name: Template, cover: boolean): BookDesign {
  const [frame, corner, top, bottom] = templates[name];
  const paper = sticker(corner, "corner", 10, 90, 22);
  if (paperCorner(paper)) paper.fitCorner = true;
  if (!paper.fitCorner) Object.assign(paper, { x: 13, y: 89, size: 19, angle: -12 });
  if (name in additions) {
    const heading = frame === "archive" && cover;
    const wide = frame === "cab" || frame === "honey" || frame === "archive";
    return {
      frame,
      pieces: [
        { ...paper, x: 14, y: 89, size: 22, angle: -7 },
        sticker(
          top,
          "top",
          heading ? 50 : cover ? 82 : 86,
          heading ? 9 : 11,
          heading ? 60 : wide ? 24 : 19,
          heading ? 0 : 8,
        ),
        sticker(bottom, "bottom", cover ? 17 : 88, cover ? 51 : 90, 18, -9),
      ],
    };
  }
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
