import { EnvironmentId, RunId, RuntimeRequestId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2ThreadShell } from "@t3tools/contracts/orchestrationV2";
import * as DateTime from "effect/DateTime";
import { mSource } from "gt-i18n";
import { describe, expect, it } from "vite-plus/test";

import { presentThreadShell } from "./state/models.ts";
import { v2Project, v2ThreadShell } from "./state/orchestrationV2TestFixtures.ts";
import {
  buildTeam,
  createTeamCast,
  DEFAULT_TEAM_WARDROBE,
  dressTeam,
  dressTeamMember,
  teamHeadline,
  TEAM_LOOKS,
  isDrawnTeamLook,
  teamLookOf,
  teamOutfitOf,
  teamTrackEnd,
  teamTrackSpans,
  type TeamComputer,
} from "./team.ts";

const NOW = Date.parse("2026-06-20T12:00:00.000Z");
const ago = (minutes: number) => DateTime.makeUnsafe(NOW - minutes * 60_000);
const laptop = EnvironmentId.make("laptop");
const server = EnvironmentId.make("server");

const computer = (
  environmentId: EnvironmentId,
  connectionState: TeamComputer["connectionState"] = "connected",
): TeamComputer => ({
  environmentId,
  environmentLabel: environmentId,
  connectionState,
  isEnabled: true,
});

const thread = (id: string, fields: Partial<OrchestrationV2ThreadShell>, on = laptop) =>
  presentThreadShell(on, {
    ...v2ThreadShell,
    id: ThreadId.make(id),
    title: id,
    createdAt: ago(60),
    updatedAt: ago(1),
    lastVisitedAt: ago(50),
    ...fields,
  });

const running = (minutes: number): Partial<OrchestrationV2ThreadShell> => ({
  status: "running",
  latestRunId: RunId.make("run"),
  activeRunId: RunId.make("run"),
  latestRunStartedAt: ago(minutes),
  latestRunCompletedAt: null,
});
const ended = (
  status: "completed" | "failed",
  minutes: number,
): Partial<OrchestrationV2ThreadShell> => ({
  status,
  latestRunId: RunId.make("run"),
  latestRunStartedAt: ago(minutes + 5),
  latestRunCompletedAt: ago(minutes),
});
const helperOf = (parent: string): Partial<OrchestrationV2ThreadShell> => ({
  lineage: {
    rootThreadId: ThreadId.make(parent),
    parentThreadId: ThreadId.make(parent),
    relationshipToParent: "subagent",
  },
});
const asking = (minutes: number): Partial<OrchestrationV2ThreadShell> => ({
  ...running(20),
  status: "waiting",
  pendingRuntimeRequest: {
    id: RuntimeRequestId.make("request"),
    kind: "command",
    createdAt: ago(minutes),
  },
});

const team = (
  threads: Parameters<typeof buildTeam>[0]["threads"],
  computers = [computer(laptop), computer(server)],
) =>
  buildTeam({
    threads,
    computers,
    projects: [{ ...v2Project, environmentId: laptop }],
    nowMs: NOW,
    cast: createTeamCast(),
  });

it("shows who is working, stuck or just done, and nobody else", () => {
  const { members } = team([
    thread("working", running(4)),
    thread("asking", asking(2)),
    thread("failed", ended("failed", 10)),
    thread("done", ended("completed", 10)),
    thread("done earlier", ended("completed", 45)),
    thread("failure already read", { ...ended("failed", 10), lastVisitedAt: ago(5) }),
    thread("settled", { ...ended("completed", 10), settledAt: ago(1) }),
    thread("never started", {}),
    thread("archived", { ...running(4), archivedAt: ago(1) }),
  ]);
  expect(members.map((member) => [member.title, member.mood])).toEqual([
    ["asking", "ask"],
    ["failed", "failed"],
    ["working", "working"],
    ["done", "done"],
  ]);
});

it("does not guess who works on a computer it cannot reach", () => {
  const { rooms, members } = team(
    [thread("here", running(4)), thread("there", running(4), server)],
    [computer(laptop), computer(server, "offline")],
  );
  expect(members.map((member) => member.title)).toEqual(["here"]);
  expect(rooms.map((room) => [room.label, room.reachable, room.members.length])).toEqual([
    ["laptop", true, 1],
    ["server", false, 0],
  ]);
});

it("keeps agents in place while their computer reconnects, without offering old requests", () => {
  const { rooms, needsYou } = team(
    [
      thread("asking", asking(2), server),
      thread("done", ended("completed", 10), server),
      thread("here", running(4)),
    ],
    [computer(laptop), computer(server, "reconnecting")],
  );
  expect(rooms.map((room) => [room.label, room.connecting])).toEqual([
    ["laptop", false],
    ["server", true],
  ]);
  expect(rooms[1]!.members.map((member) => [member.title, member.status])).toEqual([
    ["asking", "reconnecting"],
    ["done", "ready"],
  ]);
  expect(needsYou).toEqual([]);
});

