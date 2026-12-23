# Gradespace Connect owner token

Gradespace Connect lets your computers and phone reach each other without Tailscale. Your relay's owner token is the key: anyone holding it can reach your linked computers, so keep it private.

## Link a computer

On each computer that should be reachable, run this once, then restart Gradespace IDE:

```sh
gs connect link
```

It asks for the owner token in a hidden prompt. Use `gs connect link --publish-only` to get notifications only, without making the computer reachable.

A linked computer asks a device it already trusts to approve any new phone or browser. This is always on: **Require approval for new devices** in **Settings → Sharing & access** cannot be switched off.

## See your computers in the desktop app

1. Open **Settings → Sharing & access**.
2. Paste the token under **Gradespace Connect → Owner token**.

Your other linked computers then appear in **Settings → Environments** and open without Tailscale. The token is stored encrypted on this computer.

**Remove token** hides the computers this app only reaches through Gradespace Connect. Their other routes, such as Tailscale, keep working.

## On your phone

Paste the same token under **Settings → Notifications**.

## Revoking access

Changing the relay's owner token is the only way to cut off a device or computer. When the relay restarts with a new token it signs everything out: every phone is removed and every computer is unlinked.

Afterwards, set everything up again with the new token:

- On each computer, run `GRADESPACE_CONNECT_OWNER_TOKEN=<new token> gs connect link`, then restart Gradespace IDE.
- In the desktop app and on your phone, paste the new token where the old one was.
