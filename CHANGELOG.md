# Changelog

All notable changes to **Agent Head Office** (`@huseyinpehlivan/agent-head-office`) are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [v1.0.0] - 2026-12-25

### Added
- **Interactive 3D Virtual Office (Three.js WebGL):** Light & Dark themes, customizable office signboard (`PehlivanCore HeadOffice`), universal `Boss` & `Team Managers` roles, permanently seated terminal agents, coffee breaks for completed task subagents, LEGO-inspired digital character styles (`Classic`, `Matrix`, `Jedi`, `Trooper`), country flag & 2-color HEX banner, and 4 camera modes.
- **Multi-AI Provider Support:** Claude Code (10 lifecycle hooks, JSONL watcher, live 5h/7d/context/`$` `statusLine` quota monitor), OpenAI Codex CLI (`notify` hook + rollout JSONL watcher), Hermes Agent (read-only `node:sqlite` `state.db` + session files + webhook), plus OS process radar for Gemini CLI, Aider, OpenCode, and Ollama.
- **Custom AI `.exe` / Binary Registration:** Register any local AI `.exe` or CLI path privately in `~/.claude-pulse/custom-executables.json` from **Hooks Setup**.
- **Full Observability Views:** Agent Flow Graph (DAG), Parallel Swimlane Timeline (Gantt), Analytics Charts, Live Quota Bar, Task History, and Embedded ConPTY/`xterm.js` Terminal.
- **In-App Update Checker & 1-Click Self-Updater:** Non-intrusive corner alert when a newer GitHub Release is available (`GET /api/version/check`, `POST /api/version/update`) with one-click update & restart (can be disabled via `DISABLE_UPDATE_CHECK=true`).
- **Desktop Start / Stop Launcher (`HeadOffice`):** Cross-platform shortcut installer (`npm run shortcut:install` / `Create-Desktop-Shortcut.bat`) with native Windows Start / Stop / Open Dashboard control window.
- **Local-First Security & Open-Source Infrastructure:** Loopback-only binding (`127.0.0.1`), HTTP & WebSocket `Origin` validation (CSRF / CSWSH protection), static path-traversal guards, `ENABLE_TERMINAL=false` switch, automated `npm run security:check`, GitHub Actions CI, Dependabot, and automated SemVer GitHub Releases + GitHub Packages publishing.
