import * as Schema from "effect/Schema";

import { TrimmedNonEmptyString } from "./baseSchemas.ts";
import { ProviderOptionSelections } from "./model.ts";
import { ProviderInstanceId } from "./providerInstance.ts";

export const AUTO_MODEL_LEVELS = ["light", "standard", "heavy"] as const;
export const AutoModelLevel = Schema.Literals(AUTO_MODEL_LEVELS);
export type AutoModelLevel = typeof AutoModelLevel.Type;

export const AutoModelReason = Schema.Literals([
  "short_message",
  "long_message",
  "complex_task",
  "default",
]);
export type AutoModelReason = typeof AutoModelReason.Type;

/** The level Auto picked for one message and why. The message's model selection is the result. */
export const AutoModelChoice = Schema.Struct({
  level: AutoModelLevel,
  reason: AutoModelReason,
  /** The model picked, so a timeline can name it without looking up the run. */
  model: Schema.optionalKey(TrimmedNonEmptyString),
});
export type AutoModelChoice = typeof AutoModelChoice.Type;

export const AutoModelLevelSelection = Schema.Struct({
  model: TrimmedNonEmptyString,
  options: Schema.optionalKey(ProviderOptionSelections),
});
export type AutoModelLevelSelection = typeof AutoModelLevelSelection.Type;

export const AutoModelInstanceLevels = Schema.Struct({
  light: Schema.optionalKey(AutoModelLevelSelection),
  standard: Schema.optionalKey(AutoModelLevelSelection),
  heavy: Schema.optionalKey(AutoModelLevelSelection),
});
export type AutoModelInstanceLevels = typeof AutoModelInstanceLevels.Type;

export const AutoModelLevels = Schema.Record(ProviderInstanceId, AutoModelInstanceLevels);
export type AutoModelLevels = typeof AutoModelLevels.Type;
