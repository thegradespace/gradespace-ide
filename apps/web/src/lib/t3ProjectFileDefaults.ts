import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ProjectReadFileResult } from "@t3tools/contracts/project";
import {
  T3_PROJECT_FILE_NAME,
  type T3ProjectFile,
  GS_PROJECT_FILE_NAME,
  type ProjectFileName,
} from "@t3tools/contracts/t3ProjectFile";
import { parseT3ProjectFile, pickProjectFileRead } from "@t3tools/shared/t3ProjectFile";
import { executeAtomQuery } from "@t3tools/client-runtime/state/runtime";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import {
  getProjectFileQueryAtom,
  resolveProjectFileQueryData,
} from "~/components/files/projectFilesQueryState";
import { appAtomRegistry } from "~/rpc/atomRegistry";

function toT3ProjectFile(
  environmentId: EnvironmentId,
  workspaceRoot: string,
  results: Readonly<Record<ProjectFileName, ProjectReadFileResult | null>>,
): T3ProjectFile | null {
  const resolve = (name: ProjectFileName) =>
    resolveProjectFileQueryData(environmentId, workspaceRoot, name, results[name]);
  const data = pickProjectFileRead({
    [GS_PROJECT_FILE_NAME]: resolve(GS_PROJECT_FILE_NAME),
    [T3_PROJECT_FILE_NAME]: resolve(T3_PROJECT_FILE_NAME),
  });
  if (data === null || data.truncated) return null;
  return parseT3ProjectFile(data.contents);
}

// Matches the destination read bound used when a draft changes project or machine.
const REFRESH_WAIT_MS = 5_000;

export async function readT3ProjectFile(
  environmentId: EnvironmentId,
  workspaceRoot: string,
  signal?: AbortSignal,
): Promise<T3ProjectFile | null> {
  // A refresh that fails, or stalls on a reconnecting host, keeps the last file read.
  const refreshWait = AbortSignal.timeout(REFRESH_WAIT_MS);
  const read = async (name: ProjectFileName) => {
    const query = getProjectFileQueryAtom(environmentId, workspaceRoot, name);
    const current = appAtomRegistry.get(query);
    const lastRead = Option.getOrNull(AsyncResult.value(current));
    const result = await executeAtomQuery(appAtomRegistry, query, {
      // This read settles on a cached failure and unmounts before revalidate-on-mount can retry it.
      refresh: AsyncResult.isFailure(current) && !current.waiting,
      reportDefect: false,
      reportFailure: false,
      signal:
        lastRead === null
          ? signal
          : AbortSignal.any(signal ? [signal, refreshWait] : [refreshWait]),
    });
    return result._tag === "Success" ? result.value : lastRead;
  };
  const [gs, t3] = await Promise.all([read(GS_PROJECT_FILE_NAME), read(T3_PROJECT_FILE_NAME)]);
  return toT3ProjectFile(environmentId, workspaceRoot, {
    [GS_PROJECT_FILE_NAME]: gs,
    [T3_PROJECT_FILE_NAME]: t3,
  });
}

/** The project's settled gs.json or t3.json, or `undefined` until both have loaded or while a refresh is in flight. */
export function peekT3ProjectFile(
  environmentId: EnvironmentId,
  workspaceRoot: string,
): T3ProjectFile | null | undefined {
  const peek = (name: ProjectFileName) =>
    appAtomRegistry.get(getProjectFileQueryAtom(environmentId, workspaceRoot, name));
  const gs = peek(GS_PROJECT_FILE_NAME);
  const t3 = peek(T3_PROJECT_FILE_NAME);
  if (!AsyncResult.isSuccess(gs) || gs.waiting || !AsyncResult.isSuccess(t3) || t3.waiting) {
    return undefined;
  }
  return toT3ProjectFile(environmentId, workspaceRoot, {
    [GS_PROJECT_FILE_NAME]: gs.value,
    [T3_PROJECT_FILE_NAME]: t3.value,
  });
}
