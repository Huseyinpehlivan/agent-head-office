# Installation & Setup Guide / Kurulum Rehberi

This guide covers installing, running, and connecting **Agent Head Office** (`agent-head-office`) on Windows, macOS, and Linux.

---

## 1. System Requirements

| Requirement | Minimum | Recommended |
| :--- | :--- | :--- |
| **Node.js** | `20.0.0` | `22.5+` (enables built-in `node:sqlite` for Hermes live watching) |
| **npm** | `10+` | Latest LTS |
| **Browser** | WebGL2-capable browser | Chrome, Edge, Firefox, or Safari |
| **OS** | Windows 10/11, macOS 13+, Linux | Any with native C++ build tools if `node-pty` compiles from source |

---

## 2. Standard Installation (Windows / macOS / Linux)

```bash
git clone https://github.com/huseyinpehlivan/agent-head-office.git
cd agent-head-office
npm install
npm run build
npm start
```

Open **http://localhost:1453** in your browser.

> **Tip:** If you want to customize runtime options (such as `PORT` or `ENABLE_TERMINAL=false`), inspect [`.env.example`](../.env.example).

---

## 3. Desktop Start / Stop Shortcut & Windows Launchers

- **Desktop Shortcut (`HeadOffice` — Windows, macOS, Linux):** Run `npm run shortcut:install` (or click **Create Shortcut** inside **Hooks Setup**, or double-click `launchers/Create-Desktop-Shortcut.bat` on Windows). Double-clicking **HeadOffice** on your Desktop opens a clean Start / Stop / Open Dashboard control window. Remove anytime with `npm run shortcut:uninstall`.
- **Interactive launcher (`launchers/start.bat`):** Double-click `launchers/start.bat`. It verifies Node.js, installs dependencies / builds if missing, stops any stale server on port `1453`, starts the server, and opens `http://localhost:1453`.
- **Silent background mode (`launchers/Agent-Head-Office-Start.vbs`):** Double-click (or run `npm run start:bg`) to launch without keeping a console window open. Stop cleanly with `launchers/Agent-Head-Office-Stop.vbs` (or `npm run stop:bg`).

---

## 4. Connecting AI CLI Tools

### Claude Code

**Option A — From the UI:** Click **Hook Setup** in the top bar → **Install Hooks Automatically**.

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

- Open **Hook Setup** in the UI and click **Install Codex Hook**.
- This backs up `~/.codex/config.toml` and adds a non-blocking `notify` hook pointing to `~/.claude-pulse/codex-notify-relay.mjs`.
- Local Codex rollout logs under `~/.codex/sessions/**/*.jsonl` are also watched automatically.

### Hermes Agent

- **Zero-config local watching:** Hermes SQLite (`state.db` in `~/AppData/Local/hermes/` or `~/.hermes/`) and session files (`~/.hermes/sessions/*.jsonl`, `*.json`) are detected and watched automatically in read-only mode.
- **Webhook ingestion (optional):** POST JSON events directly to:
  ```text
  http://127.0.0.1:1453/api/events?provider=hermes
  ```

### Custom Local AI Executables (`.exe` / Binary Path)

If you run a custom or non-standard local AI binary anywhere on your machine (for example `D:\AI\goose.exe`, `C:\Tools\qwen-code.exe`, or `/usr/local/bin/my-agent`):

1. Open **Hooks Setup** in the top bar.
2. Scroll to **Custom AI `.exe` / Binary** and enter the full path or filename, optional display label, and provider badge.
3. Entries are stored privately in `~/.claude-pulse/custom-executables.json` (never inside the repository) and scanned automatically by the process radar.

---

## 5. Security Recommendations

- Keep `HOST=127.0.0.1` so the server is reachable only from your own machine.
- If you do not use the embedded terminal tab, disable it completely by launching with:
  ```bash
  ENABLE_TERMINAL=false npm start
  ```
- On Windows PowerShell:
  ```powershell
  $env:ENABLE_TERMINAL='false'; npm start
  ```

---

## 6. Troubleshooting

- **`node-pty` fails to install on Linux/macOS:** Ensure Python 3 and a C++ toolchain (`build-essential` on Debian/Ubuntu, Xcode Command Line Tools on macOS) are installed, then rerun `npm install`.
- **Port `1453` is already in use:** Set a custom port via `PORT=1454 npm start` or stop the previous instance (`npm run stop:bg` on Windows).
- **3D Canvas appears blank:** Confirm hardware acceleration / WebGL is enabled in your browser settings.
