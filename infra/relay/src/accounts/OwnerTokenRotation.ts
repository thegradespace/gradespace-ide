import { and, eq, isNull } from "drizzle-orm";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { ownerTokenGeneration } from "../auth/ownerTokenGeneration.ts";
import * as RelayConfiguration from "../Config.ts";
import * as RelayDb from "../db.ts";
import { unlinkEnvironmentRecord } from "../http/Api.ts";
import {
  relayEnvironmentCredentials,
  relayEnvironmentLinks,
  relayLiveActivities,
  relayManagedEndpointAllocations,
  relayMobileDevices,
  relayOwnerTokenGenerations,
} from "../persistence/schema.ts";

export class OwnerTokenRotationFailed extends Schema.TaggedError<OwnerTokenRotationFailed>()(
  "OwnerTokenRotationFailed",
  {
    stage: Schema.Literals(["read-generation", "list-environments", "unlink", "remove-rows"]),
    cause: Schema.Defect(),
  },
) {
  override get message(): string {
    return `Could not finish replacing the owner token during ${this.stage}. Nothing is signed in under the new token yet; start the relay again to retry.`;
  }
}

export type OwnerTokenRotationResult =
  | { readonly outcome: "not-owner-mode" | "adopted" | "unchanged" }
  | {
      readonly outcome: "replaced";
      readonly devices: number;
      readonly liveActivities: number;
      readonly credentials: number;
      readonly links: number;
      /** Environments whose tunnel or DNS record Cloudflare did not release. */
      readonly tunnelsLeft: ReadonlyArray<string>;
    };

/**
 * Run at start-up, before the relay listens. Another owner token than the stored one removes
 * every phone, credential and link: any may be the earlier holder's. The generation is stored
 * last, with the removals, so a run that stops part-way starts over.
 */
export const reconcileOwnerToken = Effect.fn("relay.owner_token_rotation.reconcile")(function* () {
  const config = yield* RelayConfiguration.RelayConfiguration;
  const generation = ownerTokenGeneration(config.auth);
  if (config.auth.mode !== "owner" || generation === null) {
    return { outcome: "not-owner-mode" } satisfies OwnerTokenRotationResult;
  }
  const userId = config.auth.ownerUserId;
  const db = yield* RelayDb.RelayDb;
  const transactions = yield* RelayDb.RelayTransactions;
  const fail = (stage: OwnerTokenRotationFailed["stage"]) => (cause: unknown) =>
    new OwnerTokenRotationFailed({ stage, cause });
  const storeGeneration = Effect.gen(function* () {
    const updatedAt = DateTime.formatIso(yield* DateTime.now);
    yield* db
      .insert(relayOwnerTokenGenerations)
      .values({ userId, generation, updatedAt })
      .onConflictDoUpdate({
        target: relayOwnerTokenGenerations.userId,
        set: { generation, updatedAt },
      });
  });

  const stored = yield* db
    .select({ generation: relayOwnerTokenGenerations.generation })
    .from(relayOwnerTokenGenerations)
    .where(eq(relayOwnerTokenGenerations.userId, userId))
    .limit(1)
    .pipe(Effect.mapError(fail("read-generation")));
  if (stored[0] === undefined) {
    // A relay from before this table has no way to know which token made its rows.
    yield* storeGeneration.pipe(Effect.mapError(fail("read-generation")));
    return { outcome: "adopted" } satisfies OwnerTokenRotationResult;
  }
  if (stored[0].generation === generation) {
    return { outcome: "unchanged" } satisfies OwnerTokenRotationResult;
  }

  const activeLink = and(
    eq(relayEnvironmentLinks.userId, userId),
    isNull(relayEnvironmentLinks.revokedAt),
  );
  const activeCredential = isNull(relayEnvironmentCredentials.revokedAt);
  const [links, credentials, allocations] = yield* Effect.all([
    db
      .select({ environmentId: relayEnvironmentLinks.environmentId })
      .from(relayEnvironmentLinks)
      .where(activeLink),
    // Counted now: unlinking revokes each link's own credentials on the way.
    db
      .select({ credentialId: relayEnvironmentCredentials.credentialId })
      .from(relayEnvironmentCredentials)
      .where(activeCredential),
    // An allocation without a link is a release that failed before; the unlink path retries it.
    db
      .select({ environmentId: relayManagedEndpointAllocations.environmentId })
      .from(relayManagedEndpointAllocations)
      .where(eq(relayManagedEndpointAllocations.userId, userId)),
  ]).pipe(Effect.mapError(fail("list-environments")));
  const environmentIds = [...new Set([...links, ...allocations].map((row) => row.environmentId))];

  const tunnelsLeft: Array<string> = [];
  for (const environmentId of environmentIds) {
    yield* unlinkEnvironmentRecord({
      userId,
      environmentId,
      managedEndpointNamespace: config.managedEndpointNamespace,
      // The computer's connector may be the earlier holder's, so it is dropped, not waited out.
      forceDisconnect: true,
    }).pipe(
      Effect.catchTags({
        // The link is revoked before Cloudflare is asked, and the allocation row stays for the
        // reaper and for a later unlink to finish with. The cause can quote an API reply.
        ManagedEndpointDeprovisioningFailed: (error) =>
          Effect.logWarning(
            "Owner token changed: a computer's tunnel was not released and is left for clean-up",
            { environmentId, stage: error.stage },
          ).pipe(Effect.andThen(Effect.sync(() => tunnelsLeft.push(environmentId)))),
      }),
      Effect.mapError(fail("unlink")),
    );
  }

  // A release can fail before its link is revoked. Storing the generation then would leave that
  // computer linked for good, so stop and let the next start try again.
  const stillLinked = yield* db
    .select({ environmentId: relayEnvironmentLinks.environmentId })
    .from(relayEnvironmentLinks)
    .where(activeLink)
    .pipe(Effect.mapError(fail("unlink")));
  if (stillLinked.length > 0) {
    return yield* fail("unlink")(`${stillLinked.length} computer link(s) could not be removed`);
  }

  const removed = yield* transactions
    .withTransaction(
      Effect.gen(function* () {
        const revokedAt = DateTime.formatIso(yield* DateTime.now);
        // With one owner every credential is the owner's, whichever link it was made for.
        yield* db
          .update(relayEnvironmentCredentials)
          .set({ revokedAt, updatedAt: revokedAt })
          .where(activeCredential);
        const liveActivities = yield* db
          .delete(relayLiveActivities)
          .where(eq(relayLiveActivities.userId, userId))
          .returning({ deviceId: relayLiveActivities.deviceId });
        const devices = yield* db
          .delete(relayMobileDevices)
          .where(eq(relayMobileDevices.userId, userId))
          .returning({ deviceId: relayMobileDevices.deviceId });
        yield* storeGeneration;
        return { liveActivities: liveActivities.length, devices: devices.length };
      }),
    )
    .pipe(Effect.mapError(fail("remove-rows")));

  yield* Effect.logWarning(
    `Owner token changed: removed ${removed.devices} phone(s), ${removed.liveActivities} Live Activity registration(s), ${credentials.length} computer credential(s) and ${links.length} computer link(s). Every phone and computer must sign in or link again.`,
  );
  return {
    outcome: "replaced",
    ...removed,
    credentials: credentials.length,
    links: links.length,
    tunnelsLeft,
  } satisfies OwnerTokenRotationResult;
});
