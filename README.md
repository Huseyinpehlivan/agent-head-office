<div align="center">

# ⚡ Agent Head Office (`agent-head-office`)

**Local-First 3D Virtual Office & Real-Time Multi-Agent Observability Hub for AI Coding Agents**

[🇬🇧 **English**](README.md) · [🇹🇷 **Türkçe**](README.tr.md) · [Installation Guide](docs/INSTALLATION.md) · [Architecture](docs/ARCHITECTURE.md) · [Developer Guide](docs/DEVELOPMENT.md) · [Good First Issues](docs/GOOD_FIRST_ISSUES.md) · [Releasing](docs/RELEASING.md) · [Contributing](CONTRIBUTING.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-06b6d4.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/Huseyinpehlivan/agent-head-office?color=10b981)](https://github.com/Huseyinpehlivan/agent-head-office/releases)
[![CI](https://github.com/Huseyinpehlivan/agent-head-office/actions/workflows/ci.yml/badge.svg)](https://github.com/Huseyinpehlivan/agent-head-office/actions/workflows/ci.yml)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20.0.0-10b981.svg)](https://nodejs.org)
[![Three.js WebGL](https://img.shields.io/badge/3D-Three.js%20WebGL-6366f1.svg)](https://threejs.org)
[![100% Local](https://img.shields.io/badge/Privacy-100%25%20Localhost-14b8a6.svg)](SECURITY.md)

[Watch the 30-second demo](docs/screenshots/agent-head-office.mp4) · [Try the simulation](docs/DEMO.md)

<br /><br />

<table>
  <tr>
    <td align="center">
      <img src="docs/screenshots/office-dark.png" alt="Agent Head Office — 3D Virtual Office (Dark Mode)" width="100%" />
      <br /><sub><b>🌙 Dark Mode — Live 3D Agent Office</b></sub>
    </td>
    <td align="center">
      <img src="docs/screenshots/office-light.png" alt="Agent Head Office — 3D Virtual Office (Light Mode)" width="100%" />
      <br /><sub><b>☀️ Light Mode — Live 3D Agent Office</b></sub>
    </td>
  </tr>
</table>

</div>

---

## 🎯 Purpose — Why Does Agent Head Office Exist?

Modern AI coding workflows rarely involve a single prompt anymore. Developers run **Claude Code**, **OpenAI Codex CLI**, **Hermes Agent**, and parallel **subagents** across multiple terminal windows simultaneously — reading files, editing code, running shell commands, and consuming rate limits in the background.

Plain terminal logs make it hard to answer simple questions at a glance:
- *Which AI agents are currently active on my machine?*
- *What tool or file is each subagent working on right now, and did anything fail?*
- *How much of my 5-hour quota, 7-day quota, context window, and `$` budget has been used?*

**Agent Head Office** solves this by turning invisible background AI CLI activity into an intuitive, **100% local 3D engineering office** paired with real-time observability graphs, timelines, analytics, and an embedded terminal — with **zero Docker overhead and zero cloud backend**.

---

## ⚙️ What Does It Do?

1. **Visualizes AI Agents as a Living 3D Engineering Team:**
   - **Boss** leads from the executive desk, each active terminal/CLI agent sits at its **Team Manager** desk, and on-demand **task subagents** walk to team pods, type on live code monitors, show floating status bubbles, and take a coffee break ☕ once their task finishes.
   - Monitors react live to tool activity (`Read/Grep` cyan, `Edit/Write` violet, `Bash` amber, failure red alert) while the office **Server Rack LEDs** accelerate during terminal execution.
2. **Provides Deep Multi-View Observability:**
   - **3D Agent Office (Three.js WebGL):** Light & Dark themes, customizable office signboard (default `PehlivanCore HeadOffice`), Boss & Team Manager profiles, LEGO-inspired digital character styles (`Classic`, `Matrix`, `Jedi`, `Trooper`), country flag & 2-color HEX banner, and 4 camera modes.
   - **2D Agent Office (Zero-WebGL Floorplan):** Lightweight, high-contrast architectural floorplan tab (`Office2DScene`) showing Boss, Team Managers, 4 Team Pods, live 8-LED Server Rack, and Coffee Corner without loading Three.js/WebGL.
   - **Agent Flow Graph (DAG):** Live topology linking Boss → Team Managers → Subagents → Tool Calls.
   - **Parallel Swimlane Timeline (Gantt):** Concurrent execution lanes with latency and error markers.
   - **Analytics, Quota Bar & Task History:** Tool breakdown, success rate, token/cost estimates, live 5h/7d/context gauges, and completed task history.
   - **Embedded PTY Terminal:** Multi-tab `xterm.js` + `node-pty` shell right inside the dashboard (optional; can be disabled via `ENABLE_TERMINAL=false`).
3. **Runs 100% Locally & Privately:**
   - Listens only on `127.0.0.1` — zero cloud backend, zero external telemetry, and **no AI API keys required**.

---

## 🔌 Supported AI CLIs, `.exe` Binaries & Hook Matrix

| AI Provider / Binary | Lifecycle Hooks | Live Log / DB Watcher | Live Quota (`5h`/`7d`/`$`) | OS Process Radar (`.exe` / CLI) |
| :--- | :---: | :---: | :---: | :---: |
| **Claude Code** (`claude.exe` / `claude`) | ✅ `~/.claude/settings.json` (10 events) | ✅ `~/.claude/projects/**/*.jsonl` | ✅ `statusLine` tee | ✅ Auto-detected |
| **OpenAI Codex CLI** (`codex.exe` / `codex`) | ✅ `~/.codex/config.toml` (`notify`) | ✅ `~/.codex/sessions/**/*.jsonl` | — | ✅ Auto-detected |
| **Hermes Agent** (`hermes.exe` / Python) | ⚡ Webhook (`POST /api/events?provider=hermes`) | ✅ Read-only SQLite `state.db` + `~/.hermes/sessions/` | — | ✅ Auto-detected |
| **Antigravity** (`Antigravity.exe` / `agy.exe`) | ⚡ Webhook (`POST /api/events`) | — | — | ✅ Auto-detected (Office Manager) |
| **ChatGPT / Copilot / Cursor / Windsurf / LM Studio** (`.exe`) | ⚡ Webhook (`POST /api/events`) | — | — | ✅ Auto-detected (Office Manager) |
| **Gemini CLI** (`gemini.exe` / `gemini`) | 🔜 Planned | 🔜 Planned | — | ✅ Auto-detected |
| **Aider / OpenCode / Ollama** (`.exe` / CLI) | 🔜 Planned | 🔜 Planned | — | ✅ Auto-detected |
| **Custom Local AI `.exe` / Binary** (any path) | ⚡ Webhook (`POST /api/events`) | — | — | ✅ Add any `.exe` path in **Hooks Setup** |

---

## 📁 Project Structure

```text
agent-head-office/
├── .github/
│   ├── ISSUE_TEMPLATE/             # Structured Bug Report & Feature Request forms
│   ├── workflows/                  # Cross-platform CI (Linux/macOS/Windows) + Tag Release
│   ├── PULL_REQUEST_TEMPLATE.md    # PR verification checklist
│   └── dependabot.yml              # Automated dependency & Actions updates
├── assets/
│   └── headoffice.ico              # Desktop shortcut & window icon
├── bin/
│   └── agent-head-office.mjs       # CLI (`start`, `init`, `status`, `uninstall`, `--version`)
├── docs/
│   ├── ARCHITECTURE.md             # System design, telemetry flow, security model
│   ├── DEVELOPMENT.md              # Contributor guide & codebase map
│   ├── GOOD_FIRST_ISSUES.md        # 15 starter contribution candidates
│   ├── INSTALLATION.md             # Windows/macOS/Linux setup & provider hooks
│   └── RELEASING.md                # Tag-driven release & packaging runbook
├── launchers/
│   ├── Agent-Head-Office.vbs       # Windows Start / Stop native control panel
│   ├── Agent-Head-Office-Start.vbs # Windows silent background starter
│   ├── Agent-Head-Office-Stop.vbs  # Windows clean background stopper
│   ├── Create-Desktop-Shortcut.bat # One-click Desktop shortcut creator
│   └── start.bat                   # Windows interactive launcher
├── scripts/
│   ├── control-panel.ps1           # Native Windows Start / Stop GUI
│   ├── install-shortcut.mjs        # Cross-platform Desktop shortcut installer
│   ├── package-smoke.mjs           # Isolated npm pack & CLI smoke test
│   └── security-check.mjs          # Automated secret & tracked-file hygiene check
├── src/
│   ├── shared/types.ts             # Shared TypeScript contracts
│   ├── server/                     # Local HTTP/WS server, watchers, process radar, PTY
│   └── client/                     # React 19 + lazy 3D/2D office, DAG, Gantt, Terminal
├── tests/                          # Vitest unit, layout, process & security tests
├── .env.example                    # Optional runtime configuration template
├── CHANGELOG.md                    # Release history
├── CODE_OF_CONDUCT.md
├── CONTRIBUTING.md
├── LICENSE                         # MIT License
├── README.md                       # English documentation
├── README.tr.md                    # Turkish documentation
└── SECURITY.md                     # Local-first security & disclosure policy
```

---

## 🏗️ Architecture Overview

```mermaid
flowchart LR
    CLI["AI CLIs & .exe Binaries<br/>Claude · Codex · Hermes · Gemini"] -->|"Non-blocking Hooks"| Relay["~/.claude-pulse/*-relay.mjs"]
    CLI -->|"JSONL / SQLite Logs"| Watchers["Transcript, SQLite & Quota Watchers"]
    OS["OS Process Tree"] -->|"tasklist / CIM / ps"| Radar["LiveProcessScanner"]
    Relay -->|"HTTP POST /api/events"| Server["Local Server (127.0.0.1:1453)"]
    Watchers --> Server
    Radar --> Server
    Server <-->|"WebSocket /ws"| UI["React 19 + Three.js Dashboard"]
    UI --> Office["3D Virtual Office"]
    UI --> Viz["DAG Graph · Gantt · Analytics · History"]
    UI <-->|"node-pty"| Term["Embedded xterm.js Terminal"]
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the complete system design, memory bounds, and security architecture.

---

## 🚀 Quick Start

### Prerequisites

- **Node.js `>= 20.0.0`** (Node.js `>= 22.5` recommended for Hermes `node:sqlite` support)
- **npm** (bundled with Node.js)

### 1. Try it with one command

Run this in an empty folder. If npm asks for confirmation, check the package name and version. The first run requires internet access.

```bash
npx --package=https://github.com/Huseyinpehlivan/agent-head-office/releases/download/v1.1.1/huseyinpehlivan-agent-head-office-1.1.1.tgz agent-head-office start
```

Open **http://127.0.0.1:1453**. Press Ctrl+C in the terminal to stop. The package is prebuilt. For a persistent installation, see [GitHub Packages](docs/INSTALLATION.md#github-packages).

### 2. Run from source (for contributors)

To edit the code, skip step 1 and use these commands.

```bash
git clone https://github.com/Huseyinpehlivan/agent-head-office.git
cd agent-head-office
npm ci
npm run build
npm start
```

Open **http://127.0.0.1:1453**. The npm scripts and launchers below run from the repository folder.

- **Try immediately (no CLI required):** Click **Office Simulation** in the top bar to watch 9 Claude, Codex, and Hermes agents collaborate live in 3D.
- **Development mode (Hot Reload):** Run `npm run dev` and open **http://localhost:5173**.
- **Language switch:** Click **`🇬🇧 EN | 🇹🇷 TR`** in the header anytime.
- **Desktop Start / Stop Shortcut (`HeadOffice`):** Run `npm run shortcut:install` (or double-click `launchers/Create-Desktop-Shortcut.bat`, or click **Create Shortcut** in **Hooks Setup**) to place a **HeadOffice** shortcut on your Desktop that opens a clean Start / Stop / Open Dashboard control window.
- **Windows launchers (`launchers/`):**
  - `launchers/Agent-Head-Office.vbs` — Opens the native Start / Stop control window (`HeadOffice Control`).
  - `launchers/start.bat` — Installs/builds if needed, restarts any stale port `1453` instance, and opens the browser.
  - `launchers/Agent-Head-Office-Start.vbs` / `launchers/Agent-Head-Office-Stop.vbs` — Silent background start/stop (`npm run start:bg` / `npm run stop:bg`).

### 3. Connect Your AI CLIs

Open **Hooks Setup** in the dashboard header, or run these commands from the repository folder.

```bash
npm run hooks:install   # Safely installs Claude Code hooks (creates .bak backup first)
npm run hooks:status    # Verifies active hook configuration
npm run hooks:uninstall # Cleanly removes only Agent Head Office hooks
```

For full Windows/macOS/Linux setup, Codex CLI hooks, Hermes Agent webhooks, and troubleshooting, see **[docs/INSTALLATION.md](docs/INSTALLATION.md)**.

---

## ⚙️ Environment Variables

Copy [`.env.example`](.env.example) if you want to customize runtime behavior (no API keys are ever required):

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `1453` | Local HTTP & WebSocket server port |
| `HOST` | `127.0.0.1` | Network bind address (keep `127.0.0.1` for local-only security) |
| `ENABLE_TERMINAL` | `true` | Set to `false` to disable the embedded PTY terminal API & WebSocket |
| `ALLOWED_ORIGINS` | *(empty)* | Optional comma-separated extra browser origins for CORS/WS |

---

## 🛠️ NPM Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Run local server (`:1453`) + Vite dev client (`:5173`) concurrently |
| `npm run build` | Build production client (`dist/client`) and server (`dist/server`) |
| `npm start` | Start the compiled server on `http://127.0.0.1:1453` |
| `npm run typecheck` | Run TypeScript strict type checking (`tsc --noEmit`) |
| `npm test` | Run Vitest unit & security test suite |
| `npm run test:package` | Pack npm tarball and verify CLI + server boot in isolation |
| `npm run security:check` | Scan repository files for leaked secrets, keys, or local state |
| `npm run hooks:install` | Install Claude Code telemetry hooks & `statusLine` relay safely |
| `npm run hooks:status` | Check Claude Code / Codex / Hermes hook & log status |
| `npm run hooks:uninstall` | Remove installed hooks and restore original `statusLine` |
| `npm run shortcut:install` | Create Desktop **HeadOffice** Start / Stop shortcut (Win / macOS / Linux) |
| `npm run shortcut:uninstall` | Remove the Desktop **HeadOffice** shortcut |

---

## 🔒 Privacy & Security

- **100% Loopback Binding:** Listens exclusively on `127.0.0.1` by default.
- **Origin Validation (CSRF / CSWSH Defense):** Rejects cross-origin browser HTTP & WebSocket requests from external websites.
- **Path Traversal & Payload Guards:** Strict `path.relative` static file serving, 2 MB JSON payload limit, and standard security headers.
- **Automated Secret Scanning:** `npm run security:check` runs on every GitHub Actions CI run.

Review [SECURITY.md](SECURITY.md) for vulnerability reporting and security guidelines.

---

## 🤝 Contributing

International contributions are warmly welcomed!

- Read [CONTRIBUTING.md](CONTRIBUTING.md), [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md), and [docs/GOOD_FIRST_ISSUES.md](docs/GOOD_FIRST_ISSUES.md)
- See [docs/RELEASING.md](docs/RELEASING.md) for the tag-driven release process
- Follow our [Code of Conduct](CODE_OF_CONDUCT.md)
- Submit a [Bug Report](.github/ISSUE_TEMPLATE/bug_report.yml) or [Feature Request](.github/ISSUE_TEMPLATE/feature_request.yml)

---

## 📄 License

Distributed under the **MIT License**. See [LICENSE](LICENSE) for full terms.

Copyright © 2026 [huseyinpehlivan](https://github.com/huseyinpehlivan)
