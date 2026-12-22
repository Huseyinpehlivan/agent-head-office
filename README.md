# ⚡ Claude Pulse

**Real-Time Visualizer & Multi-Agent Telemetry Dashboard for Claude Code**

[🇹🇷 Türkçe README](README.tr.md) · [Architecture](#architecture) · [Quick Start](#quick-start) · [CLI Commands](#cli-commands) · [Contributing](CONTRIBUTING.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg)](LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/node-%3E%3D20.0.0-emerald.svg)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue.svg)](https://www.typescriptlang.org)
[![Local-First](https://img.shields.io/badge/Privacy-100%25%20Local-indigo.svg)](#privacy--security)

---

**Claude Pulse** gives you live X-ray vision into what **Claude Code** and its parallel **subagents** are doing on your machine — complete with an interactive **Agent Flow Graph (DAG)**, a **Parallel Swimlane Gantt Timeline**, **Tool & Workload Analytics Charts**, and a searchable **Event Stream**.

100% local (`127.0.0.1`), zero cloud accounts, zero telemetry leaving your PC.

## ✨ Features

- **Interactive Agent Flow Graph (DAG)** — Visualize the Main Claude Agent branching into parallel Subagents (`Explore`, `Plan`, `general-purpose`, custom agents) and every tool call (`Read`, `Grep`, `Glob`, `Edit`, `Write`, `Bash`, MCP tools) with animated live data pulses, pan/zoom, and click-to-inspect details.
- **Parallel Swimlane Timeline (Gantt)** — Track concurrent subagent execution and spot slow commands or bottlenecks across agents in real time.
- **Analytics & Charts** — Live tool usage distribution, average tool latencies, agent workload comparison, activity throughput sparkline, execution health donut, and token/cost estimates.
- **Live Event Stream & Inspector** — Filter and search every lifecycle event (`SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `SubagentStart`, `SubagentStop`, `Stop`) and inspect inputs, outputs, and errors.
- **Hybrid Telemetry Capture**:
  1. **One-Click Claude Code Hooks** — Automatically installs a non-blocking local Node.js relay into `~/.claude-pulse/hook-relay.mjs` and configures `~/.claude/settings.json` (with automatic backup).
  2. **JSONL Transcript Auto-Watcher** — Automatically reads `~/.claude/projects/**/*.jsonl` so you can also inspect existing local sessions without modifying hooks.
- **Built-In Multi-Agent Simulator** — Click **Simulate Run** in the dashboard to watch a realistic 5-agent workflow live even when Claude Code isn't running.
- **Bilingual UI (`EN / TR`)** — Toggle seamlessly between English and Turkish in the top bar.

---

## 🏗️ Architecture

```mermaid
flowchart LR
    CC["Claude Code CLI"] -->|"Lifecycle Hooks (stdin JSON)"| Relay["~/.claude-pulse/hook-relay.mjs"]
    CC -->|"Writes Session Logs"| JSONL["~/.claude/projects/*.jsonl"]
    Relay -->|"HTTP POST /api/events"| Server["Claude Pulse Local Server (127.0.0.1:4318)"]
    JSONL -->|"Incremental Tail Watcher"| Server
    Server -->|"WebSocket /ws (Live State)"| UI["React + Vite Dashboard"]
    UI --> Graph["Agent Flow Graph (DAG)"]
    UI --> Gantt["Parallel Swimlane Gantt"]
    UI --> Charts["Analytics & Telemetry Charts"]
```

---

## 🚀 Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/HuseyinPehlivanDev/claude-pulse.git
cd claude-pulse
npm install
```

### 2. Start Locally

**Development mode (hot reload):**
```bash
npm run dev
```
Open **http://localhost:5173** in your browser.

**Production mode (single local server):**
```bash
npm run build
npm start
```
Open **http://localhost:4318** in your browser.

### 3. Connect Your Local Claude Code

Option A — **From the Dashboard UI:** Click **Hooks Setup** in the top bar and press **Install Hooks Automatically**.

Option B — **From the CLI:**
```bash
npm run hooks:install
```

Now run `claude` in any project directory — agents, subagents, and tools will appear on your graph instantaneously!

> 💡 **Want to preview immediately?** Click **Simulate Run** in the top bar to watch a live 5-agent parallel workflow animate across every chart.

---

## 🛠️ CLI Commands

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts backend collector (`:4318`) and Vite frontend (`:5173`) together |
| `npm run build` | Builds both the React dashboard and TypeScript server |
| `npm start` | Runs the compiled local server on `http://localhost:4318` |
| `npm run hooks:install` | Installs Claude Code hooks into `~/.claude/settings.json` (backs up existing settings) |
| `npm run hooks:status` | Checks whether Claude Pulse hooks are installed |
| `npm run hooks:uninstall` | Removes only Claude Pulse hooks while preserving your other hooks |
| `npm test` | Runs the Vitest unit test suite |

You can also customize the port:
```bash
PORT=4500 npm start
node bin/claude-pulse.mjs init --port 4500
```

---

## 🔒 Privacy & Security

- **100% Localhost:** The collector binds strictly to `127.0.0.1`. No data is ever sent to any external server.
- **Non-Blocking Hooks:** The hook relay uses a 1.2s timeout and silently exits with code `0` if Claude Pulse isn't running, so it will never slow down or break your Claude Code workflow.
- **Safe Configuration:** Installing hooks creates a backup at `~/.claude/settings.json.claude-pulse.bak` and only adds/removes Claude Pulse entries.

---

## 📁 Project Structure

```text
claude-pulse/
├── bin/
│   └── claude-pulse.mjs        # CLI for installing/uninstalling hooks & starting server
├── src/
│   ├── shared/
│   │   └── types.ts            # Shared telemetry, agent, tool, and WS contracts
│   ├── server/
│   │   ├── index.ts            # HTTP API, static UI server, and WebSocket relay
│   │   ├── store.ts            # Real-time session state & metrics aggregator
│   │   ├── transcriptWatcher.ts# ~/.claude/projects JSONL incremental parser
│   │   ├── hooksInstaller.ts   # Cross-platform ~/.claude/settings.json manager
│   │   └── simulator.ts        # Realistic multi-agent demo generator
│   └── client/
│       ├── App.tsx             # Main dashboard workspace & WS client
│       ├── i18n.ts             # EN / TR localization
│       └── components/
│           ├── AgentFlowGraph.tsx    # Interactive pan/zoom DAG canvas
│           ├── SwimlaneTimeline.tsx  # Parallel Gantt swimlanes
│           ├── AnalyticsCharts.tsx   # Tool breakdown, workload & health charts
│           ├── EventStream.tsx       # Searchable live telemetry log
│           ├── InspectorPanel.tsx    # Agent & tool detail drawer
│           └── SetupModal.tsx        # One-click hook setup UI
└── tests/
    └── telemetry.test.ts       # Unit tests for store, JSONL parser & hook installer
```

---

## 🤝 Contributing

Contributions, bug reports, and feature ideas are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## 📄 License

MIT © 2026 [HuseyinPehlivanDev](https://github.com/HuseyinPehlivanDev)
