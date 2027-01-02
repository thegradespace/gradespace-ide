import type {
  ComputerPairingAction,
  ComputerPairingFailure,
  ComputerPairingRequest,
  ComputerPairingView,
  ConnectLinkAccess,
} from "@t3tools/contracts/computerPairing";
import type { ServerConfig } from "@t3tools/contracts/server";
import { type M, msg, type Msg } from "gt-i18n";

import { offersLinkedEnvironments } from "./linkRequest.ts";

export const offersAddComputer = (
  config: Pick<ServerConfig, "environment" | "managedPolicy"> | null | undefined,
): boolean =>
  offersLinkedEnvironments(config) && config?.environment.capabilities.addComputer === true;

export interface PairingChoices {
  /** What agents on a computer that may use the other are allowed to do there. */
  readonly access: ConnectLinkAccess;
  /** Whether the added computer may use this one too. */
  readonly bothWays: boolean;
}

export const DEFAULT_PAIRING_CHOICES: PairingChoices = {
  access: "approval-required",
  bothWays: false,
};

export const PAIRING_ACCESS_CHOICES: ReadonlyArray<{
  readonly access: ConnectLinkAccess;
  readonly label: string;
  readonly description: string;
}> = [
  {
    access: "approval-required",
    label: msg("Ask for approval"),
    description: msg("They ask you before making changes."),
  },
  {
    access: "read-only",
    label: msg("Read only"),
    description: msg("Read projects and threads. Cannot start, message or change anything."),
  },
];

export interface PairingButton {
  readonly label: string;
  readonly tone: "primary" | "secondary" | "danger";
  readonly action: ComputerPairingAction;
}

/** One step of "Add a computer", worded the same in every app. */
export interface PairingScreen {
  readonly title: string;
  readonly lines: ReadonlyArray<string>;
  readonly problem: boolean;
  /** Something is under way on the other computer or the relay. */
  readonly waiting: string | null;
  readonly code: { readonly value: string; readonly caption: string } | null;
  /** The choices to offer beside the code, when this computer adds another. */
  readonly choices: {
    readonly direction: string;
    readonly accessTitle: string;
    /** Absent where the user is not at this computer, which alone may let others use it. */
    readonly bothWays: { readonly title: string; readonly description: string } | null;
  } | null;
  readonly note: string | null;
  readonly buttons: ReadonlyArray<PairingButton>;
}

const FAILURES: Record<ComputerPairingFailure, string | Msg> = {
  "timed-out": msg(
    "The other computer did not answer in time. Press Add another computer on one, and Add this computer on the other, then try again.",
  ),
  declined: msg("It was turned down on the other computer. Nothing was shared."),
  full: msg("Too many computers are asking at once. Wait a few minutes, then try again."),
  "tunnel-limit": msg(
    "GS Connect already has as many computers as it allows. Remove one you no longer use, then try again.",
  ),
  unreachable: msg("GS Connect could not be reached. Check the internet connection and try again."),
  "not-genuine": msg(
    "What arrived does not match the other computer, so this was stopped. Nothing was shared. Try again.",
  ),
  "link-failed": msg(
    "The computers could not be linked. Check that Gradespace IDE is open on both, then try again.",
  ),
};

const BLANK = {
  lines: [],
  problem: false,
  waiting: null,
  code: null,
  choices: null,
  note: null,
  buttons: [],
} satisfies Partial<PairingScreen>;

/**
 * What closing the screen does, if anything. Leaving also stops listening, so nobody can ask while
 * nobody is looking, but a pair both people agreed to still finishes.
 */
export const actionOnLeaving = (view: ComputerPairingView | null): ComputerPairingAction | null =>
  view === null || view.state.stage === "idle" || view.state.stage === "linking"
    ? null
    : { action: "cancel" };

/** The request on screen: the first whose code is known. Turning it down shows the next. */
const shownRequest = (requests: ReadonlyArray<ComputerPairingRequest>) =>
  requests.find(
    (request): request is ComputerPairingRequest & { readonly code: string } =>
      request.code !== null,
  );

