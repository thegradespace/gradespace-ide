import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import * as DateTime from "effect/DateTime";
import { type M, msg, type Msg, part, plural } from "gt-i18n";

import type { EnvironmentConnectionPhase } from "./connection/presentation.ts";
import { formatCompactRelativeTime, formatRelativeTimeLabel } from "./relativeTime.ts";
import { resolveThreadWorkingStartedAt, type EnvironmentThreadShell } from "./state/models.ts";
import { resolveThreadListRowStatus, type ThreadListStatus } from "./state/threadStatus.ts";

/** How the Team screen draws everyone. The ledge above the composer is a separate switch. */
export const TEAM_VIEWS = ["office", "lineup", "tracks"] as const;
export type TeamView = (typeof TEAM_VIEWS)[number];

export const TEAM_VIEW_LABELS: Readonly<Record<TeamView, string | Msg>> = {
  office: msg({ context: "a way to show the team of agents" })`The office`,
  lineup: msg({ context: "a way to show the team of agents" })`The line-up`,
  tracks: msg({ context: "a way to show the team of agents" })`The tracks`,
};

export const TEAM_VIEW_NOTES: Readonly<Record<TeamView, string>> = {
  office: msg("A room for each computer, with a desk for each agent"),
  lineup: msg("Whoever needs you stands at the front"),
  tracks: msg("What each agent did in the last 30 minutes"),
};

export function isTeamView(value: unknown): value is TeamView {
  return TEAM_VIEWS.some((view) => view === value);
}

/** The wardrobe. Everyone wears the same kind of outfit unless one agent was changed. */
export const TEAM_OUTFITS = ["work", "formal", "casual"] as const;
export type TeamOutfit = (typeof TEAM_OUTFITS)[number];

export const TEAM_OUTFIT_LABELS: Readonly<Record<TeamOutfit, string | Msg>> = {
  work: msg({ context: "a kind of clothes" })`Work`,
  formal: msg({ context: "a kind of clothes" })`Formal`,
  casual: msg({ context: "a kind of clothes" })`Casual`,
};

export function isTeamOutfit(value: unknown): value is TeamOutfit {
  return TEAM_OUTFITS.some((outfit) => outfit === value);
}

/** Who the agents are drawn as. Every look has the same names, colours and wardrobe. */
const DRAWN_TEAM_LOOKS = ["instruments", "figurines", "critters"] as const;
export type DrawnTeamLook = (typeof DRAWN_TEAM_LOOKS)[number];

/** "text" shows the same names and statuses with nobody drawn. */
export const TEAM_LOOKS = [...DRAWN_TEAM_LOOKS, "text"] as const;
export type TeamLook = (typeof TEAM_LOOKS)[number];

/** False for plain text, which has no pictures, and so no clothes and no ledge. */
export function isDrawnTeamLook(look: TeamLook): look is DrawnTeamLook {
  return look !== "text";
}

export const TEAM_LOOK_LABELS: Readonly<Record<TeamLook, string | Msg>> = {
  instruments: msg({ context: "characters drawn as little machines" })`Instruments`,
  figurines: msg({ context: "characters drawn as porcelain dolls" })`Figurines`,
  critters: msg({ context: "characters drawn as invented creatures" })`Critters`,
  text: msg({ context: "agents shown without characters" })`Plain text`,
};

export const TEAM_LOOK_NOTES: Readonly<Record<TeamLook, string>> = {
  instruments: msg("Metal robots with dial faces"),
  figurines: msg("Tall porcelain dolls"),
  critters: msg("Soft, round creatures"),
  text: msg("Names and statuses, no characters"),
};

export function teamLookOf(value: string | undefined): TeamLook {
  return TEAM_LOOKS.find((look) => look === value) ?? "instruments";
}

/** What a character's picture is drawn from. */
export interface TeamPortrait {
  readonly look: TeamLook;
  readonly character: TeamCharacter;
  readonly outfit: TeamOutfit;
  readonly mood: TeamMood;
}

/** The same character in every look, for choosing between them. */
export function teamLookSample(look: TeamLook): TeamPortrait {
  return { look, character: characterAt(0), outfit: "work", mood: "done" };
}

