import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

export class RelayEnvInvalid extends Schema.TaggedError<RelayEnvInvalid>()("RelayEnvInvalid", {
  variable: Schema.String,
  problem: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {
  override get message(): string {
    return `${this.variable} ${this.problem}`;
  }
}

// Effect's own error for a missing variable does not say which one.
export const read = <A>(variable: string, config: (name: string) => Config.Config<A>) =>
  Effect.mapError(
    config(variable),
    (cause) => new RelayEnvInvalid({ variable, problem: "is missing or not valid", cause }),
  );

// Compose passes unset variables as empty strings, so empty counts as unset.
export const optionalText = (variable: string) =>
  read(variable, (name) => Config.option(Config.String(name))).pipe(
    Effect.map((value) =>
      Option.filter(
        Option.map(value, (text) => text.trim()),
        (text) => text.length > 0,
      ),
    ),
  );
