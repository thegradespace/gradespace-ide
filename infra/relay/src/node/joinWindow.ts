import type {
  JoinComputer,
  JoinEntry,
  JoinGrant,
  JoinProgress,
  JoinRefusal,
} from "@t3tools/contracts/computerJoin";
import { pairingCode, type PairingComputer } from "@t3tools/shared/computerPairing";
import { hostKeyThumbprint } from "@t3tools/shared/hostRequest";

/**
 * Asking to join needs no credential, so the relay takes a few requests only while the owner has a
 * window open. It is not trusted with them: both computers work out the code and check each other's
 * signed terms, so the checks here only drop bad requests early. In memory: a restart closes it.
 */

export const JOIN_WINDOW_MS = 10 * 60_000;
export const MAX_JOIN_REQUESTS = 5;
/** Leaves room for the owner's own computer when another network fills its share. */
export const MAX_JOIN_REQUESTS_PER_NETWORK = 2;

export type JoinResult =
  | { readonly ok: true; readonly entry: JoinEntry; readonly approving: JoinComputer }
  | { readonly ok: false; readonly reason: JoinRefusal };

interface OpenWindow {
  readonly approving: JoinComputer;
  readonly closesAt: number;
  readonly entries: Map<string, { readonly entry: JoinEntry; readonly network: string }>;
  /** The request the owner approved. Nobody else can ask or be approved after it. */
  approved: string | null;
}

const refuse = (reason: JoinRefusal): JoinResult => ({ ok: false, reason });

const identity = ({ environmentId, publicKey }: JoinComputer): PairingComputer | null => {
  const keyThumbprint = hostKeyThumbprint(publicKey);
  return keyThumbprint === null ? null : { environmentId, keyThumbprint };
};

/** Terms may only name the two computers, each controlling the other at most once. */
const grantsFit = (grants: ReadonlyArray<JoinGrant>, one: string, other: string) =>
  new Set(grants.map((grant) => grant.controller)).size === grants.length &&
  grants.every(
    ({ controller, controlled }) =>
      (controller === one && controlled === other) || (controller === other && controlled === one),
  );

/** Who shares one connection: an IPv4 address, or the /64 a single IPv6 customer can move within. */
export const networkOf = (address: string | undefined): string => {
  if (address === undefined) return "unknown";
  if (!address.includes(":") || address.includes(".")) return address;
  const [head = "", tail] = address.split("::");
  const groups = (part: string | undefined) => (part ? part.split(":") : []);
  const [front, back] = [groups(head), groups(tail)];
  const zeros = Array.from({ length: Math.max(0, 8 - front.length - back.length) }, () => "0");
  return [...front, ...zeros, ...back]
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/u, "").toLowerCase())
    .join(":");
};

