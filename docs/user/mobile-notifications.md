# Mobile notifications

Get push alerts, Live Activities, and home-screen widgets on iOS and Android when agents finish, fail, or need your approval or input.

## Prerequisites

- Sign in to **T3 Connect** on both your phone and host machine (direct/Tailscale connections alone do not deliver background push notifications).
- Enable **Publish agent activity** in **Settings → Sharing & access** on the host.
- Enable **Device Notifications** in **Settings → Notifications** on mobile (Android requires Android 7.0+ and Google Play services).

## Live updates and widgets

- **Live progress**: Enable **Live Activity Updates** (iOS), **Agent Live Updates** (Android 16+, check **Live Update Settings** if missing), or **Ongoing Agent Activity** (older Android). Finished results stay visible for up to 15 minutes.
- **Silent live updates (Android 8+)**: Keep **Ongoing agent activity** on and disable **Agent alerts** in Android system notification settings.
- **iOS widget**: Add the **Agent Activity** widget to your Home Screen or Lock Screen (refreshes when you open T3; marks unfinished work stale after 10 minutes).

## Choose what the iPhone lock screen shows

Open **Settings → Notifications → Lock screen** on your iPhone and pick one:

- **One agent speaks** (the default): whoever needs you most, with the others beside it.
- **Faces in the list**: a face next to each thread.
- **The team on the edge**: the whole team along the bottom of the card.
- **Plain text**: names and statuses only.

The Dynamic Island follows the same choice. The agents wear the clothes you gave them on the [Team screen](thread-sidebar.md). If **Settings → Appearance → Team characters** is set to **Plain text**, the lock screen shows text too.

## Notes

- Ordinary alerts are muted while the mobile app is in the foreground, and your phone skips the alert for a thread you have open in a focused desktop or web window and used in the last few minutes; alerts for your other threads still arrive.
- Force-stopping T3 Code in Android system Settings pauses push delivery until you reopen the app.
