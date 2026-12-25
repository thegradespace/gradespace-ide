import { describe, expect, it } from "vite-plus/test";

import { autoModelConfigured, classifyAutoModel, resolveAutoModelSelection } from "./autoModel.ts";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";

const fence = "```ts\nconst a = 1;\n```";
const medium = "Please add a toggle to the settings page. ".repeat(5);

describe("classifyAutoModel", () => {
  it.each([
    ["short question", { text: "what does this do?" }, "light", "short_message"],
    ["plan mode", { text: "hi", planMode: true }, "heavy", "complex_task"],
    ["keyword", { text: "Find the Root Cause of this" }, "heavy", "complex_task"],
    ["keyword in German", { text: "Bitte die Architektur prüfen" }, "heavy", "complex_task"],
    ["keyword in Russian", { text: "Нужен рефакторинг модуля" }, "heavy", "complex_task"],
    ["keyword in Japanese", { text: "この関数をリファクタして" }, "heavy", "complex_task"],
    ["keyword in Chinese", { text: "请调试这个问题" }, "heavy", "complex_task"],
    ["keyword inside a word", { text: "show the debugger panel" }, "light", "short_message"],
    ["many attachments", { text: "look", attachmentCount: 3 }, "heavy", "complex_task"],
    ["long text", { text: "a ".repeat(800) }, "heavy", "long_message"],
    ["many code blocks", { text: [fence, fence, fence].join("\n") }, "heavy", "long_message"],
    ["short with a code block", { text: `fix\n${fence}` }, "standard", "default"],
    ["short with an attachment", { text: "see this", attachmentCount: 1 }, "standard", "default"],
    ["medium text", { text: medium }, "standard", "default"],
  ] as const)("%s", (_name, input, level, reason) => {
    expect(classifyAutoModel({ attachmentCount: 0, planMode: false, ...input })).toEqual({
      level,
      reason,
    });
  });
});

describe("resolveAutoModelSelection", () => {
  const instanceId = ProviderInstanceId.make("codex");
  const options = [{ id: "effort", value: "high" }];
  const levels = {
    light: { model: "small" },
    standard: { model: "medium" },
    heavy: { model: "large", options },
  };
  const all = () => true;

  const { heavy: _heavy, ...withoutHeavy } = levels;

  it.each([
    ["the requested level", levels, "heavy", all, { instanceId, model: "large", options }],
    ["standard when the level is unset", withoutHeavy, "heavy", all, "medium"],
    [
      "the remaining level when standard is unavailable",
      levels,
      "heavy",
      (model: string) => model === "small",
      "small",
    ],
    ["nothing when none is usable", levels, "light", () => false, null],
    ["nothing when unconfigured", undefined, "standard", all, null],
  ] as const)("uses %s", (_name, configured, level, isAvailable, expected) => {
    expect(
      resolveAutoModelSelection({ instanceId, levels: configured, level, isAvailable }),
    ).toEqual(typeof expected === "string" ? { instanceId, model: expected } : expected);
    expect(autoModelConfigured(configured, isAvailable)).toBe(expected !== null);
  });
});
