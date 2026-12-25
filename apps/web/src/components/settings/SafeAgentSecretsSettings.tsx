import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import * as Redacted from "effect/Redacted";
import { T, Var, useGT, useMessages } from "gt-react";
import { TriangleAlertIcon } from "lucide-react";
import { useId, useRef, useState } from "react";

import { useClientSettings } from "../../hooks/useSettings";

import { useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { formatUpcomingTimestamp } from "../../timestampFormat";
import { Alert, AlertDescription } from "../ui/alert";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { ScopedSwitch } from "./ScopedSwitch";
import { SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";
import { useSettingsScope } from "./SettingsScopeContext";
import {
  useScopedSettings,
  useScopedSettingsMixed,
  useUpdateScopedSettings,
} from "./useScopedSettings";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type {
  SafeAgentGrant,
  SafeAgentUnlockFailureCode,
} from "@t3tools/contracts/safeAgentSecrets";

/** Shows only when every machine in scope can run Safe's broker; older servers drop the setting. */
export function SafeAgentSecretsRow() {
  const searchableSetting = useSearchableSetting();
  const { scope, connectedEnvironments } = useSettingsScope();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const mixed = useScopedSettingsMixed(["safeAgentSecrets"]);
  const gt = useGT();
  if (
    scope.kind === "project" ||
    scope.kind === "checkout" ||
    connectedEnvironments.length === 0 ||
    connectedEnvironments.some(
      (environment) => environment.serverConfig?.environment.capabilities.safeAgentSecrets !== true,
    )
  )
    return null;
  return (
    <SettingsRow
      serverScoped
      {...searchableSetting("safe-agent-secrets")}
      settingKeys={["safeAgentSecrets"]}
      description={gt`Agents ask before a command uses secrets from Gradespace Safe, and you answer in the thread. Needs Safe’s gsafe command on this machine. Agents only see masked values.`}
      control={
        <ScopedSwitch
          settingKeys={["safeAgentSecrets"]}
          checked={settings.safeAgentSecrets}
          onCheckedChange={(checked) => updateSettings({ safeAgentSecrets: Boolean(checked) })}
          aria-label={gt`Gradespace Safe agent secrets`}
        />
      }
    >
      {settings.safeAgentSecrets && !mixed ? (
        <div className="mt-2 mb-2 flex flex-col gap-3 border-l-2 border-border/60 ps-3">
          {connectedEnvironments.map((environment) => (
            <SafeAgentSecretsStatus
              key={environment.environmentId}
              environmentId={environment.environmentId}
              label={connectedEnvironments.length > 1 ? environment.label : null}
            />
          ))}
        </div>
      ) : null}
    </SettingsRow>
  );
}

function SafeAgentSecretsStatus(props: {
  readonly environmentId: EnvironmentId;
  readonly label: string | null;
}) {
  const m = useMessages();
  const gt = useGT();
  const { data: state } = useEnvironmentQuery(
    serverEnvironment.safeAgentSecrets({ environmentId: props.environmentId, input: {} }),
    m,
  );
  const stop = useAtomCommand(serverEnvironment.stopSafeAgentSecrets, {
    label: "lock Gradespace Safe agent secrets",
  });
  const revoke = useAtomCommand(serverEnvironment.revokeSafeAgentGrant, {
    label: "revoke Gradespace Safe grant",
  });
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const [unlockOpen, setUnlockOpen] = useState(false);
  if (state === null) return null;

  const canUnlock = state.status === "locked" || state.status === "failed";
  return (
    <div className="flex min-w-0 flex-col gap-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-muted-foreground">
          {props.label === null ? null : (
            <span className="font-medium text-foreground">{props.label}: </span>
          )}
          <SafeAgentSecretsStatusText status={state.status} cliVersion={state.cliVersion} />
        </p>
        {canUnlock ? (
          <Button size="sm" variant="outline" onClick={() => setUnlockOpen(true)}>
            <T>Unlock</T>
          </Button>
        ) : null}
        {state.status === "running" ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => void stop({ environmentId: props.environmentId, input: {} })}
          >
            <T>Lock</T>
          </Button>
        ) : null}
      </div>
      {state.unlockFailure !== null && state.status === "failed" ? (
        <p className="text-destructive-foreground text-xs">
          <SafeAgentUnlockFailureText code={state.unlockFailure} brokerMessage={state.message} />
        </p>
      ) : state.message !== null && (state.status === "failed" || state.status === "locked") ? (
        <p className="text-destructive-foreground text-xs">{state.message}</p>
      ) : null}
      {state.unlockFd === false ? <SafeAgentUpdateHint /> : null}
      {state.secretKeySaved === false ? <SafeAgentSecretKeyNotice /> : null}
      {state.status === "running" && state.grants.length > 0 ? (
        <ul className="flex flex-col gap-1.5" aria-label={gt`Thread approvals`}>
          {state.grants.map((grant) => (
            <SafeAgentGrantItem
              key={grant.grantId}
              grant={grant}
              until={formatUpcomingTimestamp(grant.expiresAt, timestampFormat)}
              onRevoke={() =>
                void revoke({
                  environmentId: props.environmentId,
                  input: { grantId: grant.grantId },
                })
              }
            />
          ))}
        </ul>
      ) : null}
      <SafeAgentUnlockDialog
        environmentId={props.environmentId}
        open={unlockOpen}
        onOpenChange={setUnlockOpen}
        failure={
          state.unlockFailure === null
            ? null
            : { code: state.unlockFailure, brokerMessage: state.message }
        }
      />
    </div>
  );
}

