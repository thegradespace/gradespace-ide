import { describe, expect, it } from "vite-plus/test";

import {
  filterSkills,
  formatDemoDate,
  groupSkillsByJob,
  installCommand,
  installSummary,
  needsInstallBeforeTry,
  OTHER_JOB,
  recreatePrompt,
  tryItPrompt,
} from "./skillsCatalogue";
import type { SkillPackSkillStatus } from "@t3tools/contracts/skillPacks";

const skill = (
  name: string,
  overrides: Partial<SkillPackSkillStatus> = {},
): SkillPackSkillStatus => ({
  name,
  description: `${name} description`,
  latestVersion: "abc",
  agents: [{ agent: "claude", state: "notInstalled", installedVersion: null }],
  ...overrides,
});

const qa = skill("gs-qa", {
  showcase: {
    job: "Ship",
    line: "Turn a change into tested, screenshotted proof",
    prompt: "Check the sign-up flow works.",
    related: ["gs-improve"],
    demo: {
      kind: "run",
      date: "2026-12-14",
      prompt: "Check the card on /about works.",
      steps: ["Started the site"],
      images: [{ url: "https://example.com/after.jpg", label: "After" }],
    },
  },
});
const flat = skill("illustration-flat", {
  showcase: {
    job: "Illustration",
    line: "Turn an idea into a flat illustration",
    prompt: "Draw a developer.",
    related: [],
    credit: {
      name: "Meng To",
      url: "https://github.com/mengto/skills",
      install: "npx skills add mengto/skills",
    },
    demo: { kind: "example", images: [{ url: "https://example.com/1.svg", label: "Broken link" }] },
  },
});
// A pack without catalogue fields (today's live manifest) and a skill no longer in the pack.
const plain = skill("gs-brief");
const removed = skill("old-skill", { latestVersion: null, description: "" });

describe("groupSkillsByJob", () => {
  it("follows the pack's job order and puts skills without a job last", () => {
    const groups = groupSkillsByJob([plain, flat, qa, removed], ["Ship", "Design", "Illustration"]);
    expect(groups.map((group) => group.job)).toEqual(["Ship", "Illustration", OTHER_JOB]);
    expect(groups.at(-1)?.skills.map((s) => s.name)).toEqual(["gs-brief", "old-skill"]);
  });

  it("still lists every skill when the pack has no catalogue at all", () => {
    const groups = groupSkillsByJob([plain, removed]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.skills).toHaveLength(2);
  });
});

describe("filterSkills", () => {
  const groups = groupSkillsByJob([qa, flat, plain], ["Ship", "Illustration"]);
  it("matches the line, the name and the job, every word", () => {
    expect(
      filterSkills(groups, "screenshotted").flatMap((g) => g.skills.map((s) => s.name)),
    ).toEqual(["gs-qa"]);
    expect(
      filterSkills(groups, "illustration flat").flatMap((g) => g.skills.map((s) => s.name)),
    ).toEqual(["illustration-flat"]);
    expect(filterSkills(groups, "  ")).toBe(groups);
    expect(filterSkills(groups, "nothing-like-this")).toEqual([]);
  });
});

describe("prompts", () => {
  it("starts Try it with the skill reference and the example prompt", () => {
    expect(tryItPrompt(groupSkillsByJob([qa])[0]!.skills[0]!)).toBe(
      "$gs-qa Check the sign-up flow works.",
    );
  });
  it("falls back to just the skill when there is no example", () => {
    expect(tryItPrompt(groupSkillsByJob([plain])[0]!.skills[0]!)).toBe("$gs-brief ");
  });
  it("recreates recorded runs only", () => {
    const [ship, illustration] = groupSkillsByJob([qa, flat], ["Ship", "Illustration"]);
    expect(recreatePrompt(ship!.skills[0]!)).toBe("$gs-qa Check the card on /about works.");
    expect(recreatePrompt(illustration!.skills[0]!)).toBeNull();
  });
});

describe("installCommand", () => {
  it("uses our repo for our skills and the author's for theirs", () => {
    const [ship, illustration] = groupSkillsByJob([qa, flat], ["Ship", "Illustration"]);
    expect(installCommand(ship!.skills[0]!)).toBe(
      "npx skills add thegradespace/skills --skill gs-qa",
    );
    expect(installCommand(illustration!.skills[0]!)).toBe(
      "npx skills add mengto/skills --skill illustration-flat",
    );
  });
});

describe("install state", () => {
  it("installs before Try it only when missing everywhere and still in the pack", () => {
    expect(needsInstallBeforeTry(qa)).toBe(true);
    expect(needsInstallBeforeTry(removed)).toBe(false);
    const installedForCodex = skill("x", {
      agents: [
        { agent: "claude", state: "notInstalled", installedVersion: null },
        { agent: "codex", state: "installed", installedVersion: "abc" },
      ],
    });
    expect(installSummary(installedForCodex)).toBe("installed");
    expect(needsInstallBeforeTry(installedForCodex)).toBe(false);
  });
});

describe("formatDemoDate", () => {
  it("writes the date out and leaves anything else alone", () => {
    expect(formatDemoDate("2026-12-14", "en-GB")).toBe("14 December 2026");
    expect(formatDemoDate("soon", "en-GB")).toBe("soon");
  });
});
