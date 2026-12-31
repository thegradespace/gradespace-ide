import type { TeamMood, TeamOutfit, TeamPortrait } from "../team.ts";

/**
 * The wardrobe every set of characters shares: which garment a character owns for each
 * outfit, and its cloth. A name always picks the same garments, whoever it is drawn as.
 */
const WORK_STYLES = ["apron", "overshirt", "vest", "smock"] as const;
const FORMAL_STYLES = ["tuxedo", "waistcoat", "mandarin", "drape", "gown"] as const;
const CASUAL_STYLES = ["hoodie", "knit", "dungarees", "cardigan"] as const;

type FormalStyle = (typeof FORMAL_STYLES)[number];
export type TeamGarment =
  | (typeof WORK_STYLES)[number]
  | FormalStyle
  | (typeof CASUAL_STYLES)[number];

export interface TeamCloth {
  readonly main: string;
  readonly trim: string;
  /** The light edge that keeps dark cloth visible on a dark page. */
  readonly rim: string;
  /** The shirt, blouse or lining worn with it. */
  readonly light: string;
}

export interface TeamSketch extends TeamPortrait {
  /** False behind a desk or a ledge, which hides them. */
  readonly legs: boolean;
  /** Leaves out everything below the chin. */
  readonly headOnly?: boolean;
  /** Starts the ids of this picture's gradients, which must be unique in a web page. */
  readonly id: string;
}

function hashName(name: string): number {
  let hash = 2166136261;
  for (let index = 0; index < name.length; index += 1) {
    hash = Math.imul(hash ^ name.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

/** Blends two `#rrggbb` colours; 0 is the first, 1 the second. */
export function mix(from: string, to: string, amount: number): string {
  const channel = (hex: string, at: number) => Number.parseInt(hex.slice(at, at + 2), 16);
  return `#${[1, 3, 5]
    .map((at) => {
      const start = channel(from, at);
      return Math.round(start + (channel(to, at) - start) * amount)
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
}

function formalCloth(style: FormalStyle, variantIdx: number): TeamCloth {
  switch (style) {
    case "tuxedo":
      return variantIdx % 2 === 0
        ? { main: "#253A62", trim: "#4667A1", rim: "#8AA9E0", light: "#F7F5F0" } // midnight blue
        : { main: "#343C4F", trim: "#54617E", rim: "#96A5C4", light: "#F7F5F0" }; // slate charcoal
    case "waistcoat":
      return variantIdx % 2 === 0
        ? { main: "#682B40", trim: "#91435E", rim: "#CA7D97", light: "#F8F6F1" } // burgundy
        : { main: "#205246", trim: "#397E6D", rim: "#76BCA9", light: "#F8F6F1" }; // bottle green
    case "mandarin":
      return variantIdx % 3 === 0
        ? { main: "#EFE8DC", trim: "#D8CEBC", rim: "#FFFFFF", light: "#2A344D" } // ivory silk
        : variantIdx % 3 === 1
          ? { main: "#2E364D", trim: "#4D5A7E", rim: "#8C9BC4", light: "#F2ECE1" } // charcoal-indigo
          : { main: "#253A62", trim: "#4667A1", rim: "#8AA9E0", light: "#F2ECE1" }; // midnight blue
    case "drape":
      return variantIdx % 2 === 0
        ? { main: "#6D2A40", trim: "#984460", rim: "#D2869E", light: "#F2ECE0" } // ivory + burgundy stole
        : { main: "#263E68", trim: "#4669A6", rim: "#89ACE3", light: "#F2ECE0" }; // ivory + midnight blue stole
    case "gown":
    default:
      return variantIdx % 3 === 0
        ? { main: "#66283D", trim: "#934560", rim: "#CC809B", light: "#F4EEE5" } // burgundy
        : variantIdx % 3 === 1
          ? { main: "#225045", trim: "#3C7D6D", rim: "#7AC0AE", light: "#F4EEE5" } // bottle green
          : { main: "#343C4F", trim: "#54617E", rim: "#96A5C4", light: "#F4EEE5" }; // charcoal satin
  }
}

const WORK_PALETTES: ReadonlyArray<TeamCloth> = [
  { main: "#3A5575", trim: "#5A7CA6", rim: "#91B0D4", light: "#F5F2EA" }, // blueprint denim
  { main: "#415E4D", trim: "#628671", rim: "#8FB39E", light: "#F6F3EB" }, // field olive
  { main: "#574D68", trim: "#7B6E91", rim: "#A699BC", light: "#F6F3EC" }, // slate plum
  { main: "#705840", trim: "#94775A", rim: "#BCA084", light: "#F7F3EB" }, // saddle canvas
];

const CASUAL_PALETTES: ReadonlyArray<TeamCloth> = [
  { main: "#3F5B70", trim: "#5E819B", rim: "#90B0C7", light: "#F6F3EC" }, // washed slate
  { main: "#754842", trim: "#9B665F", rim: "#C4928B", light: "#F8F3EB" }, // rust cotton
  { main: "#426356", trim: "#648B7C", rim: "#91B8A8", light: "#F6F3EC" }, // pine jersey
  { main: "#584F6E", trim: "#796F94", rim: "#A69DC2", light: "#F7F4ED" }, // heather plum
];

function pick<T>(items: ReadonlyArray<T>, seed: number): T {
  return items[seed % items.length]!;
}

/** What this character puts on for an outfit. */
export function garmentOf(
  name: string,
  outfit: TeamOutfit,
): { readonly style: TeamGarment; readonly pal: TeamCloth } {
  const hash = hashName(name);
  if (outfit === "formal") {
    const style = pick(FORMAL_STYLES, hash);
    return { style, pal: formalCloth(style, ((hash >>> 5) ^ (hash >>> 11)) >>> 0) };
  }
  return outfit === "casual"
    ? { style: pick(CASUAL_STYLES, hash), pal: pick(CASUAL_PALETTES, hash >>> 3) }
    : { style: pick(WORK_STYLES, hash), pal: pick(WORK_PALETTES, hash >>> 3) };
}

export function sleeveColor(outfit: TeamOutfit, style: TeamGarment, pal: TeamCloth): string {
  if (outfit === "formal" && style === "waistcoat") return "#F7F5F0";
  const showsShirt =
    style === "apron" || style === "vest" || style === "drape" || style === "dungarees";
  return showsShirt ? pal.light : pal.main;
}

/** Arms that hang or wave are drawn behind the clothes, folded ones in front. */
export function armsBehind(mood: TeamMood): boolean {
  return mood === "waiting" || mood === "ask" || mood === "done";
}
