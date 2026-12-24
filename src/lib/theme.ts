// Shared by Tailwind, SVG artwork and map markers.
const ink = "#292e29";
const paper = "#fffefa";
const olive = "#54674e";
const sage = "#9ca98b";
const orange = "#FC9C51";
const apricot = "#FEC67C";
const sand = "#EADFC6";
const slate = "#7A8EA1";
const mauve = "#A16A84";
const wine = "#72243A";

export const palette = {
  background: "#f7f5ef",
  foreground: ink,
  card: paper,
  "card-foreground": ink,
  popover: paper,
  "popover-foreground": ink,
  primary: wine,
  "primary-strong": wine,
  "primary-foreground": paper,
  "primary-soft": "#f3e2e5",
  secondary: "#efede5",
  "secondary-foreground": ink,
  sea: olive,
  "sea-strong": "#344a39",
  "sea-soft": "#e5ece0",
  peach: "#fce1c5",
  lilac: "#eddee7",
  mint: "#dfe8eb",
  butter: apricot,
  muted: "#eeece4",
  "muted-foreground": "#676e64",
  accent: sand,
  "accent-foreground": ink,
  destructive: "#982f30",
  "destructive-foreground": paper,
  border: "#e3e2d8",
  input: "#d3d4ca",
  ring: wine,
  overlay: "#28241d",
  "on-photo": paper,
  "chart-1": wine,
  "chart-2": olive,
  "chart-3": slate,
  "chart-4": orange,
  "chart-5": mauve,
  "chart-6": sage,
  sage,
  orange,
  sand,
  slate,
  mauve,
} as const;

export type PaletteColor = keyof typeof palette;

export const fonts = {
  sans: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
  display: '"Fraunces", Georgia, serif',
  script: '"Caveat", cursive',
};

export const shadows = {
  soft: "0 2px 4px rgb(31 45 34 / 0.04), 0 10px 28px -18px rgb(31 45 34 / 0.25)",
  lift: "0 18px 42px -17px rgb(31 45 34 / 0.28)",
};

/** Rounded corners, all based on a soft 0.8rem. */
export const radii = {
  sm: "calc(0.8rem - 4px)",
  md: "calc(0.8rem - 2px)",
  lg: "0.8rem",
  xl: "calc(0.8rem + 4px)",
  "2xl": "calc(0.8rem + 8px)",
  "3xl": "calc(0.8rem + 14px)",
};