/** What the wardrobe settings hold. A newer app may have saved an outfit this one lacks. */
export interface TeamWardrobe {
  readonly teamLook: string;
  readonly teamOutfit: string;
  /** By character name, which keeps its look on every thread. */
  readonly teamOwnOutfits: Readonly<Record<string, string>>;
}

export const DEFAULT_TEAM_WARDROBE: TeamWardrobe = {
  teamLook: "instruments",
  teamOutfit: "work",
  teamOwnOutfits: {},
};

export function teamOutfitOf(wardrobe: TeamWardrobe, name: string): TeamOutfit {
  const own = Object.hasOwn(wardrobe.teamOwnOutfits, name) ? wardrobe.teamOwnOutfits[name] : null;
  if (isTeamOutfit(own)) return own;
  return isTeamOutfit(wardrobe.teamOutfit) ? wardrobe.teamOutfit : "work";
}

/** Everyone changes, including agents that had been given their own clothes. */
export function dressTeam(outfit: TeamOutfit): Pick<TeamWardrobe, "teamOutfit" | "teamOwnOutfits"> {
  return { teamOutfit: outfit, teamOwnOutfits: {} };
}

/** One agent changes; matching the others again drops its own entry. */
export function dressTeamMember(
  wardrobe: TeamWardrobe,
  name: string,
  outfit: TeamOutfit,
): Pick<TeamWardrobe, "teamOwnOutfits"> {
  const { [name]: _previous, ...others } = wardrobe.teamOwnOutfits;
  return {
    teamOwnOutfits: outfit === wardrobe.teamOutfit ? others : { ...others, [name]: outfit },
  };
}

/** The pose a character takes. Words beside it always say the same thing. */
export type TeamMood = "working" | "ask" | "waiting" | "done" | "failed";

/** A finished agent stays on the team this long; the tracks cover the same time. */
export const TEAM_WINDOW_MS = 30 * 60_000;
export const TEAM_WINDOW_COMPACT_MS = 15 * 60_000;

const TEAM_COLORS = [
  { body: "#4F46E5", shade: "#3730A3" },
  { body: "#2F8FD0", shade: "#1F6A9E" },
  { body: "#E9573F", shade: "#B23A26" },
  { body: "#F0A020", shade: "#B87408" },
  { body: "#17967F", shade: "#0E6C5B" },
  { body: "#A34FBE", shade: "#77338D" },
  { body: "#6C8F2E", shade: "#4D681E" },
  { body: "#D6528C", shade: "#A03364" },
] as const;

const TEAM_TOPPERS = ["phones", "cap", "bun", "beanie", "sprout", "scarf"] as const;
export type TeamTopper = (typeof TEAM_TOPPERS)[number];

/** Each name keeps one look, so a character is recognised by either. */
// oxfmt-ignore
const TEAM_NAMES = [
  "Ada", "Milo", "Zuri", "Kofi", "Mina", "Noor", "Ravi", "Esi",
  "Juno", "Otis", "Lena", "Tariq", "Suki", "Bram", "Iris", "Femi",
  "Nia", "Hugo", "Yara", "Kai", "Odette", "Sami", "Priya", "Emre",
  "Luz", "Arlo", "Wren", "Dayo", "Maja", "Ilya", "Tess", "Kenji",
  "Amara", "Finn", "Leila", "Bo", "Freya", "Omar", "Pia", "Jude",
  "Akua", "Rafa", "Sol", "Nils", "Hana", "Cleo", "Ines", "Tomo",
] as const;

export interface TeamCharacter {
  readonly name: string;
  readonly body: string;
  readonly shade: string;
  readonly topper: TeamTopper;
}

function characterAt(index: number): TeamCharacter {
  const color = index % TEAM_COLORS.length;
  return {
    name: TEAM_NAMES[index]!,
    ...TEAM_COLORS[color]!,
    // Shifts by one each time the colours come round, so no two characters look the same.
    topper: TEAM_TOPPERS[(color + Math.floor(index / TEAM_COLORS.length)) % TEAM_TOPPERS.length]!,
  };
}

export const TEAM_CHARACTERS: ReadonlyArray<TeamCharacter> = TEAM_NAMES.map((_, index) =>
  characterAt(index),
);

