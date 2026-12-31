import type { Msg } from "gt-i18n";
import { msg } from "gt-i18n";

import {
  isDrawnTeamLook,
  TEAM_CHARACTERS,
  type TeamMember,
  type TeamMood,
  teamLookOf,
  teamOutfitOf,
  type TeamWardrobe,
} from "./team.ts";
import { teamBotSvg, teamHeadSvg } from "./teamBot.ts";

/** How the lock screen notification shows the team. */
export const TEAM_ACTIVITY_DESIGNS = ["speaker", "faces", "edge", "text"] as const;
export type TeamActivityDesign = (typeof TEAM_ACTIVITY_DESIGNS)[number];

export const TEAM_ACTIVITY_LABELS: Readonly<Record<TeamActivityDesign, string | Msg>> = {
  speaker: msg("One agent speaks"),
  faces: msg("Faces in the list"),
  edge: msg("The team on the edge"),
  text: msg({ context: "agents shown without characters" })`Plain text`,
};

export function teamActivityDesignOf(value: string | undefined): TeamActivityDesign {
  return TEAM_ACTIVITY_DESIGNS.find((design) => design === value) ?? "speaker";
}

/** Plain text characters leave nothing to draw, whichever design is chosen. */
export function shownTeamActivityDesign(
  design: string | undefined,
  wardrobe: TeamWardrobe,
): TeamActivityDesign {
  return isDrawnTeamLook(teamLookOf(wardrobe.teamLook)) ? teamActivityDesignOf(design) : "text";
}

/** What the notification needs besides the agents, which it gets from a push while the app sleeps. */
export interface TeamActivityConfig {
  readonly design: TeamActivityDesign;
  /** Folder of the drawn pictures, without a trailing slash. */
  readonly pictures: string;
  /** Characters the app has already given out, by `environmentId:threadId`. */
  readonly cast: Readonly<Record<string, number>>;
  readonly characters: number;
}

export interface TeamActivityPicture {
  readonly name: string;
  readonly svg: string;
  readonly width: number;
}

const MOODS: ReadonlyArray<TeamMood> = ["working", "ask", "waiting", "done", "failed"];
/** Raise this when the drawings change, so phones draw their pictures again. */
const DRAWINGS_VERSION = 1;
// Three pixels per point of the largest size each is shown at.
const HEAD_PIXELS = 96;
const BUST_PIXELS = 348;

const picturesOf: Readonly<Record<TeamActivityDesign, ReadonlyArray<"head" | "bust">>> = {
  speaker: ["head", "bust"],
  faces: ["head"],
  edge: ["head", "bust"],
  text: [],
};

/** Every picture a push could ask for: any character, in its own clothes, in every mood. */
export function teamActivityPictures(
  design: TeamActivityDesign,
  wardrobe: TeamWardrobe,
): ReadonlyArray<TeamActivityPicture> {
  const look = teamLookOf(wardrobe.teamLook);
  if (!isDrawnTeamLook(look)) return [];
  return picturesOf[design].flatMap((kind) =>
    TEAM_CHARACTERS.flatMap((character, index) =>
      MOODS.map((mood) => {
        const input = { look, character, mood, outfit: teamOutfitOf(wardrobe, character.name) };
        return {
          name: `${kind}-${index}-${mood}.png`,
          svg: kind === "head" ? teamHeadSvg(input) : teamBotSvg({ ...input, legs: false }),
          width: kind === "head" ? HEAD_PIXELS : BUST_PIXELS,
        };
      }),
    ),
  );
}

/** Names the folder for one set of pictures. The same clothes always give the same name. */
export function teamActivityPictureSet(design: TeamActivityDesign, wardrobe: TeamWardrobe): string {
  const outfits = TEAM_CHARACTERS.map((character) => teamOutfitOf(wardrobe, character.name)[0]);
  const kinds = picturesOf[design].length === 1 ? "heads" : "all";
  return [`v${DRAWINGS_VERSION}`, teamLookOf(wardrobe.teamLook), kinds, outfits.join("")].join("-");
}

export function teamActivityCast(
  members: ReadonlyArray<TeamMember>,
): Readonly<Record<string, number>> {
  return Object.fromEntries(
    members.map((member) => [
      member.key,
      TEAM_CHARACTERS.findIndex((character) => character.name === member.character.name),
    ]),
  );
}
