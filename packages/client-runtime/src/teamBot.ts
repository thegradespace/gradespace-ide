import type { DrawnTeamLook, TeamPortrait } from "./team.ts";
import { drawCritter } from "./teamLooks/critters.ts";
import { drawFigurine } from "./teamLooks/figurines.ts";
import { drawInstrument } from "./teamLooks/instruments.ts";
import type { TeamSketch } from "./teamLooks/wardrobe.ts";

/**
 * The team's characters as SVG text, drawn once for every client: web puts it in the page,
 * the phone apps hand it to their SVG views. Classes are hooks for web's animations.
 */
const DRAWINGS: Readonly<Record<DrawnTeamLook, (sketch: TeamSketch) => string>> = {
  instruments: drawInstrument,
  figurines: drawFigurine,
  critters: drawCritter,
};

export interface TeamBotDrawing {
  readonly width: number;
  readonly height: number;
  readonly viewBox: string;
  /** What goes inside the `<svg>` element. */
  readonly content: string;
}

export interface TeamBotInput extends TeamPortrait {
  readonly look: DrawnTeamLook;
  /** False behind a desk or a ledge, which hides them. */
  readonly legs: boolean;
  /** Needed where several pictures share one document, as on web. */
  readonly id?: string;
}

export function teamBotSize(legs: boolean) {
  return { width: 112, height: legs ? 158 : 112 };
}

export function drawTeamBot(input: TeamBotInput): TeamBotDrawing {
  const { width, height } = teamBotSize(input.legs);
  return {
    width,
    height,
    viewBox: `-6 -14 ${width} ${height}`,
    content: DRAWINGS[input.look]({ ...input, id: input.id ?? "bot" }),
  };
}

// One shape for every look, so whoever shows a head needs only its width.
const HEAD_VIEW_BOXES: Readonly<Record<DrawnTeamLook, string>> = {
  instruments: "9 -13 82 72",
  figurines: "12 -12 76 66.7",
  critters: "6 -5 88 77.3",
};

/** Just the head, for places too small for the clothes to show. */
export function teamHeadSvg(input: TeamPortrait & { readonly look: DrawnTeamLook }): string {
  const content = DRAWINGS[input.look]({ ...input, id: "bot", legs: false, headOnly: true });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="82" height="72" viewBox="${HEAD_VIEW_BOXES[input.look]}">${content}</svg>`;
}

/** A whole SVG document, for clients that draw from text. */
export function teamBotSvg(input: TeamBotInput): string {
  const { width, height, viewBox, content } = drawTeamBot(input);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox}">${content}</svg>`;
}