/** The lock screen notification repeats this, because it can't load the app's code. */
function teamHash(value: string): number {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result = Math.imul(result ^ value.charCodeAt(index), 16777619);
  }
  return result >>> 0;
}

export type TeamCast = (keys: ReadonlyArray<string>) => ReadonlyMap<string, TeamCharacter>;

/**
 * Hands out characters. A thread's id picks one, so every device tends to agree; when two threads
 * on screen pick the same, the later one takes the next free character and keeps it.
 */
export function createTeamCast(): TeamCast {
  const held = new Map<string, number>();
  return (keys) => {
    const taken = new Set<number>();
    const placed = new Map<string, number>();
    for (const key of keys) {
      const index = held.get(key);
      if (index === undefined || taken.has(index)) continue;
      placed.set(key, index);
      taken.add(index);
    }
    for (const key of keys) {
      if (placed.has(key)) continue;
      let index = teamHash(key) % TEAM_NAMES.length;
      if (taken.size < TEAM_NAMES.length) {
        while (taken.has(index)) index = (index + 1) % TEAM_NAMES.length;
      }
      placed.set(key, index);
      taken.add(index);
      held.set(key, index);
    }
    return new Map([...placed].map(([key, index]) => [key, characterAt(index)]));
  };
}

const sharedCast = createTeamCast();

export interface TeamTrackSegment {
  readonly kind: "run" | "ask" | "wait";
  readonly fromMs: number;
  /** Null while it is still going. */
  readonly toMs: number | null;
}

export interface TeamMember extends TeamPortrait {
  readonly key: string;
  readonly ref: ScopedThreadRef;
  /** What it is working on: the thread's title. */
  readonly title: string;
  readonly projectTitle: string | null;
  readonly computer: string;
  readonly status: ThreadListStatus;
  /** The agent that asked for this work, when it is on the team too. */
  readonly helpingKey: string | null;
  readonly helpingName: string | null;
  readonly helperCount: number;
  /** When it began what it is doing now, or ended it. */
  readonly since: string | null;
  readonly note: string | Msg | null;
  /** Text the agent's own error carries; shown as written. */
  readonly error: string | null;
  readonly segments: ReadonlyArray<TeamTrackSegment>;
}

export interface TeamRoom {
  readonly environmentId: EnvironmentId;
  readonly label: string;
  /** False when this device cannot reach the computer, so who works there is unknown. */
  readonly reachable: boolean;
  /** True while the connection is being made again, so its agents are shown as last seen. */
  readonly connecting: boolean;
  readonly members: ReadonlyArray<TeamMember>;
}

export interface Team {
  readonly rooms: ReadonlyArray<TeamRoom>;
  /** Everyone, whoever needs you first. */
  readonly members: ReadonlyArray<TeamMember>;
  readonly needsYou: ReadonlyArray<TeamMember>;
}

export interface TeamComputer {
  readonly environmentId: EnvironmentId;
  readonly environmentLabel: string;
  readonly connectionState: EnvironmentConnectionPhase;
  readonly isEnabled: boolean;
  readonly isExpectedOffline?: boolean;
}

type TeamProject = {
  readonly environmentId: EnvironmentId;
  readonly id: EnvironmentThreadShell["projectId"];
  readonly title: string;
};

const refKey = (ref: { readonly environmentId: EnvironmentId; readonly threadId: ThreadId }) =>
  `${ref.environmentId}:${ref.threadId}`;

const timeOf = (iso: string | null | undefined) => {
  const time = Date.parse(iso ?? "");
  return Number.isNaN(time) ? null : time;
};

function moodOf(status: ThreadListStatus): TeamMood | null {
  switch (status) {
    case "approval":
    case "input":
    case "action":
    case "request":
      return "ask";
    case "preparing":
    case "working":
      return "working";
    case "waiting":
    case "connecting":
    case "reconnecting":
    case "offline":
      return "waiting";
    case "failed":
    case "limited":
      return "failed";
    case "ready":
      return null;
  }
}

