import type {
  AutoModelChoice,
  AutoModelInstanceLevels,
  AutoModelLevel,
  ModelSelection,
  ProviderInstanceId,
} from "@t3tools/contracts";

const COMPLEX_TASK_TERMS = [
  "refactor",
  "redesign",
  "architecture",
  "migrate",
  "migration",
  "investigate",
  "root cause",
  "debug",
  "deadlock",
  "race condition",
  "security",
  "performance",
  "optimise",
  "optimize",
  "rewrite",
  "end to end",
  "end-to-end",
  "across the codebase",
];
const COMPLEX_TASK_PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}_])(?:${COMPLEX_TASK_TERMS.join("|")})(?![\\p{L}\\p{N}_])`,
  "u",
);
const LONG_MESSAGE_LENGTH = 1500;
const SHORT_MESSAGE_LENGTH = 160;
const HEAVY_ATTACHMENT_COUNT = 3;
const HEAVY_CODE_BLOCK_COUNT = 3;

function fencedCodeBlockCount(text: string): number {
  // An unclosed fence still opens a block.
  return Math.ceil((text.match(/^[ \t]*(?:```|~~~)/gm)?.length ?? 0) / 2);
}

export function classifyAutoModel(input: {
  readonly text: string;
  readonly attachmentCount: number;
  readonly planMode: boolean;
}): AutoModelChoice {
  const text = input.text.trim();
  const codeBlocks = fencedCodeBlockCount(text);
  if (
    input.planMode ||
    input.attachmentCount >= HEAVY_ATTACHMENT_COUNT ||
    COMPLEX_TASK_PATTERN.test(text.toLowerCase())
  ) {
    return { level: "heavy", reason: "complex_task" };
  }
  if (text.length > LONG_MESSAGE_LENGTH || codeBlocks >= HEAVY_CODE_BLOCK_COUNT) {
    return { level: "heavy", reason: "long_message" };
  }
  if (text.length <= SHORT_MESSAGE_LENGTH && codeBlocks === 0 && input.attachmentCount === 0) {
    return { level: "light", reason: "short_message" };
  }
  return { level: "standard", reason: "default" };
}

const FALLBACK_LEVELS: Record<AutoModelLevel, ReadonlyArray<AutoModelLevel>> = {
  light: ["light", "standard", "heavy"],
  standard: ["standard", "light", "heavy"],
  heavy: ["heavy", "standard", "light"],
};

export function resolveAutoModelSelection(input: {
  readonly instanceId: ProviderInstanceId;
  readonly levels: AutoModelInstanceLevels | undefined;
  readonly level: AutoModelLevel;
  readonly isAvailable: (model: string) => boolean;
}): ModelSelection | null {
  for (const level of FALLBACK_LEVELS[input.level]) {
    const selection = input.levels?.[level];
    if (selection === undefined || !input.isAvailable(selection.model)) continue;
    return {
      instanceId: input.instanceId,
      model: selection.model,
      ...(selection.options === undefined ? {} : { options: selection.options }),
    };
  }
  return null;
}

export function autoModelConfigured(
  levels: AutoModelInstanceLevels | undefined,
  isAvailable: (model: string) => boolean,
): boolean {
  return (
    levels !== undefined && Object.values(levels).some((selection) => isAvailable(selection.model))
  );
}
