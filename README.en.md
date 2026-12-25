# ⚡ Arıtk Sanal Ofis — 3D Live Agent Office

**Real-Time 3D Office Visualizer & Multi-Agent Telemetry Dashboard for Claude Code**

[🇹🇷 Türkçe README](README.md) · [Architecture](#architecture) · [Quick Start](#quick-start) · [CLI Commands](#cli-commands)

[![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg)](LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/node-%3E%3D20.0.0-emerald.svg)](https://nodejs.org)
[![Three.js 3D](https://img.shields.io/badge/3D-Three.js%20WebGL-indigo.svg)](https://threejs.org)

---

**Arıtk Sanal Ofis** turns your local **Claude Code** sessions and parallel **subagents** into a living **3D interactive software office** — watch articulated humanoid agents walk to their desks, type on glowing monitors, transfer task energy packets, flash server rack LEDs during terminal commands, and walk to the coffee corner once their job is done.

Also includes a full **Agent Flow Graph (DAG)**, **Parallel Swimlane Gantt Timeline**, **Analytics Charts**, and **Live Event Stream**.

100% local (`127.0.0.1`), zero cloud dependencies.

## 🚀 Quick Start

```bash
git clone https://github.com/HuseyinPehlivanDev/claude-pulse.git
cd claude-pulse
npm install
npm run build
npm start
```

Open **http://localhost:1453**, click **Office Simulation** to preview immediately, or run `npm run hooks:install` to connect your local Claude Code CLI.

## 🛠️ CLI Commands

- `npm run dev` — Run collector (`:1453`) + Vite dev server (`:5173`)
- `npm run build && npm start` — Run single local server on `http://localhost:1453`
- `npm run hooks:install` / `hooks:status` / `hooks:uninstall` — Manage `~/.claude/settings.json` hooks safely
- `npm test` — Run unit tests

## 📄 License

MIT © 2026 [HuseyinPehlivanDev](https://github.com/HuseyinPehlivanDev)