function SafeAgentSecretsStatusText(props: {
  readonly status: string;
  readonly cliVersion: string | null;
}) {
  switch (props.status) {
    case "checking":
      return <T>Looking for Gradespace Safe’s gsafe command.</T>;
    case "not_installed":
      return <T>Gradespace Safe’s gsafe command isn’t installed on this machine.</T>;
    case "unsupported":
      return (
        <T>
          This gsafe (<Var>{props.cliVersion ?? "?"}</Var>) can’t answer agents from the IDE. Update
          Gradespace Safe.
        </T>
      );
    case "locked":
      return <T>Locked. Unlock to answer agents’ requests in their threads.</T>;
    case "starting":
      return <T>Unlocking.</T>;
    case "running":
      return <T>Unlocked. Requests from agents appear in their threads.</T>;
    case "failed":
      return <T>Gradespace Safe stopped.</T>;
    default:
      return <T>Off.</T>;
  }
}

/**
 * Why `gsafe agent serve --unlock-fd` couldn't unlock, by the code on its `unlock_failed` line.
 * `brokerMessage` is the broker's own words, shown only when the code doesn't say enough.
 */
export function SafeAgentUnlockFailureText(props: {
  readonly code: SafeAgentUnlockFailureCode;
  readonly brokerMessage: string | null;
}) {
  switch (props.code) {
    case "secret_key_missing":
      return (
        <T>
          This computer hasn’t saved your Secret Key. Enter it with your master password, or save it
          by running <code>gsafe login --remember-secret-key</code>, then try again.
        </T>
      );
    case "wrong_credentials":
      return (
        <T>
          Gradespace Safe didn’t accept that master password or Secret Key. Check them and try
          again.
        </T>
      );
    case "not_signed_in":
      return (
        <T>
          Nobody is signed in to Gradespace Safe on this computer. Run <code>gsafe login</code> in a
          terminal, then try again.
        </T>
      );
    case "bad_input":
      return <T>Gradespace Safe couldn’t read the password from the IDE. Try again.</T>;
    case "failed":
      return props.brokerMessage === null ? (
        <T>Gradespace Safe couldn’t unlock. Try again.</T>
      ) : (
        <T>
          Gradespace Safe couldn’t unlock: <Var>{props.brokerMessage}</Var>. Try again.
        </T>
      );
  }
}

/** gsafe before 0.3.0 can only be unlocked through its own prompt. */
export function SafeAgentUpdateHint() {
  return (
    <p className="text-xs text-muted-foreground">
      <T>Update gsafe to 0.3.0 or later so the IDE can unlock it through a private pipe.</T>
    </p>
  );
}

/**
 * Shown when Safe's broker says this computer hasn't saved the account's Secret Key (protocol
 * version 2): the person has to type it each time they unlock. Wording follows Safe's own.
 */