export function pairingScreen(
  { state, here }: ComputerPairingView,
  self: { readonly environmentId: string; readonly label: string },
  choices: PairingChoices,
  resolve: M,
): PairingScreen {
  const button = (
    label: string | Msg,
    action: ComputerPairingAction,
    tone: PairingButton["tone"] = "secondary",
  ): PairingButton => ({ label: resolve(label), tone, action });
  const cancel = button(msg({ context: "verb, stops adding a computer" })`Cancel`, {
    action: "cancel",
  });
  /** Two computers may share a name, and a person has to see which one they let in. */
  const other = (label: string) =>
    label === self.label ? resolve(msg`${{ computer: label }} (the other computer)`) : label;
  const canUse = (from: string, to: string) =>
    resolve(msg`Agents on ${{ from }} can work on ${{ to }}`);
  const directions = (label: string, grants: ReadonlyArray<{ readonly controller: string }>) =>
    grants.map(({ controller }) =>
      controller === self.environmentId
        ? canUse(self.label, other(label))
        : canUse(other(label), self.label),
    );

  switch (state.stage) {
    case "idle": {
      const title = resolve(msg("Add a computer"));
      if (!state.available) {
        return {
          ...BLANK,
          title,
          lines: [resolve(msg("This version of Gradespace IDE cannot add computers this way."))],
        };
      }
      const ask = button(
        msg("Add this computer"),
        { action: "ask" },
        state.onConnect ? "secondary" : "primary",
      );
      return state.onConnect
        ? {
            ...BLANK,
            title,
            lines: [
              resolve(
                msg`Use ${{ computer: self.label }} together with your other computers. Nothing is shared until you approve it on both.`,
              ),
            ],
            buttons: [button(msg("Add another computer"), { action: "listen" }, "primary"), ask],
          }
        : {
            ...BLANK,
            title: resolve(msg`Use ${{ computer: self.label }} with your other computers`),
            lines: [
              resolve(
                msg(
                  "It asks a computer you already use. Nothing is shared until you approve it there and here.",
                ),
              ),
            ],
            buttons: [ask],
          };
    }
    case "listening": {
      const request = shownRequest(state.requests);
      if (request === undefined) {
        return {
          ...BLANK,
          title: resolve(msg("Add a computer")),
          lines: [
            resolve(
              msg(
                "Open Gradespace IDE on the other computer. In Settings → Environments, choose Add a computer, then Add this computer. It will appear here by itself.",
              ),
            ),
          ],
          waiting: resolve(msg("Waiting for your computer")),
          note: resolve(msg`Stops listening in ${{ minutes: state.minutesLeft }} min`),
          buttons: [cancel],
        };
      }
      const { sessionId, label, os, code } = request;
      return {
        ...BLANK,
        title: resolve(msg("Is this your computer?")),
        lines: [
          resolve(msg`Check that ${{ computer: label }} is showing the same code.`),
          ...(os === "" ? [] : [os]),
        ],
        code: { value: code, caption: resolve(msg`${{ computer: label }} should show this code`) },
        choices: {
          direction: canUse(self.label, other(label)),
          accessTitle: resolve(msg("What agents may do")),
          bothWays: here
            ? {
                title: canUse(other(label), self.label),
                description: resolve(msg("Off unless you need it")),
              }
            : null,
        },
        buttons: [
          button(
            msg("Codes match, add"),
            {
              action: "approve",
              sessionId,
              code,
              access: choices.access,
              ...(here && choices.bothWays ? { reverseAccess: choices.access } : {}),
            },
            "primary",
          ),
          button(msg("Not my computer"), { action: "reject", sessionId }, "danger"),
        ],
      };
    }
    case "waiting-for-yes":
      return {
        ...BLANK,
        title: resolve(msg`Now allow it on ${{ computer: state.label }}`),
        lines: directions(state.label, state.grants),
        waiting: resolve(msg`Waiting for you to allow this on ${{ computer: state.label }}`),
        code: {
          value: state.code,
          caption: resolve(msg`${{ computer: state.label }} should show this code`),
        },
        buttons: [cancel],
      };
    case "asking":
      return {
        ...BLANK,
        title: resolve(msg("Looking for your other computer")),
        lines: [
          resolve(
            msg(
              "On a computer you already use, open Settings → Environments, choose Add a computer, then Add another computer.",
            ),
          ),
        ],
        waiting: resolve(msg("Waiting for your other computer")),
        buttons: [cancel],
      };
    case "comparing":
      return {
        ...BLANK,
        title: resolve(msg`Check the code on ${{ computer: state.label }}`),
        lines: [
          resolve(
            msg`If ${{ computer: state.label }} shows the same code, approve it there. If not, cancel.`,
          ),
        ],
        waiting: resolve(msg`Waiting for you to approve this on ${{ computer: state.label }}`),
        code: { value: state.code, caption: resolve(msg("This computer's code")) },
        buttons: [cancel],
      };
    case "confirming": {
      const incoming = state.grants.find(({ controlled }) => controlled === self.environmentId);
      const lines = [
        ...directions(state.label, state.grants),
        ...(incoming === undefined
          ? []
          : [
              incoming.access === "read-only"
                ? resolve(msg("They can read projects and threads here, and change nothing."))
                : resolve(msg("They will ask you before making changes.")),
            ]),
      ];
      const code = {
        value: state.code,
        caption: resolve(msg("Same code on both? Then it is safe to allow.")),
      };
      const title = resolve(
        msg`Let ${{ computer: state.label }} use ${{ thisComputer: self.label }}?`,
      );
      const refuse = button(msg("Don't allow"), { action: "cancel" });
      return here
        ? {
            ...BLANK,
            title,
            lines,
            code,
            note: resolve(
              msg(
                "Only allow a computer that is yours. You can remove it at any time, from either computer.",
              ),
            ),
            buttons: [
              button(
                msg({ context: "verb, lets another computer use this one" })`Allow`,
                { action: "allow", code: state.code },
                "primary",
              ),
              refuse,
            ],
          }
        : {
            ...BLANK,
            title,
            lines,
            code,
            waiting: resolve(
              msg`Press Allow on ${{ thisComputer: self.label }} itself. It cannot be done from another device.`,
            ),
            buttons: [refuse],
          };
    }
    case "linking":
      return {
        ...BLANK,
        title: resolve(msg`Adding ${{ computer: state.label }}`),
        waiting: resolve(msg("This usually takes a few seconds")),
        buttons: [cancel],
      };
    case "added":
      return {
        ...BLANK,
        title: resolve(msg`${{ computer: state.label }} is added`),
        lines: directions(state.label, state.grants),
        buttons: [
          button(
            msg({ context: "verb, closes a finished step" })`Done`,
            { action: "cancel" },
            "primary",
          ),
        ],
      };
    case "failed":
      return {
        ...BLANK,
        title: resolve(msg("The computer was not added")),
        lines: [resolve(FAILURES[state.reason])],
        problem: true,
        buttons: [button(msg("Start again"), { action: "cancel" }, "primary")],
      };
  }
}
