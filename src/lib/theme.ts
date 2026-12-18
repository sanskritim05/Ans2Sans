// Shared by Tailwind, SVG artwork and map markers.
const ink = "#352f27";
const paper = "#fffdf7";
const olive = "#5E5C2D";
const sage = "#999A57";
const orange = "#FC9C51";
const apricot = "#FEC67C";
const sand = "#EADFC6";
const slate = "#7A8EA1";
const mauve = "#A16A84";
const wine = "#72243A";

export const palette = {
  background: "#faf7ee",
  foreground: ink,
  card: paper,
  "card-foreground": ink,
  popover: paper,
  "popover-foreground": ink,
  primary: wine,
  "primary-strong": wine,
  "primary-foreground": paper,
  "primary-soft": "#f3e2e5",
  secondary: "#f2ebdb",
  "secondary-foreground": ink,
  sea: olive,
  "sea-strong": "#484823",
  "sea-soft": "#e9ead2",
  peach: "#fce1c5",
  lilac: "#eddee7",
  mint: "#dfe8eb",
  butter: apricot,
  muted: "#f2eddf",
  "muted-foreground": "#655d52",
  accent: sand,
  "accent-foreground": ink,
  destructive: "#982f30",
  "destructive-foreground": paper,
  border: "#dfd7c5",
  input: "#cfc5b0",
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
  sans: '"Nunito", ui-sans-serif, system-ui, sans-serif',
  display: '"Fraunces", Georgia, serif',
  script: '"Caveat", cursive',
};

export const shadows = {
  soft: "0 8px 22px -12px rgb(64 44 25 / 0.24)",
  lift: "0 20px 44px -18px rgb(64 44 25 / 0.27)",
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
