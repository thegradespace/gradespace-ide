# Install Gradespace IDE

Gradespace IDE runs coding agents on your computer and lets you control them from its
desktop, web, or mobile app. Set up the machine where the agents will work first.

## Platforms

- **Mac:** signed and notarized.
- **Windows:** the installer is not signed yet, so Windows SmartScreen shows
  **Windows protected your PC** the first time you run it. Choose **More info**,
  check that the app name starts with `Gradespace-IDE`, then choose **Run anyway**.
- **Linux:** x64 AppImage and `.deb`, not signed. Both update themselves.

## Requirements

You need an installed, authenticated provider before starting a thread. You can
launch Gradespace IDE and configure providers afterwards.

## Desktop app

Download Gradespace IDE from [thegradespace.com/ide](https://thegradespace.com/ide),
or take the Mac `.dmg`, the Windows `.exe` installer, or the Linux `.AppImage` or
`.deb` from the
[latest release](https://github.com/johnkoko/gradespace-ide-releases/releases/latest).
On Linux, make the AppImage executable (`chmod +x Gradespace-IDE-x86_64.AppImage`)
and run it, or install the `.deb` with `sudo apt install ./Gradespace-IDE-amd64.deb`.
An extracted AppImage cannot update itself, so keep running the original file.
The app updates itself from its GitHub releases; see [Updating](./updating.md).

### The `gs` command

The desktop app includes the `gs` command-line tool. A new install sets it up
on first launch; after an update, or any time, choose **Install** next to
**gs command** in **Settings → About**. On macOS and Linux it adds a `gs` link
in `~/.local/bin` (or `~/bin`); on Windows it adds the app's command folder to
your `PATH`. Open a new terminal afterwards. If the folder is not on your
`PATH`, **Add to PATH** on the Welcome page or in **Settings → About** adds one
line to your shell's startup file. **Remove** takes it off, and the app does not
add it again. If another program, such as Ghostscript, already has a `gs`, the
command is installed as `t3` instead.

Gradespace IDE publishes no standalone CLI installer, npm package, or package
manager builds, so the `gs` command comes only from the app (or a build from
source). `gs update` therefore has nothing to install; update the app instead.

| Task                                  | Command                                                                 |
| ------------------------------------- | ----------------------------------------------------------------------- |
| Start the server and open the web app | `gs`                                                                    |
| Start the server without a browser    | `gs serve`                                                              |
| Use it from your other devices        | `gs up` ([details](./remote-access.md))                                 |
| Keep it running in the background     | `gs service install` ([details](./background-service.md))               |
| Reclaim database space                | `gs doctor` ([details](./background-service.md#reclaim-database-space)) |
| Remove it again                       | `gs uninstall`                                                          |

Run `gs help` or `gs --help` for the full reference. To start in a new working
directory, use an explicit path such as `gs ./my-project`. A bare directory name
is accepted only if it already exists.

If `gs` or `gs start` reports an already running server, run the `gs pair`
command it names and open the pairing URL to connect to that server. Stop it
before starting a replacement, or use a different `--base-dir` for an
independent server.

### Build a server from source

To run a server on a machine without the app, build it from source with `vp`,
which provides the Node version it needs
([Install vp](../operations/00_development.md#first-checkout)):

```bash
git clone https://github.com/thegradespace/gradespace-ide
cd gradespace-ide && vp i && vp run build:desktop
node apps/server/dist/bin.mjs
```

A server built this way is not tied to a release, so update it with `git pull`
and a rebuild. Each release also carries a Linux x64 server runtime, which is
what a Linux server updates itself from; other platforms have no such archive.

### Windows Subsystem for Linux

Choose a WSL distro in **Settings → Sharing & access** to run agents and projects
there. Install the provider CLIs inside that distro. The app installs its own
server runtime there automatically; the first launch after an app update can
take longer. With **WSL only** on, the command line tool installs inside
that distro as `t3`, where it uses the same server and data as the app.

### Open a project from a terminal

With the desktop app already running on the same machine:

```bash
gs app
```

This opens a new thread for the current directory, adding the project if needed.
Pass a path, such as `gs app ../my-project`, to open another directory. It requires
the desktop app, so a standalone server or an SSH session is not enough. If the
command cannot reach the app, start or update the desktop app and try again.

### Drop a folder on the sidebar

Drag one or more folders from Finder, Explorer, or your file manager onto the
sidebar. Each one opens as a project on this computer, the same as `gs app`.
Files dropped on a thread still attach to that thread. Browsers do not share
folder paths, so in the web app use **Add project** instead.

## Mobile app

Gradespace IDE has no published mobile app. A browser on your phone can connect
to a server through a pairing URL; see [remote access](./remote-access.md).

## Providers

Open **Settings → Providers**, select the environment, and enable the providers you use. Installation and sign-in always happen on the **environment's machine**. The mobile app lists each account once for all your environments: tap one, then an environment, to turn it on, sign in, or change its settings and environment variables. **Add provider** adds another account or provider to the environments you choose. If Codex, Claude or Antigravity is missing on an environment, you can install it there as you sign in. The same page updates a provider that is behind, or shows the command to run when T3 Code can't update that installation.

| Provider           | Install and authenticate                                                                                                                | Guide                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| **Codex**          | **Set up** on the Welcome page installs [Codex CLI](https://developers.openai.com/codex/cli) and signs in, or run `codex login`.        | [Codex](./providers-codex.md)             |
| **Claude**         | **Set up** on the Welcome page installs [Claude Code](https://claude.com/product/claude-code) and signs in, or run `claude auth login`. | [Claude](./providers-claude.md)           |
| **Grok Build**     | Enable Grok Build and sign in in Settings, or set `CURSOR_API_KEY`.                                                                     | [Grok Build](./providers-grok.md)         |
| **Antigravity**    | **Set up** on the Welcome page installs Google's CLI (or the managed runtime) and signs in with Google.                                 | [Antigravity](./providers-antigravity.md) |
| **OpenCode**       | Install [OpenCode](https://opencode.ai) and run `opencode auth login`.                                                                  | [OpenCode](./providers-opencode.md)       |
| **Kiro**           | Install [Kiro CLI](https://kiro.dev/docs/cli/) and run `kiro-cli login`.                                                                | [Kiro](./providers-kiro.md)               |
| **Pi**             | Install [Pi](./providers-pi.md) (Node.js 22.19+) and run `pi` → `/login`.                                                               | [Pi](./providers-pi.md)                   |
| **Muse Code**      | Install [Muse Code](https://dev.meta.ai/docs/muse-code) and run `muse login`.                                                           | [Muse Code](./providers-muse.md)          |
| **fx**             | Install [fx](https://fx.sh) and run `fx login`.                                                                                         | [fx](./providers-fx.md)                   |
| **GitHub Copilot** | Install the [Copilot CLI](./providers-copilot.md) (`npm install -g @github/copilot`), then sign in from the Welcome page or Settings.   | [GitHub Copilot](./providers-copilot.md)  |
| **ACP Registry**   | Add other agents in **Settings → Providers → Add provider → More agents**.                                                              | [ACP](./providers-acp.md)                 |

- **Command**: If a CLI isn't on the server's `PATH` (common with version managers), set **Command** in the provider's settings.
- **Updates**: Select an outdated provider and click **Update** (supports Homebrew, mise `latest`, npm/pnpm/Yarn/Bun/Volta/Vite+, or the CLI's own updater; update Nix, Chocolatey, or pinned mise installs manually).
- **Multiple instances**: Add extra provider instances for separate accounts, API keys, or custom endpoints (mark secret env vars as sensitive).

### Provider check timeouts

If a working CLI times out during Gradespace IDE's readiness check, increase its probe deadline (in milliseconds) in the server's environment (or systemd override / `service.env`) and restart:

```bash
T3CODE_CODEX_PROBE_TIMEOUT_MS=60000 T3CODE_CLAUDE_PROBE_TIMEOUT_MS=60000 gs serve
```

| Provider     | Environment variable                   |
| ------------ | -------------------------------------- |
| Codex        | `T3CODE_CODEX_PROBE_TIMEOUT_MS`        |
| Claude       | `T3CODE_CLAUDE_PROBE_TIMEOUT_MS`       |
| Grok Build   | `T3CODE_CURSOR_PROBE_TIMEOUT_MS`       |
| Antigravity  | `T3CODE_ANTIGRAVITY_PROBE_TIMEOUT_MS`  |
| Kiro         | `T3CODE_KIRO_PROBE_TIMEOUT_MS`         |
| fx           | `T3CODE_FX_PROBE_TIMEOUT_MS`           |
| Pi           | `T3CODE_PI_PROBE_TIMEOUT_MS`           |
| Muse Code    | `T3CODE_MUSE_PROBE_TIMEOUT_MS`         |
| OpenCode     | `T3CODE_OPENCODE_PROBE_TIMEOUT_MS`     |
| ACP Registry | `T3CODE_ACP_REGISTRY_PROBE_TIMEOUT_MS` |

## Next steps

- [User guide index](./README.md): overview of how Gradespace IDE works.
- [Working with threads](./thread-sidebar.md): start tasks and organize parallel work.
- [Permission modes](./permission-modes.md): control when agents ask before acting.
- [Remote access](./remote-access.md): connect from another device.
- [Running in the background](./background-service.md): keep a host available.
- [Updating Gradespace IDE](./updating.md): keep apps, servers, and providers up to date.
- [Managed policy](./managed-policy.md): configure Gradespace IDE for everyone on a machine.