function parentKeyOf(thread: EnvironmentThreadShell): string | null {
  if (thread.delegatedFrom != null) return refKey(thread.delegatedFrom);
  return thread.lineage.relationshipToParent === "subagent" && thread.lineage.parentThreadId
    ? refKey({ environmentId: thread.environmentId, threadId: thread.lineage.parentThreadId })
    : null;
}

function justFinished(thread: EnvironmentThreadShell, nowMs: number): boolean {
  const completedAt = timeOf(thread.latestRun?.completedAt);
  return (
    thread.latestRun?.status === "completed" &&
    completedAt !== null &&
    nowMs - completedAt < TEAM_WINDOW_MS &&
    thread.settledAt === null &&
    thread.snoozedUntil === null &&
    // A scheduled check that said nothing has no result to show.
    thread.source.latestRunQuiet !== true
  );
}

function noteOf(
  thread: EnvironmentThreadShell,
  status: ThreadListStatus,
  helperCount: number,
): string | Msg | null {
  switch (status) {
    case "approval":
      switch (thread.source.pendingRuntimeRequest?.kind) {
        case "command":
          return msg("May I run a command?");
        case "file-change":
          return msg("May I change some files?");
        case "file-read":
          return msg("May I read some files?");
        default:
          return msg("May I go ahead?");
      }
    case "input":
      return msg("I have a question for you");
    case "action":
      return msg("There’s something only you can do");
    case "request":
      return msg("A guest sent a message");
    case "limited":
      return msg("I’ve reached my usage limit");
    case "working":
    case "waiting":
      return helperCount === 0
        ? null
        : msg`${plural(
            { count: helperCount },
            {
              "=1": "A helper is on it too",
              other: part`${{ count: helperCount }} helpers are on it too`,
            },
          )}`;
    default:
      return null;
  }
}

function sinceOf(thread: EnvironmentThreadShell, mood: TeamMood): string | null {
  switch (mood) {
    case "ask": {
      const asked = thread.source.pendingRuntimeRequest?.createdAt;
      return asked ? DateTime.formatIso(asked) : (thread.pendingUserInputAt ?? null);
    }
    case "working":
      return resolveThreadWorkingStartedAt(thread) ?? thread.latestRun?.startedAt ?? null;
    default:
      return thread.latestRun?.completedAt ?? thread.latestRun?.startedAt ?? null;
  }
}

/** The latest run, then what it has been waiting on. Earlier runs are not in the thread list. */
function segmentsOf(
  thread: EnvironmentThreadShell,
  mood: TeamMood,
  since: string | null,
): ReadonlyArray<TeamTrackSegment> {
  const fromMs =
    timeOf(resolveThreadWorkingStartedAt(thread)) ??
    timeOf(thread.latestRun?.startedAt) ??
    timeOf(thread.latestRun?.requestedAt);
  const completedMs = timeOf(thread.latestRun?.completedAt);
  if (mood === "ask" || mood === "waiting") {
    const kind = mood === "ask" ? ("ask" as const) : ("wait" as const);
    const turnMs = (mood === "ask" ? timeOf(since) : completedMs) ?? fromMs;
    if (turnMs === null) return [];
    return [
      ...(fromMs !== null && turnMs > fromMs
        ? [{ kind: "run" as const, fromMs, toMs: turnMs }]
        : []),
      { kind, fromMs: turnMs, toMs: null },
    ];
  }
  if (fromMs === null) return [];
  return [{ kind: "run", fromMs, toMs: mood === "working" ? null : completedMs }];
}

const MOOD_ORDER: Readonly<Record<TeamMood, number>> = {
  ask: 0,
  failed: 1,
  working: 2,
  waiting: 3,
  done: 4,
};

function isReachable(computer: TeamComputer): boolean {
  if (computer.isExpectedOffline === true) return false;
  return ["connected", "connecting", "reconnecting"].includes(computer.connectionState);
}

