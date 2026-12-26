# Changelog

All notable changes to **Agent Head Office** (`@huseyinpehlivan/agent-head-office`) are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [v1.1.1] - 2026-12-26

### Added
- **Desktop & Custom AI `.exe` Office Integration (`src/server/processScanner.ts`, `src/client/utils/processSessions.ts`, `src/client/App.tsx`):** Auto-detects standalone desktop AI `.exe` apps (**ChatGPT**, **Copilot** / `gh copilot`, **Cursor**, **Windsurf**, **LM Studio**, **Antigravity**) and user-registered custom `.exe` binaries, surfacing them just like open AI terminals in the top bar and as seated Team Managers in both the **3D** and **2D** Agent Office views (filtering out Electron helper subprocesses and `msedgewebview2`).
- **Tests (`tests/telemetry.test.ts`, `tests/processSessions.test.ts`):** Added desktop AI `.exe` matching and `isOfficeProcess` coverage (**51 tests across 11 suites**).

## [v1.1.0] - 2026-12-26

### Added
- **2D Agent Office Floorplan (`src/client/components/Office2DScene.tsx`, `src/client/utils/office2dLayout.ts`):** Dedicated **`2D Agent Office` / `2D Ajan Ofisi`** tab right next to `3D Agent Office` with zero WebGL/Three.js overhead (~17.4 kB / 4.8 kB gzip), full Dark & Light theme parity, bilingual TR/EN labels, Boss Desk, live 8-LED Server Rack, Coffee Corner ☕ (completed task subagents only), Team Managers row, 4 Team Pods, Compact/Floorplan toggle, inline desk rename, and right-hand Inspector selection.
- **Antigravity Process Radar (`src/server/processScanner.ts`):** Built-in detection for `Antigravity.exe` and `agy.exe` (`agy`) with Electron helper subprocess filtering (`--type=renderer/gpu-process/utility/crashpad`), scratch-path exclusion, `TERMINAL_HOSTS` recognition, and desktop host deduplication parity.
- **Isolated Package & CLI Smoke Test (`scripts/package-smoke.mjs`):** Added `npm run test:package` and `prepack` build hook validating tarball contents, isolated `HOME`/`USERPROFILE`, CLI `--version`/`--help`, server boot (`/api/health` and `/`), and Windows process-tree cleanup (`taskkill`).
- **Release & Contributor Guides:** Added [docs/RELEASING.md](docs/RELEASING.md) and 15 codebase-grounded starter tasks in [docs/GOOD_FIRST_ISSUES.md](docs/GOOD_FIRST_ISSUES.md).
- **CLI Ergonomics (`bin/agent-head-office.mjs`):** Added `--version`/`-v`, `--help`/`-h`, strict `--port` validation (rejecting missing/invalid values), and clean `SIGINT`/`SIGTERM` signal forwarding.
- **Unit Tests (`tests/office2dLayout.test.ts`, `tests/telemetry.test.ts`):** Expanded test coverage to **50 tests across 11 suites**.

### Changed
- **Client Bundle Code-Splitting (`src/client/App.tsx`, `vite.config.ts`):** Lazy-loaded `Office3DScene`, `Office2DScene`, `TerminalTab`, `AgentFlowGraph`, `SwimlaneTimeline`, and `AnalyticsCharts` with Vite `manualChunks` (`vendor-three`, `vendor-xterm`, `vendor-react`, `vendor-icons`), shrinking main `index.js` from ~1,402 kB to ~147 kB with zero Vite chunk warnings.
- **Safe Tag-Driven Dual-Registry Release Workflow (`.github/workflows/release.yml`):** Triggers exclusively from matching `vX.Y.Z` tags (verifying `package.json` version parity, never auto-committing to `main`), publishes to GitHub Packages, and optionally publishes to public `npmjs.org` automatically when `NPM_TOKEN` is configured.
- **Cross-Platform CI Matrix v7 (`.github/workflows/ci.yml`):** Upgraded to `actions/checkout@v7` and `actions/setup-node@v7` across Ubuntu, macOS, and Windows (Node 20 & 22) including `npm run test:package`.
- **Server Direct-Execution & Shutdown (`src/server/index.ts`):** Added symlink-safe direct execution detection, strict `--port` validation, and graceful `SIGINT`/`SIGTERM` shutdown.
- **Documentation:** Updated Windows/macOS/Linux installation (`docs/INSTALLATION.md` with scoped GitHub Packages `~/.npmrc` & `npmjs.org` instructions), `docs/DEVELOPMENT.md`, PR template, contributing checklist, and bilingual READMEs.

## [v1.0.2] - 2026-12-25

### Added
- Live version badge displayed next to the `LIVE` indicator in the dashboard header.

## [v1.0.1] - 2026-12-25

### Added
- Dark & Light 3D office screenshots in `README.md` and `README.tr.md`.
- Localized History tab labels for Turkish and English.

## [v1.0.0] - 2026-12-25

### Added
- **Interactive 3D Virtual Office (Three.js WebGL):** Light & Dark themes, customizable office signboard (`PehlivanCore HeadOffice`), universal `Boss` & `Team Managers` roles, permanently seated terminal agents, coffee breaks for completed task subagents, LEGO-inspired digital character styles (`Classic`, `Matrix`, `Jedi`, `Trooper`), country flag & 2-color HEX banner, and 4 camera modes.
- **Multi-AI Provider Support:** Claude Code (10 lifecycle hooks, JSONL watcher, live 5h/7d/context/`$` `statusLine` quota monitor), OpenAI Codex CLI (`notify` hook + rollout JSONL watcher), Hermes Agent (read-only `node:sqlite` `state.db` + session files + webhook), plus OS process radar for Gemini CLI, Aider, OpenCode, and Ollama.
- **Custom AI `.exe` / Binary Registration:** Register any local AI `.exe` or CLI path privately in `~/.claude-pulse/custom-executables.json` from **Hooks Setup**.
- **Full Observability Views:** Agent Flow Graph (DAG), Parallel Swimlane Timeline (Gantt), Analytics Charts, Live Quota Bar, Task History, and Embedded ConPTY/`xterm.js` Terminal.
- **In-App Update Checker & 1-Click Self-Updater:** Non-intrusive corner alert when a newer GitHub Release is available (`GET /api/version/check`, `POST /api/version/update`) with one-click update & restart (can be disabled via `DISABLE_UPDATE_CHECK=true`).
- **Desktop Start / Stop Launcher (`HeadOffice`):** Cross-platform shortcut installer (`npm run shortcut:install` / `Create-Desktop-Shortcut.bat`) with native Windows Start / Stop / Open Dashboard control window.
- **Local-First Security & Open-Source Infrastructure:** Loopback-only binding (`127.0.0.1`), HTTP & WebSocket `Origin` validation (CSRF / CSWSH protection), static path-traversal guards, `ENABLE_TERMINAL=false` switch, automated `npm run security:check`, GitHub Actions CI, Dependabot, and SemVer GitHub Releases + GitHub Packages publishing.
