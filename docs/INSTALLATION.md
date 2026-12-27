# Installation & Setup Guide / Kurulum Rehberi

This guide covers installing, running, and connecting **Agent Head Office** (`@huseyinpehlivan/agent-head-office`) on **Windows**, **macOS**, and **Linux**.

---

## 1. System Requirements

| Requirement | Minimum | Recommended |
| :--- | :--- | :--- |
| **Node.js** | `20.0.0` | `22.5+` (enables built-in `node:sqlite` for Hermes live watching) |
| **npm** | `10+` | Latest LTS |
| **Browser** | WebGL2-capable browser | Chrome, Edge, Firefox, or Safari |
| **OS** | Windows 10/11, macOS 13+, Linux | Native C++ build tools if `node-pty` compiles from source |

### Platform Native Build Prerequisites (for `node-pty`, if prebuilds are unavailable)

- **Windows:** Node.js 20+ (usually ships with prebuilt binaries; if compiling from source, install Visual Studio Build Tools with "Desktop development with C++").
- **macOS:** Xcode Command Line Tools (`xcode-select --install`).
- **Linux (Debian / Ubuntu):** `sudo apt-get install -y python3 make g++` (or `build-essential`).

---

## 2. Installation Options

### Option A — From Source (Recommended for Development)

```bash
git clone https://github.com/Huseyinpehlivan/agent-head-office.git
cd agent-head-office
npm ci
npm run build
npm start
```

Open **http://localhost:1453** in your browser.

### Option B — Try the prebuilt release

Run in an empty directory with internet access. Review the version before accepting npm's installation prompt.

```bash
npx --package=https://github.com/Huseyinpehlivan/agent-head-office/releases/download/v1.1.1/huseyinpehlivan-agent-head-office-1.1.1.tgz agent-head-office start
```

Open **http://127.0.0.1:1453** and select **Office Simulation** to try sample data. Stop with Ctrl+C. If port 1453 is busy, append `--port 1454` and open **http://127.0.0.1:1454**. If the download fails, check the [release assets](https://github.com/Huseyinpehlivan/agent-head-office/releases/tag/v1.1.1) or use option A.

### GitHub Packages

For a persistent local installation, configure only the project scope in your user `~/.npmrc`. Set `GITHUB_PACKAGES_TOKEN` in your environment to a GitHub personal access token (classic) with `read:packages`. Keep credentials out of the repository.

```ini
@huseyinpehlivan:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_PACKAGES_TOKEN}
```

In an empty directory, run `npm init -y` once, then install and start the compiled package.

```bash
npm install @huseyinpehlivan/agent-head-office@1.1.1
npx --no-install agent-head-office start
```

Open **http://127.0.0.1:1453**. In this directory, prefix the commands below with `npx --no-install` to use the installed CLI. Build and development scripts apply only to option A.

> **Tip:** To customize runtime options (such as `PORT`, `HOST`, `ENABLE_TERMINAL=false`, or `DISABLE_UPDATE_CHECK=true`), inspect [`.env.example`](../.env.example).

---

## 3. CLI Reference (`agent-head-office`)

```bash
agent-head-office start [--port 1453]  # Start the local dashboard server (127.0.0.1)
agent-head-office init [--port 1453]   # Safely install Claude Code hooks (.bak backup first)
agent-head-office status               # Check active hook installation status
agent-head-office uninstall            # Remove only Agent Head Office hooks cleanly
agent-head-office --version            # Print installed package version
agent-head-office --help               # Show CLI usage
```

---

## 4. Desktop Start / Stop Shortcut & OS Launchers

- **Cross-Platform Desktop Shortcut (`HeadOffice` — Windows, macOS, Linux):** Run `npm run shortcut:install` (or click **Create Shortcut** inside **Hooks Setup**, or double-click `launchers/Create-Desktop-Shortcut.bat` on Windows). Remove anytime with `npm run shortcut:uninstall`.
- **Windows Interactive Launcher (`launchers/start.bat`):** Verifies Node.js, builds if missing, restarts any stale port `1453` process, starts the server, and opens `http://localhost:1453`.
- **Windows Silent Background Mode (`launchers/Agent-Head-Office-Start.vbs`):** Launch without keeping a console window open (`npm run start:bg`). Stop cleanly with `launchers/Agent-Head-Office-Stop.vbs` (`npm run stop:bg`).

---

## 5. Connecting AI CLI Tools

### Claude Code

**Option A — From the UI:** Click **Hooks Setup** in the top bar → **Install Hooks Automatically**.

**Option B — From the terminal:**
```bash
npm run hooks:install
```

What this does safely:
1. Backs up `~/.claude/settings.json` to `~/.claude/settings.json.claude-pulse.bak`.
2. Creates non-blocking relay scripts in `~/.claude-pulse/hook-relay.mjs` and `~/.claude-pulse/statusline-relay.mjs`.
3. Registers lifecycle hooks (`SessionStart`, `PreToolUse`, `PostToolUse`, `SubagentStart`, `SubagentStop`, `Stop`, etc.) and transparently wraps any existing `statusLine` command so your terminal status bar keeps working unchanged while live 5h/7d quotas and `$` cost flow into the 3D office.

To remove cleanly at any time:
```bash
npm run hooks:uninstall
```

### OpenAI Codex CLI

- Open **Hooks Setup** in the UI and click **Install Codex Hook**.
- Backs up `~/.codex/config.toml` and adds a non-blocking `notify` hook pointing to `~/.claude-pulse/codex-notify-relay.mjs`.
- Local Codex rollout logs under `~/.codex/sessions/**/*.jsonl` are watched automatically.

### Hermes Agent

- **Zero-config local watching:** Hermes SQLite (`state.db` in `~/AppData/Local/hermes/` or `~/.hermes/`) and session files (`~/.hermes/sessions/*.jsonl`, `*.json`) are detected and watched automatically in read-only mode.
- **Webhook ingestion (optional):** POST JSON events directly to:
  ```text
  http://127.0.0.1:1453/api/events?provider=hermes
  ```

### Custom Local AI Executables (`.exe` / Binary Path)

If you run a custom or non-standard local AI binary anywhere on your machine (for example `D:\AI\goose.exe` or `/usr/local/bin/my-agent`):

1. Open **Hooks Setup** in the top bar.
2. Scroll to **Custom AI `.exe` / Binary** and enter the full path or filename, optional display label, and provider badge.
3. Entries are stored privately in `~/.claude-pulse/custom-executables.json` (never inside the repository) and scanned automatically by the process radar.

---

## 6. Security Recommendations

- Keep `HOST=127.0.0.1` so the server is reachable only from your own machine.
- If you do not use the embedded terminal tab, disable it completely:
  - **macOS / Linux:** `ENABLE_TERMINAL=false npm start`
  - **Windows PowerShell:** `$env:ENABLE_TERMINAL='false'; npm start`

---

## 7. Troubleshooting

- **`node-pty` fails to install on Linux/macOS:** Ensure Python 3 and a C++ toolchain (`build-essential` on Debian/Ubuntu, Xcode Command Line Tools on macOS) are installed, then rerun `npm ci`.
- **Port `1453` is already in use:** Set a custom port via `agent-head-office start --port 1454` (or `PORT=1454 npm start`), or stop the previous instance (`npm run stop:bg` on Windows).
- **3D Canvas appears blank:** Confirm hardware acceleration / WebGL2 is enabled in your browser settings.
- **Verify packed tarball locally:** Run `npm run test:package` to pack and boot the CLI from an isolated temp directory.