/** Desks fill oldest first, with whoever needs you at the front and finished agents at the back. */
function seated(members: ReadonlyArray<TeamMember>): ReadonlyArray<TeamMember> {
  const byKey = new Map(members.map((member) => [member.key, member]));
  // An asking helper brings the agent it helps forward with it.
  const front = new Set<string>();
  for (const member of members) {
    let next = member.mood === "ask" ? member : undefined;
    while (next !== undefined && !front.has(next.key)) {
      front.add(next.key);
      next = byKey.get(next.helpingKey ?? "");
    }
  }
  const rank = (member: TeamMember) =>
    front.has(member.key) ? 0 : member.mood === "done" && member.helperCount === 0 ? 2 : 1;
  return withHelpersBeside([...members].sort((left, right) => rank(left) - rank(right)));
}

/** Puts each helper straight after the agent it helps. */
function withHelpersBeside(members: ReadonlyArray<TeamMember>): ReadonlyArray<TeamMember> {
  const keys = new Set(members.map((member) => member.key));
  const helpers = new Map<string, TeamMember[]>();
  for (const member of members) {
    if (member.helpingKey === null || !keys.has(member.helpingKey)) continue;
    const beside = helpers.get(member.helpingKey);
    if (beside === undefined) helpers.set(member.helpingKey, [member]);
    else beside.push(member);
  }
  const placed = new Set<string>();
  const result: TeamMember[] = [];
  const place = (member: TeamMember) => {
    if (placed.has(member.key)) return;
    placed.add(member.key);
    result.push(member);
    for (const helper of helpers.get(member.key) ?? []) place(helper);
  };
  for (const member of members) {
    if (member.helpingKey === null || !keys.has(member.helpingKey)) place(member);
  }
  // Two threads that name each other as parent would otherwise be lost.
  for (const member of members) place(member);
  return result;
}

/**
 * Everyone at work, waiting, stuck or just finished, by computer. It reads only what the thread
 * list already holds, so opening it asks the computers for nothing more.
 */
export function buildTeam(input: {
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly projects: ReadonlyArray<TeamProject>;
  readonly computers: ReadonlyArray<TeamComputer>;
  readonly nowMs: number;
  readonly wardrobe?: TeamWardrobe;
  readonly cast?: TeamCast;
}): Team {
  const computers = input.computers.filter((computer) => computer.isEnabled);
  const labels = new Map(computers.map((entry) => [entry.environmentId, entry.environmentLabel]));
  const reachable = new Set(
    computers.filter(isReachable).map((computer) => computer.environmentId),
  );
  const present = input.threads.filter(
    (thread) =>
      thread.archivedAt === null &&
      thread.source.deletedAt === null &&
      reachable.has(thread.environmentId),
  );
  const connecting = new Set(
    computers
      .filter((computer) => isReachable(computer) && computer.connectionState !== "connected")
      .map((computer) => computer.environmentId),
  );
  const chosen = new Map<
    string,
    { thread: EnvironmentThreadShell; status: ThreadListStatus; mood: TeamMood }
  >();
  const finishedHelpers: EnvironmentThreadShell[] = [];
  for (const thread of present) {
    const key = refKey({ environmentId: thread.environmentId, threadId: thread.id });
    // A request shows on the agent that made it. Those above carry a copy, for lists without it.
    const known = resolveThreadListRowStatus({ ...thread, pendingSubagentRequest: null });
    // It may have been answered since, and nobody can answer it until the computer is back.
    const status =
      connecting.has(thread.environmentId) && moodOf(known) === "ask" ? "reconnecting" : known;
    const mood = moodOf(status);
    if (mood === "failed" && (thread.settledAt !== null || parentKeyOf(thread) !== null)) continue;
    if (mood !== null) chosen.set(key, { thread, status, mood });
    else if (justFinished(thread, input.nowMs)) {
      if (parentKeyOf(thread) !== null) finishedHelpers.push(thread);
      else chosen.set(key, { thread, status, mood: "done" });
    }
  }
  // A finished helper is part of the picture only while the agent it helped still works.
  for (const thread of finishedHelpers) {
    const parent = chosen.get(parentKeyOf(thread) ?? "");
    if (parent === undefined || parent.mood === "done") continue;
    chosen.set(refKey({ environmentId: thread.environmentId, threadId: thread.id }), {
      thread,
      status: "ready",
      mood: "done",
    });
  }

  const entries = [...chosen].sort(
    ([leftKey, left], [rightKey, right]) =>
      left.thread.createdAt.localeCompare(right.thread.createdAt) ||
      leftKey.localeCompare(rightKey),
  );
  const wardrobe = input.wardrobe ?? DEFAULT_TEAM_WARDROBE;
  const cast = (input.cast ?? sharedCast)(entries.map(([key]) => key));
  const projects = new Map(
    input.projects.map((project) => [`${project.environmentId}:${project.id}`, project.title]),
  );
  const helperCounts = new Map<string, number>();
  for (const [, { thread, mood }] of entries) {
    const parentKey = parentKeyOf(thread);
    if (parentKey === null || mood === "done") continue;
    helperCounts.set(parentKey, (helperCounts.get(parentKey) ?? 0) + 1);
  }
  const everyone = entries.map(([key, { thread, status, mood }]): TeamMember => {
    const parentKey = parentKeyOf(thread);
    const helpingKey = parentKey !== null && chosen.has(parentKey) ? parentKey : null;
    const helperCount = helperCounts.get(key) ?? 0;
    const since = sinceOf(thread, mood);
    const character = cast.get(key)!;
    return {
      key,
      ref: { environmentId: thread.environmentId, threadId: thread.id },
      character,
      look: teamLookOf(wardrobe.teamLook),
      outfit: teamOutfitOf(wardrobe, character.name),
      title: thread.title,
      projectTitle: projects.get(`${thread.environmentId}:${thread.projectId}`) ?? null,
      computer: labels.get(thread.environmentId) ?? "",
      status,
      mood,
      helpingKey,
      helpingName: helpingKey === null ? null : (cast.get(helpingKey)?.name ?? null),
      helperCount,
      since,
      note: noteOf(thread, status, helperCount),
      error: status === "failed" ? (thread.runtime?.lastError ?? null) : null,
      segments: segmentsOf(thread, mood, since),
    };
  });
  const members = [...everyone].sort(
    (left, right) =>
      MOOD_ORDER[left.mood] - MOOD_ORDER[right.mood] ||
      (left.since ?? "").localeCompare(right.since ?? ""),
  );
  return {
    rooms: computers.map((computer) => ({
      environmentId: computer.environmentId,
      label: computer.environmentLabel,
      reachable: reachable.has(computer.environmentId),
      connecting: connecting.has(computer.environmentId),
      members: seated(
        everyone.filter((member) => member.ref.environmentId === computer.environmentId),
      ),
    })),
    members,
    needsYou: members.filter((member) => member.mood === "ask" || member.mood === "failed"),
  };
}

