import { useAtomValue } from "@effect/atom-react";
import {
  actionOnLeaving,
  DEFAULT_PAIRING_CHOICES,
  offersAddComputer,
  PAIRING_ACCESS_CHOICES,
  type PairingScreen,
  pairingScreen,
} from "@t3tools/client-runtime/computer-pairing";
import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ComputerPairingAction, ConnectLinkAccess } from "@t3tools/contracts/computerPairing";
import { T, useGT, useMessages } from "gt-react";
import { useId, useState } from "react";

import { useEnvironment } from "~/state/environments";
import { peerLinkEnvironment } from "~/state/peerLinks";
import { useEnvironmentQuery } from "~/state/query";
import { useAtomCommand } from "~/state/use-atom-command";
import { Alert, AlertDescription, AlertTitle } from "../ui/alert";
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
import { Radio, RadioGroup } from "../ui/radio-group";
import { Spinner } from "../ui/spinner";
import { Switch } from "../ui/switch";

export function AddComputerAction({ environmentId }: { readonly environmentId: EnvironmentId }) {
  const [open, setOpen] = useState(false);
  const canAdd = useAtomValue(peerLinkEnvironment.addComputerStep.permissionAtom(environmentId));
  const config = useEnvironment(environmentId)?.serverConfig;
  // A dropped connection hides what the computer offers, but must not close a pairing under way.
  if (!open && (!canAdd || !offersAddComputer(config))) return null;
  return (
    <>
      <Button type="button" size="xs" variant="outline" onClick={() => setOpen(true)}>
        <T>Add a computer</T>
      </Button>
      {open ? (
        <AddComputerDialog environmentId={environmentId} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

function AddComputerDialog({
  environmentId,
  onClose,
}: {
  readonly environmentId: EnvironmentId;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const environment = useEnvironment(environmentId);
  const view = useEnvironmentQuery(peerLinkEnvironment.addComputer({ environmentId, input: {} }));
  const step = useAtomCommand(peerLinkEnvironment.addComputerStep, { label: "add a computer" });
  const [choices, setChoices] = useState(DEFAULT_PAIRING_CHOICES);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: ComputerPairingAction) => {
    setBusy(true);
    setError(null);
    const result = await step({ environmentId, input: action });
    setBusy(false);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      setError(errorDisplayMessage(squashAtomCommandFailure(result), m));
    }
  };
  const close = () => {
    const leaving = actionOnLeaving(view.data);
    if (leaving !== null) void run(leaving);
    onClose();
  };
  const screen =
    view.data === null
      ? null
      : pairingScreen(
          view.data,
          { environmentId, label: environment?.label ?? gt`this computer` },
          choices,
          m,
        );
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>{screen?.title ?? gt`Add a computer`}</DialogTitle>
          {screen === null || screen.problem
            ? null
            : screen.lines.map((line) => (
                <DialogDescription key={line} dir="auto">
                  {line}
                </DialogDescription>
              ))}
        </DialogHeader>
        <DialogPanel>
          <div className="space-y-4">
            {view.error !== null ? (
              <Alert variant="error">
                <AlertTitle>
                  <T>This computer did not answer</T>
                </AlertTitle>
                <AlertDescription>{view.error}</AlertDescription>
              </Alert>
            ) : screen === null ? (
              <Spinner size="md" tone="muted" />
            ) : (
              <StepBody screen={screen} choices={choices} onChoose={setChoices} disabled={busy} />
            )}
            {error === null ? null : (
              <Alert variant="error">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
          </div>
        </DialogPanel>
        {screen === null ? null : (
          <DialogFooter>
            {screen.buttons.toReversed().map(({ label, tone, action }) => (
              <Button
                key={label}
                variant={
                  tone === "primary"
                    ? "default"
                    : tone === "danger"
                      ? "destructive-outline"
                      : "outline"
                }
                disabled={busy}
                onClick={() => {
                  if (view.data?.state.stage === "added") close();
                  else void run(action);
                }}
              >
                {label}
              </Button>
            ))}
          </DialogFooter>
        )}
      </DialogPopup>
    </Dialog>
  );
}

function StepBody({
  screen,
  choices,
  onChoose,
  disabled,
}: {
  readonly screen: PairingScreen;
  readonly choices: typeof DEFAULT_PAIRING_CHOICES;
  readonly onChoose: (choices: typeof DEFAULT_PAIRING_CHOICES) => void;
  readonly disabled: boolean;
}) {
  const m = useMessages();
  const accessId = useId();
  return (
    <>
      {screen.problem ? (
        <Alert variant="error">
          <AlertDescription>{screen.lines.join(" ")}</AlertDescription>
        </Alert>
      ) : null}
      {screen.code === null ? null : (
        <div className="rounded-lg border px-4 py-5 text-center">
          <p dir="ltr" className="font-mono text-3xl font-semibold tracking-widest">
            {screen.code.value}
          </p>
          <p dir="auto" className="mt-2 text-xs text-muted-foreground">
            {screen.code.caption}
          </p>
        </div>
      )}
      {screen.choices === null ? null : (
        <>
          <p dir="auto" className="text-sm font-medium">
            {screen.choices.direction}
          </p>
          {screen.choices.bothWays === null ? null : (
            <label className="flex items-center gap-3 text-sm">
              <span className="min-w-0 flex-1">
                <span dir="auto" className="block font-medium">
                  {screen.choices.bothWays.title}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {screen.choices.bothWays.description}
                </span>
              </span>
              <Switch
                checked={choices.bothWays}
                disabled={disabled}
                onCheckedChange={(bothWays) => onChoose({ ...choices, bothWays })}
              />
            </label>
          )}
          <div className="space-y-2">
            <span id={accessId} className="block text-xs font-medium">
              {screen.choices.accessTitle}
            </span>
            <RadioGroup
              aria-labelledby={accessId}
              value={choices.access}
              disabled={disabled}
              onValueChange={(access) =>
                onChoose({ ...choices, access: access as ConnectLinkAccess })
              }
            >
              {PAIRING_ACCESS_CHOICES.map(({ access, label, description }) => (
                <label
                  key={access}
                  className="flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-sm"
                >
                  <Radio value={access} />
                  <span>
                    <span className="block font-medium">{m(label)}</span>
                    <span className="block text-xs text-muted-foreground">{m(description)}</span>
                  </span>
                </label>
              ))}
            </RadioGroup>
          </div>
        </>
      )}
      {screen.waiting === null ? null : (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner size="sm" aria-hidden />
          <span dir="auto">{screen.waiting}</span>
        </p>
      )}
      {screen.note === null ? null : <p className="text-xs text-muted-foreground">{screen.note}</p>}
    </>
  );
}
