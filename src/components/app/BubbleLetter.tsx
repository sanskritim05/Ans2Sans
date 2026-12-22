import { useId } from "react";
import type { BookPiece } from "@/lib/types";

// Rounded centerlines leave room for the inflated edge on every side.
const glyphs: Record<string, string> = {
  A: "M20 82L44 23Q50 9 56 23L80 82M29 63H71",
  B: "M27 50H53C83 50 81 18 55 18H27V82H56C86 82 86 50 53 50",
  C: "M73 25C44 3 19 26 19 50S44 97 73 75",
  D: "M26 18V82H44C90 82 90 18 44 18Z",
  E: "M75 18H26V82H75M26 50H64",
  F: "M75 18H27V82M27 50H62",
  G: "M73 24C41 3 18 27 18 50S42 93 76 76V52H57",
  H: "M23 18V82M77 18V82M23 50H77",
  I: "M31 18H69M50 18V82M31 82H69",
  J: "M40 18H77M65 18V62C65 91 24 87 24 65",
  K: "M24 18V82M76 18L25 55M48 40L77 82",
  L: "M27 18V82H76",
  M: "M16 82L20 18L50 59L80 18L84 82",
  N: "M23 82V18L77 82V18",
  O: "M50 17C10 17 10 83 50 83S90 17 50 17Z",
  P: "M27 82V18H55C85 18 85 56 55 56H27",
  Q: "M49 17C9 17 9 81 49 81S89 17 49 17ZM60 63L80 84",
  R: "M26 82V18H55C84 18 84 54 55 54H26M50 54L77 82",
  S: "M73 24C53 9 21 18 25 37C29 54 74 44 76 65C78 83 42 91 22 75",
  T: "M19 18H81M50 20V82",
  U: "M23 18V56C23 92 77 92 77 56V18",
  V: "M20 18L46 79Q50 87 54 79L80 18",
  W: "M16 18L28 82L50 42L72 82L84 18",
  X: "M23 18L77 82M77 18L23 82",
  Y: "M21 18L50 53L79 18M50 53V82",
  Z: "M25 18H75L25 82H76",
  "0": "M50 17C14 17 14 83 50 83S86 17 50 17Z",
  "1": "M32 32L54 18V82M32 82H74",
  "2": "M25 34C29 9 78 11 74 37C72 52 33 62 24 82H77",
  "3": "M26 24C59 4 96 35 57 49C95 59 66 99 23 76M45 49H57",
  "4": "M60 82V18H53L19 60H80",
  "5": "M73 18H30L26 48C87 24 92 105 22 76",
  "6": "M69 20C24 4 5 84 51 84C84 84 84 43 52 43Q35 43 25 57",
  "7": "M23 18H77Q48 52 43 82",
  "8": "M50 49C18 49 18 16 50 16S82 49 50 49C13 49 13 84 50 84S87 49 50 49Z",
  "9": "M31 80C76 96 95 16 49 16C16 16 16 57 48 57Q65 57 75 43",
};

const finishes = {
  chrome: ["#252331", "#eef3ff", "#898597", "#fff", "#363340", "#c1c0ca", "#fff", "#545061"],
  wine: ["#570c29", "#ffcfdd", "#db436c", "#ff94ac", "#9b123e", "#ef5276", "#ffafbd", "#870f31"],
  blue: ["#102543", "#cbf2ff", "#3977b1", "#8fcaff", "#193567", "#5496da", "#b8e7ff", "#28477c"],
};

export function BubbleLetter({
  letter,
  ink = "chrome",
}: {
  letter: string;
  ink?: BookPiece["ink"];
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const colors = finishes[ink];
  const d = glyphs[letter];
  return (
    <svg
      className="block aspect-square w-full drop-shadow-sm"
      viewBox="0 0 100 100"
      aria-hidden="true"
      data-bubble={letter}
    >
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="36" y1="3" x2="61" y2="96">
          {colors.map((color, i) => (
            <stop
              key={i}
              offset={[0, 0.14, 0.31, 0.46, 0.52, 0.71, 0.86, 1][i]}
              stopColor={color}
            />
          ))}
        </linearGradient>
      </defs>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} stroke={colors[0]} strokeWidth="25" transform="translate(0 1)" />
        <path d={d} stroke={colors[1]} strokeWidth="23" />
        <path d={d} stroke={colors[4]} strokeWidth="21" transform="translate(0 1)" />
        <path d={d} stroke={`url(#${id})`} strokeWidth="19" transform="translate(-.7 -1)" />
        <path d={d} stroke="white" opacity=".32" strokeWidth="5" transform="translate(-3 -5)" />
        <path
          d={d}
          stroke="white"
          opacity=".87"
          strokeWidth="2.8"
          strokeDasharray="9 6 3 46"
          transform="translate(-3 -6)"
        />
      </g>
    </svg>
  );
}
