import { describe, expect, it } from "vite-plus/test";

import { DEFAULT_TEAM_WARDROBE, dressTeamMember } from "./team.ts";
import {
  shownTeamActivityDesign,
  teamActivityDesignOf,
  teamActivityPictures,
  teamActivityPictureSet,
} from "./teamActivity.ts";

describe("lock screen notification", () => {
  it("shows text to anyone who turned the characters off", () => {
    const plain = { ...DEFAULT_TEAM_WARDROBE, teamLook: "text" };
    expect(shownTeamActivityDesign("edge", plain)).toBe("text");
    expect(teamActivityPictures("speaker", plain)).toEqual([]);
    expect(shownTeamActivityDesign(undefined, DEFAULT_TEAM_WARDROBE)).toBe("speaker");
    expect(teamActivityDesignOf("a newer design")).toBe("speaker");
  });

  it("draws new pictures when one agent changes clothes", () => {
    const own = {
      ...DEFAULT_TEAM_WARDROBE,
      ...dressTeamMember(DEFAULT_TEAM_WARDROBE, "Milo", "formal"),
    };
    expect(teamActivityPictureSet("speaker", own)).not.toBe(
      teamActivityPictureSet("speaker", DEFAULT_TEAM_WARDROBE),
    );
    const before = teamActivityPictures("speaker", DEFAULT_TEAM_WARDROBE);
    const after = teamActivityPictures("speaker", own);
    const changed = after.filter((picture, index) => picture.svg !== before[index]!.svg);
    expect(new Set(changed.map((picture) => picture.name.split("-")[1]))).toEqual(new Set(["1"]));
  });
});
