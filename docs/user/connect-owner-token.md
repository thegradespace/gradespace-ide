# Gradespace Connect

Gradespace Connect lets your computers and phone reach each other without Tailscale.

## Add a computer

Use this to add another computer and let your agents work on it. You need one computer already on Gradespace Connect. The new one needs Gradespace IDE and nothing else: no token, pairing code or Tailscale.

1. On the new computer, open **Settings → Environments** and choose **Add a computer**, then **Add this computer**.
2. On a computer you already use, open **Settings → Environments** and choose **Add a computer**, then **Add another computer**. The new one appears by itself.
3. Check that both computers show the same code. If they differ, cancel.
4. Choose what agents may do, and allow it on both computers.

By default only the computer you already use can start work on the new one. Turn on the two-way choice to allow both directions.

You can start this from your phone for a computer the phone is connected to. The last yes has to be given at the new computer itself, so nobody can add it from far away.

- **Agents ask first.** Over Gradespace Connect, agents on another computer cannot have Full access. It still works over your home network or a direct Tailscale address.
- **If it does not connect,** check that the clocks on both computers are right. They must agree to within five minutes.

To cut off a computer you added this way, open **Settings → Sharing & access** on the computer it could reach and revoke it there. Its access ends and any work it started there stops. If you linked both ways, do the same on the other computer.

## The owner token

Your first computer, your phone, and seeing every computer in the desktop app all use your relay's owner token. Anyone holding it can reach your linked computers, so keep it private.

## Link the first computer

Run this once on your first computer, then restart Gradespace IDE:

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

To cut off one computer you added with **Add a computer**, revoke it as described above. This does nothing to a computer or phone that also holds the owner token.

Changing the relay's owner token is the only way to cut off anything that holds it. When the relay restarts with a new token it signs everything out: every phone is removed and every computer is unlinked.

Afterwards, set everything up again with the new token:

- On your first computer, run `GRADESPACE_CONNECT_OWNER_TOKEN=<new token> gs connect link`, then restart Gradespace IDE. Add the others again with **Add a computer**.
- In the desktop app and on your phone, paste the new token where the old one was.
