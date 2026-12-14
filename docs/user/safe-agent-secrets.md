# Gradespace Safe agent secrets

Let agents use secrets from Gradespace Safe in their commands, with you approving each use in the thread. Agents only ever see masked values.

> This is in **Settings → Labs** and off by default.

## Before you start

- Install Gradespace Safe's `gsafe` command (0.3.0 or later) on the computer that runs Gradespace IDE's server, and sign in with `gsafe login`.
- To avoid typing your Secret Key each time you unlock, run `gsafe login --remember-secret-key` once.

## Turn it on

1. Open **Settings → Labs** and switch on **Gradespace Safe agent secrets**.
2. Choose **Unlock** and enter your master password (and your Secret Key if this computer hasn't saved it).

While it's unlocked, agent requests appear in their threads. Unlock again after the server restarts.

## When an agent asks

A card in the thread names the agent, the secrets it wants and the command that will use them. Choose:

- **Allow once**: this command only.
- **Allow for this thread**: this and later requests for the same secrets in this thread, until the time shown on the card (at most 8 hours). Secrets in production environments can only be allowed once.
- **Deny**: the agent doesn't get them.

Revoke an **Allow for this thread** answer from the card, or from **Thread approvals** in Settings → Labs. Approvals also end when the thread is archived or deleted.

Claude Code and Codex threads are supported.

## If it won't unlock

The setting says why. The usual fixes:

- **Not signed in**: run `gsafe login` in a terminal on that computer.
- **Secret Key missing**: enter it in the unlock dialog, or run `gsafe login --remember-secret-key`.
- **Old gsafe**: update to 0.3.0 or later.
