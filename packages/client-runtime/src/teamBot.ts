import type { TeamCharacter, TeamMood, TeamOutfit, TeamTopper } from "./team.ts";

/**
 * The team's characters as SVG text, drawn once for every client: web puts it in the page,
 * the phone apps hand it to their SVG views. Classes are hooks for web's animations.
 */
const VISOR = "#120F33";

const TOPPERS: Readonly<Record<TeamTopper, (shade: string) => string>> = {
  phones: (shade) =>
    `<path d="M12 42C12 -2 88 -2 88 42" fill="none" stroke="${shade}" stroke-width="6"/><rect x="3" y="34" width="13" height="26" rx="6.5" fill="${shade}"/><rect x="84" y="34" width="13" height="26" rx="6.5" fill="${shade}"/>`,
  cap: (shade) =>
    `<path d="M14 30C16 6 84 6 86 30Z" fill="${shade}"/><path d="M60 24h36a4 4 0 0 1 0 8H60z" fill="${shade}"/>`,
  bun: (shade) =>
    `<circle cx="50" cy="4" r="12" fill="${shade}"/><path d="M34 14h32" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="4" stroke-linecap="round"/>`,
  beanie: (shade) =>
    `<path d="M15 28C16 0 84 0 85 28Z" fill="${shade}"/><rect x="11" y="22" width="78" height="11" rx="5.5" fill="#FFFFFF" fill-opacity="0.85"/><circle cx="50" cy="1" r="6" fill="${shade}"/>`,
  sprout: (shade) =>
    `<path d="M50 14V2" stroke="${shade}" stroke-width="4" stroke-linecap="round"/><path d="M50 4C42 -8 30 -6 28 -4c4 8 14 11 22 8zM50 4C58 -8 70 -6 72 -4c-4 8 -14 11 -22 8z" fill="${shade}"/>`,
  scarf: (shade) =>
    `<path d="M10 46C6 4 94 4 90 46L86 40C82 18 18 18 14 40Z" fill="${shade}"/><path d="M22 74h56l-6 12H28z" fill="${shade}"/>`,
};

const FACES: Readonly<Record<TeamMood, string>> = {
  working: `<path d="M35 34l11 9.5l-11 9.5" fill="none" stroke="#A6A1FF" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><rect class="team-cursor" x="53" y="48" width="15" height="6" rx="2" fill="#FFFFFF"/>`,
  ask: `<ellipse cx="38" cy="43" rx="5" ry="7" fill="#FFFFFF"/><ellipse cx="62" cy="43" rx="5" ry="7" fill="#FFFFFF"/>`,
  waiting: `<path d="M32 43h12M56 43h12" stroke="#A6A1FF" stroke-width="5.5" stroke-linecap="round"/>`,
  done: `<path d="M31 47c3 -8 11 -8 14 0M55 47c3 -8 11 -8 14 0" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/>`,
  failed: `<path d="M33 38l9 9M42 38l-9 9M58 38l9 9M67 38l-9 9" stroke="#FFB4A6" stroke-width="5" stroke-linecap="round"/>`,
};

export interface TeamBotDrawing {
  readonly width: number;
  readonly height: number;
  readonly viewBox: string;
  /** What goes inside the `<svg>` element. */
  readonly content: string;
}

export function drawTeamBot(input: {
  readonly character: Pick<TeamCharacter, "body" | "shade" | "topper">;
  readonly outfit: TeamOutfit;
  readonly mood: TeamMood;
  /** False behind a desk or a ledge, which hides them. */
  readonly legs: boolean;
}): TeamBotDrawing {
  const { body, shade, topper } = input.character;
  const height = input.legs ? 158 : 112;
  const legs = input.legs
    ? `<path d="M38 112v22M62 112v22" stroke="${shade}" stroke-width="13" stroke-linecap="round"/>`
    : "";
  const rightArm =
    input.mood === "ask"
      ? `<g class="team-wave"><path d="M78 92C98 84 100 66 98 58" fill="none" stroke="${body}" stroke-width="13" stroke-linecap="round"/></g>`
      : `<path d="M77 90c8 6 10 14 9 24" fill="none" stroke="${shade}" stroke-width="12" stroke-linecap="round"/>`;
  return {
    width: 112,
    height,
    viewBox: `-6 -14 112 ${height}`,
    content: `${legs}${rightArm}<path d="M23 90c-8 6 -10 14 -9 24" fill="none" stroke="${shade}" stroke-width="12" stroke-linecap="round"/><path d="M26 122V88c0 -10 48 -10 48 0v34a6 6 0 0 1 -6 6H32a6 6 0 0 1 -6 -6z" fill="${body}"/><g class="team-head"><rect x="10" y="10" width="80" height="68" rx="30" fill="${body}"/>${TOPPERS[topper](shade)}<rect x="20" y="25" width="60" height="37" rx="17" fill="${VISOR}"/>${FACES[input.mood]}</g>`,
  };
}

/** A whole SVG document, for clients that draw from text. */
export function teamBotSvg(input: Parameters<typeof drawTeamBot>[0]): string {
  const { width, height, viewBox, content } = drawTeamBot(input);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox}">${content}</svg>`;
}
