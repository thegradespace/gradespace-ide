# Workspaces

Workspaces sort your chats by the kind of work they do. The rail of icons left of
the sidebar switches between them:

| Workspace | New chat button | Starts with skill |
| --------- | --------------- | ----------------- |
| Code      | New thread      | none              |
| Present   | New deck        | `gs-present`      |
| Studio    | New design      | `gs-design`       |
| Research  | New research    | `gs-research`     |
| Write     | New draft       | `gs-write`        |
| Mail      | New email       | `gs-mail`         |
| QA        | New QA run      | `gs-qa`           |
| Career    | New application | `gs-jobs`         |

Code is the app as it always was. Every other workspace shows only its own chats in
the sidebar, and a new chat there starts with that workspace's skill in the composer.
The skill only applies when the chat's provider has it installed; if it doesn't, a
notice above the composer says so and the chat starts without it.

A chat stays in the workspace it was started in. Forks and subagents follow the chat
they came from.

## Switch workspaces

Click an icon on the rail, or press **Ctrl+1** to **Ctrl+8** on macOS and **Alt+1** to
**Alt+8** on Windows and Linux. Cmd/Ctrl with a digit still jumps between threads.
The shortcuts are the `workspaces.*` commands in
[Keyboard shortcuts](./keybindings.md), so you can rebind them.

To hide the rail, turn off **Settings → Appearance → Workspace rail**. With it
hidden, every chat shows as Code.

The rail also opens the **Library**, which lists everything agents made on this
machine, newest or largest first, with recently deleted items at the bottom.
**Team**, also on the rail, shows every agent at work as a character; see
[The thread sidebar](./thread-sidebar.md).

## Present and Write

A new Present chat has a **Deck style** picker above the composer, with six preset
styles. Choose **Adjust** to change a preset's background, accents and fonts. The
style is added to the chat's first message.

A new Write chat has a **Draft | Review** switch. **Draft** writes with `gs-write`.
**Review** reviews a manuscript with `gs-review` instead: choose a **Reviewer style**
(Calm, Balanced, Harsh or Editor triage) and use **Attach manuscript** to add the
file.

Changing these choices updates the composer until you edit the text yourself.

## Mail and Career

Mail and Career open on a home page instead of an empty chat. Mail home shows
your connected email accounts. Career home tracks applications, interviews and
follow-ups due; start with **Set up your career profile**.

## Studio

Present and Studio chats open the [Studio](./studio.md) panel, where you compare
the options the agent designs and pick one.

## On mobile

The thread list on the phone has a chip for each workspace. New chats start with
the same skills, and Present and Write get the same style picker and
**Draft | Review** controls above the composer. In Review mode, **Attach manuscript**
opens the file picker for `.md`, `.docx`, `.pdf` and `.txt` files. Present and
Studio chats have a Studio button in their header.
