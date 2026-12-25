<div align="center">

# ⚡ Arıtk Sanal Ofis — 3D Live Agent Virtual Office

**Local-First 3D Virtual Office & Real-Time Multi-Agent Telemetry Dashboard for Claude Code, OpenAI Codex CLI, and Hermes Agent**

[🇬🇧 **English**](README.md) · [🇹🇷 **Türkçe**](README.tr.md) · [Installation Guide](docs/INSTALLATION.md) · [Architecture](docs/ARCHITECTURE.md) · [Developer Guide](docs/DEVELOPMENT.md) · [Contributing](CONTRIBUTING.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-06b6d4.svg)](LICENSE)
[![CI](https://github.com/HuseyinPehlivanDev/claude-pulse/actions/workflows/ci.yml/badge.svg)](https://github.com/HuseyinPehlivanDev/claude-pulse/actions/workflows/ci.yml)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20.0.0-10b981.svg)](https://nodejs.org)
[![Three.js WebGL](https://img.shields.io/badge/3D-Three.js%20WebGL-6366f1.svg)](https://threejs.org)
[![100% Local](https://img.shields.io/badge/Privacy-100%25%20Localhost-14b8a6.svg)](SECURITY.md)

</div>

---

**Arıtk Sanal Ofis** transforms your locally running **Claude Code**, **OpenAI Codex CLI**, **Hermes Agent**, and parallel **subagents** into a living, interactive **3D software engineering office** — complete with seated team managers, on-demand task subagents walking to desks, glowing monitors reacting to tool calls, live quota & token gauges, a **DAG Agent Flow Graph**, a **Parallel Gantt Swimlane Timeline**, **Analytics Charts**, and an **Embedded PTY Terminal**.

> 🔒 **100% Local-First (`127.0.0.1`):** Zero cloud backend, zero external telemetry, and no AI API keys required.

---

## ✨ Key Features

- **🏢 Interactive 3D Virtual Office (Three.js WebGL):**
  - **Realistic Office Atmosphere & Dual Themes:** Light (Day) and Dark (Night) themes with oak flooring, glass cityscape window, analog wall clock, server rack with live activity LEDs, coffee lounge, and customizable wall sign & flags (country flag + custom 2-color HEX banner).
  - **Role-Aware Character Behavior:** Patron, Team Managers, and active terminal/CMD-hosted agents remain seated at their assigned workstations; task-spawned subagents walk to their desks, type on live code monitors, celebrate completion, and take coffee breaks ☕.
  - **Customizable Characters & Layout:** Choose LEGO-inspired digital character variants (`Classic`, `Matrix`, `Jedi`, `Trooper`), gender, team sections, desk names, and persistent manager profiles.
  - **Camera Modes & Floating Telemetry Bubbles:** 360° orbit/zoom, Isometric, Top-Down, and Follow Active Agent camera controls.
- **🤖 Multi-AI Provider Support & Zero-Config Radar:**
  - **Claude Code:** Non-blocking lifecycle hooks (`~/.claude/settings.json`), JSONL transcript watcher (`~/.claude/projects/`), and transparent `statusLine` tee for exact 5h/7d rate limits, context %, and session cost (`$`).
  - **OpenAI Codex CLI:** `notify` hook (`~/.codex/config.toml`) + live rollout JSONL watcher (`~/.codex/sessions/`).
  - **Hermes Agent:** Live read-only SQLite watcher (`state.db` via Node's built-in `node:sqlite`) + session file watcher (`~/.hermes/sessions/`) + webhook endpoint (`POST /api/events?provider=hermes`).
  - **OS Process Radar:** Auto-detects active CLI sessions (Claude, Codex, Hermes, Gemini CLI, Aider, OpenCode, Ollama) with process ancestry classification.
- **📊 Full Observability Views:**
  - **Agent Flow Graph (DAG):** Real-time parent → subagent → tool execution topology.
  - **Parallel Swimlane Timeline (Gantt):** Concurrent agent lanes, durations, and failure markers.
  - **Analytics & Live Quota Bar:** Tool breakdown, latency, success rate, token & cost tracking, plus live 5-hour / 7-day / context window gauges.
  - **History & Embedded Terminal:** Completed/failed task history table and an interactive `xterm.js` + `node-pty` shell tab (can be disabled via `ENABLE_TERMINAL=false`).
- **🌐 Bilingual UI (`🇹🇷 TR | 🇬🇧 EN`) & Built-in 9-Agent Simulation:**
  - Switch between Turkish and English instantaneously from the top bar.
  - Preview the full multi-provider office immediately with one click on **Office Simulation**.

---

## 🏗️ Architecture Overview

```mermaid
flowchart LR
    CLI["AI CLIs<br/>Claude · Codex · Hermes"] -->|"Non-blocking Hooks"| Relay["~/.claude-pulse/*-relay.mjs"]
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

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the complete system design, data models, and memory/security architecture.

---

## 🚀 Quick Start

### Prerequisites

- **Node.js `>= 20.0.0`** (Node.js `>= 22.5` recommended for Hermes `node:sqlite` support)
- **npm** (bundled with Node.js)

### 1. Clone & Install

```bash
git clone https://github.com/HuseyinPehlivanDev/claude-pulse.git
cd claude-pulse
npm install
```

### 2. Build & Run

```bash
npm run build
npm start
```

Open **http://localhost:1453** in your browser.

- **Try immediately:** Click **Office Simulation** in the top bar to watch 9 Claude, Codex, and Hermes agents collaborate in 3D.
- **Development mode (Hot Reload):** Run `npm run dev` and open **http://localhost:5173**.
- **Windows one-click launchers:**
  - `start.bat` — Builds if needed, stops stale port `1453` instances, starts the server, and opens the browser.
  - `AritkSanalOfis-Baslat.vbs` / `AritkSanalOfis-Durdur.vbs` — Windowless background start/stop (`npm run start:bg` / `npm run stop:bg`).

### 3. Connect Your AI CLIs

Open **Hook Setup** in the dashboard header, or run via CLI:

```bash
npm run hooks:install   # Safely installs Claude Code hooks (creates .bak backup first)
npm run hooks:status    # Verifies active hook configuration
npm run hooks:uninstall # Cleanly removes only Arıtk Sanal Ofis hooks
```

For full cross-platform setup, Codex CLI hooks, Hermes Agent webhooks, and environment configuration, see **[docs/INSTALLATION.md](docs/INSTALLATION.md)**.

---

## ⚙️ Environment Variables

Copy [`.env.example`](.env.example) if you want to customize runtime behavior (no API keys are ever needed):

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
| `npm run security:check` | Scan tracked repository files for leaked secrets, keys, or local state |
| `npm run hooks:install` | Install Claude Code telemetry hooks & `statusLine` relay safely |
| `npm run hooks:status` | Check Claude Code / Codex / Hermes hook & log status |
| `npm run hooks:uninstall` | Remove installed hooks and restore original `statusLine` |

---

## 🔒 Privacy & Security

- **100% Loopback Binding:** Listens exclusively on `127.0.0.1` by default.
- **Origin Validation (CSRF / CSWSH Defense):** Rejects cross-origin browser HTTP & WebSocket requests from external websites.
- **Path Traversal & Payload Guards:** Strict `path.relative` static file serving, 2 MB JSON payload limit, and security response headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).
- **Automated Secret Scanning:** `npm run security:check` runs on every GitHub Actions CI build.

Please review [SECURITY.md](SECURITY.md) before reporting vulnerabilities or exposing any local configuration.

---

## 🤝 Contributing

Contributions are welcome from developers everywhere!

- Read [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)
- Follow our [Code of Conduct](CODE_OF_CONDUCT.md)
- Open a [Bug Report](.github/ISSUE_TEMPLATE/bug_report.yml) or [Feature Request](.github/ISSUE_TEMPLATE/feature_request.yml)

---

## 📄 License

Distributed under the **MIT License**. See [LICENSE](LICENSE) for full terms.

Copyright © 2026 [HuseyinPehlivanDev](https://github.com/HuseyinPehlivanDev)