/** The tracks' rows: whoever needs you first, each helper under the agent it helps. */
export function teamTrackRows(members: ReadonlyArray<TeamMember>): ReadonlyArray<TeamMember> {
  return withHelpersBeside(members);
}

/**
 * Who peeks over the composer: the rest of the team in a steady order, so nobody jumps about as
 * statuses change. When there are too many, those who need you keep their place.
 */
export function teamLedge(
  team: Team,
  current: ScopedThreadRef,
  max: number,
): { readonly shown: ReadonlyArray<TeamMember>; readonly hiddenCount: number } {
  const currentKey = refKey(current);
  const others = team.members.filter((member) => member.key !== currentKey);
  const kept = new Set(others.slice(0, max).map((member) => member.key));
  return {
    shown: team.rooms.flatMap((room) => room.members.filter((member) => kept.has(member.key))),
    hiddenCount: others.length - kept.size,
  };
}

/** The room that needs you comes first where only one room fits on screen. */
export function teamRoomsByNeed(rooms: ReadonlyArray<TeamRoom>): ReadonlyArray<TeamRoom> {
  const rank = (room: TeamRoom) =>
    room.members.some((member) => member.mood === "ask")
      ? 0
      : room.members.some((member) => member.mood === "failed")
        ? 1
        : room.members.length > 0
          ? 2
          : 3;
  return [...rooms].sort((left, right) => rank(left) - rank(right));
}

export interface TeamTrackSpan {
  readonly kind: TeamTrackSegment["kind"];
  /** Share of the window, 0 at its start and 1 now. */
  readonly from: number;
  readonly to: number;
}

