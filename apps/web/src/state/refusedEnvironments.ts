import { isHostCredentialRefusal } from "@t3tools/client-runtime/connection";
import { enabledEnvironmentIds } from "@t3tools/client-runtime/state/connections";
import type { EnvironmentId } from "@t3tools/contracts";
import * as Option from "effect/Option";
import { AsyncResult, Atom } from "effect/reactivity";

import { environmentCatalog } from "../connection/catalog";

export interface RefusedEnvironment {
  readonly environmentId: EnvironmentId;
  readonly label: string;
}

/** Saved environments whose host answered and refused this device, which only pairing again fixes. */
export const refusedEnvironmentsAtom = Atom.make((get): ReadonlyArray<RefusedEnvironment> => {
  const catalog = get(environmentCatalog.catalogValueAtom);
  const refused: Array<RefusedEnvironment> = [];
  for (const environmentId of enabledEnvironmentIds(catalog)) {
    const state = AsyncResult.value(get(environmentCatalog.stateAtom(environmentId)));
    if (Option.isNone(state) || state.value.phase !== "blocked") continue;
    const failure = state.value.lastFailure;
    const entry = catalog.entries.get(environmentId);
    if (failure === null || entry === undefined || !isHostCredentialRefusal(failure)) continue;
    refused.push({ environmentId, label: entry.target.label });
  }
  return refused;
}).pipe(Atom.withLabel("web-refused-environments"));