export function SafeAgentSecretKeyNotice() {
  return (
    <Alert variant="warning" size="compact" role="note">
      <TriangleAlertIcon aria-hidden />
      <AlertDescription>
        <p>
          <T>
            This computer hasn’t saved your Secret Key, so you need to type it each time you unlock.
            To save it, run <code>gsafe login --remember-secret-key</code>.
          </T>
        </p>
      </AlertDescription>
    </Alert>
  );
}

/** One "Allow for this thread" grant; `until` is when it ends, ready to read. */
export function SafeAgentGrantItem(props: {
  readonly grant: SafeAgentGrant;
  readonly until: string;
  readonly onRevoke: () => void;
}) {
  const { grant } = props;
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 px-2.5 py-1.5">
      <span className="min-w-0 text-xs">
        <T>
          <Var>{grant.agent}</Var> may use <Var>{grant.keys.join(", ")}</Var> from{" "}
          <Var>{grant.projectId}</Var> <Var>{grant.env}</Var> in this thread until{" "}
          <Var>{props.until}</Var>
        </T>
      </span>
      <Button size="xs" variant="ghost" onClick={props.onRevoke}>
        <T>Revoke</T>
      </Button>
    </li>
  );
}

function SafeAgentUnlockDialog(props: {
  readonly environmentId: EnvironmentId;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  /** Why the last unlock failed, when the broker said; the person can fix it and try again. */
  readonly failure: {
    readonly code: SafeAgentUnlockFailureCode;
    readonly brokerMessage: string | null;
  } | null;
}) {
  const gt = useGT();
  const formId = useId();
  const unlock = useAtomCommand(serverEnvironment.unlockSafeAgentSecrets, {
    label: "unlock Gradespace Safe agent secrets",
    reportFailure: false,
  });
  const [masterPassword, setMasterPassword] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const close = () => {
    setMasterPassword("");
    setSecretKey("");
    setError(null);
    props.onOpenChange(false);
  };

  const submit = async () => {
    if (inFlight.current || masterPassword.length === 0) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const result = await unlock({
      environmentId: props.environmentId,
      input: {
        masterPassword: Redacted.make(masterPassword),
        ...(secretKey.trim().length > 0 ? { secretKey: Redacted.make(secretKey.trim()) } : {}),
      },
    }).finally(() => {
      inFlight.current = false;
      setBusy(false);
    });
    if (result._tag === "Success") return close();
    if (isAtomCommandInterrupted(result)) return;
    const failure = squashAtomCommandFailure(result);
    setError(failure instanceof Error ? failure.message : gt`Couldn’t unlock Gradespace Safe.`);
  };

  return (
    <Dialog
      open={props.open}
      onOpenChange={(next) => {
        if (!next) close();
        else props.onOpenChange(true);
      }}
    >
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            <T>Unlock Gradespace Safe</T>
          </DialogTitle>
          <DialogDescription>
            <T>
              Starts Safe’s agent broker on this machine so you can answer agents here. The IDE
              passes your password to gsafe once and doesn’t keep it.
            </T>
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <form
            id={formId}
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor={`${formId}-password`}>
                <T>Master password</T>
              </Label>
              <Input
                id={`${formId}-password`}
                type="password"
                autoComplete="off"
                value={masterPassword}
                onChange={(event) => setMasterPassword(event.target.value)}
                autoFocus={props.failure?.code !== "secret_key_missing"}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`${formId}-secret-key`}>
                <T>Secret Key (if this machine hasn’t saved it)</T>
              </Label>
              <Input
                id={`${formId}-secret-key`}
                type="password"
                autoComplete="off"
                value={secretKey}
                onChange={(event) => setSecretKey(event.target.value)}
                autoFocus={props.failure?.code === "secret_key_missing"}
              />
            </div>
            {error === null ? null : (
              <p role="alert" className="text-destructive-foreground text-sm">
                {props.failure === null ? (
                  error
                ) : (
                  <SafeAgentUnlockFailureText
                    code={props.failure.code}
                    brokerMessage={props.failure.brokerMessage}
                  />
                )}
              </p>
            )}
          </form>
        </DialogPanel>
        <DialogFooter variant="bare">
          <Button variant="outline" onClick={close}>
            <T>Cancel</T>
          </Button>
          <Button type="submit" form={formId} disabled={busy || masterPassword.length === 0}>
            {busy ? <T>Unlocking</T> : <T>Unlock</T>}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
