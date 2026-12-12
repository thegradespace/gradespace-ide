import { useGT } from "gt-react";
import { useState, type FormEvent } from "react";

import {
  removeOwnerToken,
  saveOwnerToken,
  useOwnerCredentialStatus,
  type SaveOwnerTokenResult,
} from "../../cloud/ownerAccount";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { Button } from "../ui/button";
import { SecretInput } from "./SecretInput";
import { SettingsRow, SettingsSection } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

/**
 * Desktop builds without accounts: the owner token signs this app in to the relay, so it lists
 * the owner's other computers and opens them through their own addresses, without Tailscale.
 */
export function ConnectOwnerTokenSection() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const status = useOwnerCredentialStatus();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  const failureMessage = (result: Exclude<SaveOwnerTokenResult, "saved">) => {
    switch (result) {
      case "invalid":
        return gt`That doesn't look like an owner token. Paste it again without spaces or line breaks.`;
      case "rejected":
        return gt`Gradespace Connect didn't accept this token. Check you copied the whole token.`;
      case "unreachable":
        return gt`Could not reach Gradespace Connect. Check your internet connection and try again.`;
    }
  };

  const connect = async (event?: FormEvent) => {
    event?.preventDefault();
    if (busy || !draft.trim()) return;
    setBusy(true);
    setFailure(null);
    try {
      const result = await saveOwnerToken(draft);
      if (result === "saved") {
        setDraft("");
      } else {
        setFailure(failureMessage(result));
      }
    } catch {
      setFailure(gt`Could not save the token on this computer. Try again.`);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setConfirmingRemove(false);
    setBusy(true);
    setFailure(null);
    try {
      await removeOwnerToken();
    } catch {
      setFailure(gt`Could not remove the token. Try again.`);
    } finally {
      setBusy(false);
    }
  };

  const setting = searchableSetting("connect-owner-token");

  return (
    <SettingsSection title={gt`Gradespace Connect`}>
      {status === "stored" ? (
        <SettingsRow
          {...setting}
          description={gt`Connected. Your other linked computers appear in Environments and open without Tailscale.`}
          status={failure}
          control={
            <Button
              variant="destructive"
              size="sm"
              disabled={busy}
              onClick={() => setConfirmingRemove(true)}
            >
              {gt`Remove token`}
            </Button>
          }
        />
      ) : (
        <SettingsRow
          {...setting}
          description={gt`Paste the owner token from your Gradespace Connect relay to see your other computers here and open them without Tailscale. It is kept encrypted on this computer only.`}
          status={failure}
        >
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => void connect(event)}
          >
            <SecretInput
              aria-label={gt`Owner token`}
              placeholder={gt`Paste the owner token`}
              value={draft}
              disabled={busy || status === "loading"}
              onChange={(event) => setDraft(event.target.value)}
              className="sm:flex-1"
            />
            <Button
              type="submit"
              size="sm"
              disabled={busy || status !== "missing" || !draft.trim()}
            >
              {busy ? gt`Checking…` : gt({ context: "verb, saves the owner token" })`Connect`}
            </Button>
          </form>
        </SettingsRow>
      )}
      <AlertDialog open={confirmingRemove} onOpenChange={setConfirmingRemove}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>{gt`Remove owner token?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {gt`Computers this app reaches only through Gradespace Connect disappear from Environments until you paste the token again. Their other routes, such as Tailscale, stay.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>{gt`Cancel`}</AlertDialogClose>
            <Button variant="destructive" onClick={() => void remove()}>
              {gt`Remove`}
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </SettingsSection>
  );
}