/** One owner's window. The approver's methods take the computer its credential belongs to. */
export function makeJoinWindow(now: () => number) {
  let current: OpenWindow | null = null;

  const live = () => {
    if (current !== null && current.closesAt <= now()) current = null;
    return current;
  };
  const openedBy = (approver: string) => {
    const window = live();
    return window?.approving.environmentId === approver ? window : null;
  };

  /** Moves a request on, but only from the one stage that step follows. */
  const advance = <Stage extends JoinProgress["stage"]>(
    window: OpenWindow | null,
    sessionId: string,
    from: Stage,
    next: (
      progress: Extract<JoinProgress, { readonly stage: Stage }>,
      entry: JoinEntry,
      window: OpenWindow,
    ) => JoinProgress | null,
  ): JoinResult => {
    if (window === null) return refuse("closed");
    const held = window.entries.get(sessionId);
    if (held === undefined) return refuse("unknown");
    const { entry } = held;
    if (entry.progress.stage !== from) return refuse("out-of-order");
    const progress = next(
      entry.progress as Extract<JoinProgress, { readonly stage: Stage }>,
      entry,
      window,
    );
    if (progress === null) {
      window.entries.delete(sessionId);
      return refuse("invalid");
    }
    const moved = { ...entry, progress };
    window.entries.set(sessionId, { ...held, entry: moved });
    return { ok: true, entry: moved, approving: window.approving };
  };

  return {
    // The approving computer

    /** Opens a new window for the computer that will approve, dropping any earlier one. */
    open: (approving: JoinComputer) => {
      current = { approving, closesAt: now() + JOIN_WINDOW_MS, entries: new Map(), approved: null };
    },
    close: (approver: string) => {
      if (openedBy(approver) !== null) current = null;
    },
    list: (approver: string) => {
      const window = openedBy(approver);
      return {
        closesInMs: window === null ? null : window.closesAt - now(),
        entries: [...(window?.entries.values() ?? [])].map(({ entry }) => entry),
      };
    },
    answer: (approver: string, sessionId: string, approvingNonce: string) =>
      advance(openedBy(approver), sessionId, "asked", () => ({
        stage: "answered",
        approvingNonce,
      })),
    reject: (approver: string, sessionId: string) => {
      openedBy(approver)?.entries.delete(sessionId);
    },
    approve: (
      approver: string,
      sessionId: string,
      approval: { readonly grants: ReadonlyArray<JoinGrant>; readonly approval: string },
    ): JoinResult => {
      const window = openedBy(approver);
      const moved = advance(window, sessionId, "revealed", (progress, entry) =>
        grantsFit(approval.grants, approver, entry.joining.environmentId)
          ? { ...progress, ...approval, stage: "approved" }
          : null,
      );
      if (moved.ok && window !== null) {
        window.approved = sessionId;
        for (const other of window.entries.keys()) {
          if (other !== sessionId) window.entries.delete(other);
        }
      }
      return moved;
    },

    // The joining computer

    ask: (
      request: Pick<JoinEntry, "sessionId" | "joining" | "commitment">,
      network: string,
    ): JoinResult => {
      const window = live();
      if (window === null || window.approved !== null) return refuse("closed");
      if (identity(request.joining) === null || window.entries.has(request.sessionId)) {
        return refuse("invalid");
      }
      const sameNetwork = [...window.entries.values()].filter((held) => held.network === network);
      if (
        window.entries.size >= MAX_JOIN_REQUESTS ||
        sameNetwork.length >= MAX_JOIN_REQUESTS_PER_NETWORK
      ) {
        return refuse("full");
      }
      const entry: JoinEntry = { ...request, progress: { stage: "asked" } };
      window.entries.set(request.sessionId, { entry, network });
      return { ok: true, entry, approving: window.approving };
    },
    /** One try: a nonce that is not the one committed to ends the request. */
    reveal: (sessionId: string, joiningNonce: string) =>
      advance(live(), sessionId, "answered", ({ approvingNonce }, entry, { approving }) => {
        const [joiningId, approvingId] = [identity(entry.joining), identity(approving)];
        if (joiningId === null || approvingId === null) return null;
        const code = pairingCode({
          sessionId,
          joining: joiningId,
          joiningNonce,
          commitment: entry.commitment,
          approving: approvingId,
          approvingNonce,
        });
        return code === null ? null : { stage: "revealed", approvingNonce, joiningNonce };
      }),
    accept: (sessionId: string, acceptance: string) =>
      advance(live(), sessionId, "approved", (progress) => ({
        ...progress,
        stage: "accepted",
        acceptance,
      })),
    linked: (
      sessionId: string,
      urls: { readonly joiningUrl: string; readonly approvingUrl: string },
    ) =>
      advance(live(), sessionId, "accepted", (progress) => ({
        ...progress,
        ...urls,
        stage: "linked",
      })),
    withdraw: (sessionId: string) => {
      live()?.entries.delete(sessionId);
    },
    follow: (sessionId: string): JoinResult => {
      const window = live();
      if (window === null) return refuse("closed");
      const held = window.entries.get(sessionId);
      return held === undefined
        ? refuse("unknown")
        : { ok: true, entry: held.entry, approving: window.approving };
    },
  };
}