it("shows a request only on the agent that made it, however far down it is", () => {
  const sideChat: Partial<OrchestrationV2ThreadShell> = {
    lineage: {
      rootThreadId: ThreadId.make("lead"),
      parentThreadId: ThreadId.make("lead"),
      relationshipToParent: "fork",
      sideChat: true,
    },
  };
  // The thread list flags everyone above a request, for lists that leave helpers out.
  const flagged = (shell: ReturnType<typeof thread>) => ({
    ...shell,
    pendingSubagentRequest: "approval" as const,
  });
  const { needsYou } = team([
    flagged(thread("lead", running(20))),
    flagged(thread("helper", { ...running(15), ...helperOf("lead") })),
    thread("helper's helper", { ...asking(3), ...helperOf("helper") }),
    thread("side chat", { ...asking(2), ...sideChat }),
  ]);
  expect(needsYou.map((member) => member.title)).toEqual(["helper's helper", "side chat"]);
});

it("seats helpers beside the agent they help, and only the asking helper raises a hand", () => {
  const { rooms, needsYou } = team([
    thread("other", { ...running(20), createdAt: ago(35) }),
    thread("lead", { ...running(20), createdAt: ago(30) }),
    thread("helper", { ...asking(2), ...helperOf("lead"), createdAt: ago(20) }),
    thread("finished helper", {
      ...ended("completed", 3),
      ...helperOf("lead"),
      createdAt: ago(19),
    }),
    thread("orphan helper", { ...ended("completed", 3), ...helperOf("gone"), createdAt: ago(18) }),
  ]);
  const room = rooms[0]!.members;
  expect(room.map((member) => member.title)).toEqual([
    "lead",
    "helper",
    "finished helper",
    "other",
  ]);
  expect(room[1]!.helpingName).toBe(room[0]!.character.name);
  expect(needsYou.map((member) => member.title)).toEqual(["helper"]);
});

it("keeps an agent's character while others come and go, and never repeats a name", () => {
  const cast = createTeamCast();
  const keys = Array.from({ length: 30 }, (_, index) => `laptop:thread-${index}`);
  const all = cast(keys);
  expect(new Set([...all.values()].map((character) => character.name)).size).toBe(30);
  const looks = [...all.values()].map((character) => `${character.body} ${character.topper}`);
  expect(new Set(looks).size).toBe(30);
  const later = cast(keys.slice(20));
  for (const key of keys.slice(20)) expect(later.get(key)).toEqual(all.get(key));
});

it("draws the run, then the wait for an answer, cut to the window", () => {
  const member = team([thread("asking", asking(3))]).members[0]!;
  expect(teamTrackSpans(member.segments, NOW, 15 * 60_000)).toEqual([
    { kind: "run", from: 0, to: 0.8 },
    { kind: "ask", from: 0.8, to: 1 },
  ]);
  const old = team([thread("done", ended("completed", 20))]).members[0]!;
  expect(teamTrackSpans(old.segments, NOW, 15 * 60_000)).toEqual([]);
  // It ended before the window, so it stands at the start and not at "Now".
  expect(teamTrackEnd(old.segments, NOW, 15 * 60_000)).toBe(0);
  expect(teamTrackEnd(member.segments, NOW, 15 * 60_000)).toBe(1);
});

it("puts whoever needs you first in the headline", () => {
  const cast = team([thread("a", running(4)), thread("b", running(4)), thread("c", asking(2))]);
  const name = cast.needsYou[0]!.character.name;
  expect(teamHeadline(cast, mSource)).toEqual({
    lead: `${name} needs you.`,
    rest: "2 agents are working.",
  });
  expect(teamHeadline(team([]), mSource).lead).toBe("Nobody is working right now.");
});

describe("the wardrobe", () => {
  it("dresses one agent apart from the rest, then everyone alike again", () => {
    const everyone = DEFAULT_TEAM_WARDROBE;
    const own = { ...everyone, ...dressTeamMember(everyone, "Ada", "formal") };
    expect([teamOutfitOf(own, "Ada"), teamOutfitOf(own, "Milo")]).toEqual(["formal", "work"]);
    expect(dressTeamMember(own, "Ada", "work").teamOwnOutfits).toEqual({});
    expect(teamOutfitOf({ ...own, ...dressTeam("casual") }, "Ada")).toBe("casual");
  });

  it("draws nobody for plain text", () => {
    expect(TEAM_LOOKS.filter((look) => !isDrawnTeamLook(look))).toEqual(["text"]);
    expect(teamLookOf("text")).toBe("text");
  });

  it("falls back to work clothes for an outfit this version does not know", () => {
    const saved = { teamLook: "clouds", teamOutfit: "space", teamOwnOutfits: { Ada: "diving" } };
    expect(teamLookOf(saved.teamLook)).toBe("instruments");
    expect(teamOutfitOf(saved, "Ada")).toBe("work");
  });
});