/** A member's segments cut to the window. */
export function teamTrackSpans(
  segments: ReadonlyArray<TeamTrackSegment>,
  nowMs: number,
  windowMs: number,
): ReadonlyArray<TeamTrackSpan> {
  const startMs = nowMs - windowMs;
  const share = (ms: number) => Math.min(1, Math.max(0, (ms - startMs) / windowMs));
  return segments.flatMap(({ kind, fromMs, toMs }) => {
    const from = share(fromMs);
    const to = share(toMs ?? nowMs);
    return (toMs ?? nowMs) <= startMs ? [] : [{ kind, from, to: Math.max(from, to) }];
  });
}

/** Where the member stands on its track, as a share of the window. */
export function teamTrackEnd(
  segments: ReadonlyArray<TeamTrackSegment>,
  nowMs: number,
  windowMs: number,
): number {
  const last = teamTrackSpans(segments, nowMs, windowMs).at(-1);
  return last?.to ?? (segments.length > 0 ? 0 : 1);
}

export function teamStatusLabel(status: ThreadListStatus, mood: TeamMood): string | Msg {
  switch (status) {
    case "approval":
      return msg("Needs approval");
    case "input":
      return msg("Has a question");
    case "action":
    case "request":
      return msg("Needs you");
    case "preparing":
      return msg("Getting ready");
    case "working":
      return msg("Working");
    case "waiting":
      return msg("Waiting");
    case "connecting":
    case "reconnecting":
      return msg("Reconnecting");
    case "offline":
      return msg("Offline");
    case "limited":
      return msg("Limit reached");
    case "failed":
      return msg("Failed");
    case "ready":
      return mood === "done" ? msg("Done") : msg("Waiting");
  }
}

/** "14m" for work that is still going, "4m ago" for work that ended. */
export function teamTimeLabel(member: TeamMember, resolve: M, nowMs: number): string {
  if (member.since === null) return "";
  return member.mood === "done" || member.mood === "failed"
    ? formatRelativeTimeLabel(member.since, resolve, nowMs)
    : formatCompactRelativeTime(member.since, resolve, nowMs);
}

/** "Helping Ada", else the project. */
export function teamContextLabel(member: TeamMember, resolve: M): string {
  return member.helpingName === null
    ? (member.projectTitle ?? "")
    : resolve(msg`Helping ${{ name: member.helpingName }}`);
}

export function teamCountLabel(count: number): string | Msg {
  return msg`${plural({ count }, { "=1": "1 agent", other: part`${{ count }} agents` })}`;
}

/** What the office says beside a computer's name. */
export function teamRoomLabel(room: TeamRoom): string | Msg {
  if (!room.reachable) return msg("Can’t be reached from here");
  if (room.connecting) return msg("Reconnecting");
  return room.members.length === 0
    ? msg("Nobody is working here")
    : teamCountLabel(room.members.length);
}

/** The line-up's headline: a sentence for those who need you, then the rest. */
export function teamHeadline(
  team: Team,
  resolve: M,
): { readonly lead: string; readonly rest: string } {
  const by = (mood: TeamMood) => team.members.filter((member) => member.mood === mood);
  const asking = by("ask");
  const stuck = by("failed");
  const working = by("working");
  const sentences: string[] = [];
  if (asking.length === 1) {
    sentences.push(resolve(msg`${{ name: asking[0]!.character.name }} needs you.`));
  } else if (asking.length > 1) {
    sentences.push(resolve(msg`${{ count: asking.length }} agents need you.`));
  }
  if (stuck.length === 1) {
    sentences.push(resolve(msg`${{ name: stuck[0]!.character.name }} is stuck.`));
  } else if (stuck.length > 1) {
    sentences.push(resolve(msg`${{ count: stuck.length }} agents are stuck.`));
  }
  if (working.length === 1) {
    sentences.push(resolve(msg`${{ name: working[0]!.character.name }} is working.`));
  } else if (working.length > 1) {
    sentences.push(resolve(msg`${{ count: working.length }} agents are working.`));
  }
  if (sentences.length === 0) sentences.push(resolve(msg("Nobody is working right now.")));
  return { lead: sentences[0]!, rest: sentences.slice(1).join(" ") };
}
