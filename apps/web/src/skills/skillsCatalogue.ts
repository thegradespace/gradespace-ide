import type { SkillPackShowcase, SkillPackSkillStatus } from "@t3tools/contracts/skillPacks";

/** Skills in a pack without catalogue details, or installed but no longer in the pack. */
export const OTHER_JOB = "Other";

/** Gradespace's own skills install from this public repo in agents outside the app. */
const OUR_SKILLS_REPO = "thegradespace/skills";

export type CatalogueSkill = SkillPackSkillStatus & { readonly showcase: SkillPackShowcase | null };

export type CatalogueJob = { readonly job: string; readonly skills: ReadonlyArray<CatalogueSkill> };

const asCatalogueSkill = (skill: SkillPackSkillStatus): CatalogueSkill => ({
  ...skill,
  showcase: skill.showcase ?? null,
});

/** Skills grouped by job, in the pack's job order, with "Other" last. Empty jobs are left out. */
export function groupSkillsByJob(
  skills: ReadonlyArray<SkillPackSkillStatus>,
  jobOrder: ReadonlyArray<string> = [],
): ReadonlyArray<CatalogueJob> {
  const groups = new Map<string, CatalogueSkill[]>();
  for (const job of jobOrder) groups.set(job, []);
  for (const skill of skills.map(asCatalogueSkill)) {
    const job = skill.showcase?.job ?? OTHER_JOB;
    const group = groups.get(job);
    if (group) group.push(skill);
    else groups.set(job, [skill]);
  }
  const other = groups.get(OTHER_JOB);
  groups.delete(OTHER_JOB);
  if (other) groups.set(OTHER_JOB, other);
  return [...groups].flatMap(([job, list]) => (list.length > 0 ? [{ job, skills: list }] : []));
}

/** Case-insensitive match on the name, the "Turn X into Y" line and the description. */
export function filterSkills(
  jobs: ReadonlyArray<CatalogueJob>,
  query: string,
): ReadonlyArray<CatalogueJob> {
  const words = query.toLowerCase().split(/\s+/u).filter(Boolean);
  if (words.length === 0) return jobs;
  return jobs.flatMap((group) => {
    const skills = group.skills.filter((skill) => {
      const haystack = [skill.name, skill.showcase?.line ?? "", skill.description, group.job]
        .join(" ")
        .toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
    return skills.length > 0 ? [{ job: group.job, skills }] : [];
  });
}

/** The composer text for Try it: the skill as a `$name` reference, then the example prompt. */
function skillPrompt(skill: Pick<CatalogueSkill, "name">, prompt: string): string {
  const text = prompt.trim();
  return text.length > 0 ? `$${skill.name} ${text}` : `$${skill.name} `;
}

/** The prompt Try it uses: the catalogue's example, or just the skill when there is none. */
export function tryItPrompt(skill: CatalogueSkill): string {
  return skillPrompt(skill, skill.showcase?.prompt ?? "");
}

/** The prompt Recreate this run uses, or null when the demo isn't a recorded run. */
export function recreatePrompt(skill: CatalogueSkill): string | null {
  const demo = skill.showcase?.demo;
  return demo?.kind === "run" && demo.prompt ? skillPrompt(skill, demo.prompt) : null;
}

/** The command that adds the skill to Claude Code, Codex or another agent. */
export function installCommand(skill: CatalogueSkill): string {
  const source = skill.showcase?.credit?.install ?? `npx skills add ${OUR_SKILLS_REPO}`;
  return `${source} --skill ${skill.name}`;
}

export type SkillInstallSummary = "installed" | "updateAvailable" | "notInstalled" | "outsideApp";

/** One state across the agents on this machine; installed anywhere counts as installed. */
export function installSummary(skill: SkillPackSkillStatus): SkillInstallSummary {
  const states = skill.agents.map((agent) => agent.state);
  if (states.includes("updateAvailable")) return "updateAvailable";
  if (states.includes("installed")) return "installed";
  if (states.includes("outsideApp")) return "outsideApp";
  return "notInstalled";
}

/** Try it installs first only when the skill is missing everywhere and the pack has it. */
export function needsInstallBeforeTry(skill: SkillPackSkillStatus): boolean {
  return installSummary(skill) === "notInstalled" && skill.latestVersion !== null;
}

/** "14 December 2026" for a YYYY-MM-DD date; the input unchanged if it isn't one. */
export function formatDemoDate(date: string, locale?: string): string {
  const parsed = new Date(`${date}T12:00:00Z`);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString(locale, {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
}
