import {
  pairingCode,
  type PairingComputer,
} from "@t3tools/shared/computerPairing";
import * as Base64Url from "effect/encoding/Base64Url";
import * as Result from "effect/Result";

/**
 * The owner relay's "Add a computer" window. Asking to join needs no credential, so the relay
 * takes requests only while the owner has a window open, and only a few of them.
 *
 * Kept in memory: the owner relay is one process, and a restart only means opening the window
 * again. The relay carries these messages but is not trusted with them. Both computers work out
 * the code themselves and check each other's signed terms; the checks here only drop bad requests
 * early.
 */

export const JOIN_WINDOW_MS = 10 * 60_000;
export const MAX_JOIN_REQUESTS = 5;
const SESSION_ID_BYTES = 32;

export interface JoinRequest {
  /** Random, chosen by the joining computer. Knowing it is what lets that computer follow up. */
  readonly sessionId: string;
  readonly joining: PairingComputer;
  /** What the computer calls itself. Unverified: only the code says which computer it is. */
  readonly label: string;
  readonly os: string;
  readonly commitment: string;
}

/** What each side has sent so far. A later stage always holds the earlier ones' messages. */
export type JoinProgress =
  | { readonly stage: "asked" }
  | { readonly stage: "answered"; readonly approvingNonce: string }
  | { readonly stage: "revealed"; readonly approvingNonce: string; readonly joiningNonce: string }
  | {
      readonly stage: "approved" | "accepted";
      readonly approvingNonce: string;
      readonly joiningNonce: string;
      /** The approver's signature over the terms, and the terms, for the joining computer to check. */
      readonly approval: string;
      /** The joining computer's signature over the same terms: the last yes, given on it. */
      readonly acceptance?: string;
    };

export interface JoinEntry {
  readonly request: JoinRequest;
  readonly progress: JoinProgress;
}

export type JoinRefusal = "closed" | "full" | "invalid" | "unknown" | "out-of-order";
export type JoinResult =
  | { readonly ok: true; readonly entry: JoinEntry; readonly approving: PairingComputer }
  | { readonly ok: false; readonly reason: JoinRefusal };

interface OpenWindow {
  readonly approving: PairingComputer;
  readonly closesAt: number;
  readonly entries: Map<string, JoinEntry>;
  /** The request the owner approved. Nobody else can ask or be approved after it. */
  approved: string | null;
}

const refuse = (reason: JoinRefusal): JoinResult => ({ ok: false, reason });

const isSessionId = (value: string) => {
  const decoded = Base64Url.decode(value);
  return Result.isSuccess(decoded) && decoded.success.length === SESSION_ID_BYTES;
};

/** One owner's window. Callers check the owner's credential for the methods under "Owner". */
export function makeJoinWindow(now: () => number) {
  let current: OpenWindow | null = null;

  const live = () => {
    if (current !== null && current.closesAt <= now()) current = null;
    return current;
  };

  /** Moves a request on, but only from the one stage that step follows. */
  const advance = (
    sessionId: string,
    from: JoinProgress["stage"],
    next: (entry: JoinEntry, window: OpenWindow) => JoinProgress | null,
  ): JoinResult => {
    const window = live();
    if (window === null) return refuse("closed");
    const entry = window.entries.get(sessionId);
    if (entry === undefined) return refuse("unknown");
    if (entry.progress.stage !== from) return refuse("out-of-order");
    const progress = next(entry, window);
    if (progress === null) {
      window.entries.delete(sessionId);
      return refuse("invalid");
    }
    const moved = { request: entry.request, progress };
    window.entries.set(sessionId, moved);
    return { ok: true, entry: moved, approving: window.approving };
  };

  return {
    // Owner

    /** Opens a new window for the computer that will approve, dropping any earlier one. */
    open: (approving: PairingComputer): { readonly closesAt: number } => {
      current = { approving, closesAt: now() + JOIN_WINDOW_MS, entries: new Map(), approved: null };
      return { closesAt: current.closesAt };
    },
    close: () => {
      current = null;
    },
    list: (): ReadonlyArray<JoinEntry> => [...(live()?.entries.values() ?? [])],
    answer: (sessionId: string, approvingNonce: string) =>
      advance(sessionId, "asked", () => ({ stage: "answered", approvingNonce })),
    reject: (sessionId: string) => {
      live()?.entries.delete(sessionId);
    },
    approve: (sessionId: string, approval: string): JoinResult => {
      const moved = advance(sessionId, "revealed", ({ progress }) =>
        progress.stage === "revealed" ? { ...progress, stage: "approved", approval } : null,
      );
      if (moved.ok && current !== null) {
        current.approved = sessionId;
        for (const other of current.entries.keys()) {
          if (other !== sessionId) current.entries.delete(other);
        }
      }
      return moved;
    },

    // Joining computer

    ask: (request: JoinRequest): JoinResult => {
      const window = live();
      if (window === null || window.approved !== null) return refuse("closed");
      if (!isSessionId(request.sessionId) || window.entries.has(request.sessionId)) {
        return refuse("invalid");
      }
      if (window.entries.size >= MAX_JOIN_REQUESTS) return refuse("full");
      const entry: JoinEntry = { request, progress: { stage: "asked" } };
      window.entries.set(request.sessionId, entry);
      return { ok: true, entry, approving: window.approving };
    },
    /** One try: a nonce that is not the one committed to ends the request. */
    reveal: (sessionId: string, joiningNonce: string) =>
      advance(sessionId, "answered", ({ request, progress }, window) =>
        progress.stage === "answered" &&
        pairingCode({
          sessionId,
          joining: request.joining,
          joiningNonce,
          commitment: request.commitment,
          approving: window.approving,
          approvingNonce: progress.approvingNonce,
        }) !== null
          ? { stage: "revealed", approvingNonce: progress.approvingNonce, joiningNonce }
          : null,
      ),
    accept: (sessionId: string, acceptance: string) =>
      advance(sessionId, "approved", ({ progress }) =>
        progress.stage === "approved" ? { ...progress, stage: "accepted", acceptance } : null,
      ),
    follow: (sessionId: string): JoinResult => {
      const window = live();
      if (window === null) return refuse("closed");
      const entry = window.entries.get(sessionId);
      return entry === undefined
        ? refuse("unknown")
        : { ok: true, entry, approving: window.approving };
    },
  };
}
