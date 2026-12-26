# Developer Guide / Geliştirici Rehberi

Welcome to the **Agent Head Office** (`agent-head-office`) codebase! This document explains the project layout, development workflow, testing strategy, and how to extend the application cleanly.

---

## 1. Repository Structure

```text
agent-head-office/
├── assets/
│   └── headoffice.ico            # Desktop shortcut & control window icon
├── bin/
│   └── agent-head-office.mjs     # Standalone CLI (`init`, `status`, `uninstall`, `start`)
├── docs/
│   ├── ARCHITECTURE.md           # System design, telemetry flow, security model
│   ├── DEVELOPMENT.md            # This guide
│   ├── GOOD_FIRST_ISSUES.md      # 15 scoped starter contribution tasks
│   ├── INSTALLATION.md           # Cross-platform installation & provider setup
│   └── RELEASING.md              # Tag-driven release & dual-registry runbook
├── launchers/
│   ├── Agent-Head-Office.vbs     # Windows Start / Stop control window launcher
│   ├── Agent-Head-Office-Start.vbs # Silent background starter
│   ├── Agent-Head-Office-Stop.vbs  # Clean background stopper
│   ├── Create-Desktop-Shortcut.bat # One-click Desktop shortcut installer
│   └── start.bat                 # Interactive Windows launcher
├── scripts/
│   ├── control-panel.ps1         # Native Windows Start / Stop GUI
│   ├── install-shortcut.mjs      # Cross-platform Desktop shortcut installer
│   ├── package-smoke.mjs         # Isolated npm pack & CLI smoke test
│   └── security-check.mjs        # Automated secret & tracked-file hygiene checker
├── src/
│   ├── shared/
│   │   └── types.ts              # Shared TypeScript contracts (client + server)
│   ├── server/
│   │   ├── index.ts              # HTTP API, WebSocket hub, security guards, static server
│   │   ├── dev.ts                # Concurrent dev launcher (server :1453 + Vite :5173)
│   │   ├── store.ts              # In-memory TelemetryStore, compaction & metrics engine
│   │   ├── hooksInstaller.ts     # Safe Claude Code & Codex CLI hook/statusLine installer
│   │   ├── transcriptWatcher.ts  # Incremental JSONL/JSON watcher (Claude, Codex, Hermes)
│   │   ├── hermesWatcher.ts      # Read-only SQLite watcher for Hermes `state.db`
│   │   ├── quotaWatcher.ts       # Live Claude Code statusLine quota & credit reader
│   │   ├── processScanner.ts     # Low-CPU OS process scanner & terminal ancestry detector
│   │   ├── terminalManager.ts    # Cross-platform node-pty session & ring-buffer manager
│   │   └── simulator.ts          # 9-agent multi-provider simulation scenario
│   └── client/
│       ├── App.tsx               # Top bar, WebSocket client, tab routing, settings state
│       ├── i18n.ts               # Bilingual Turkish (tr) & English (en) dictionary
│       ├── types/
│       │   └── officeSettings.ts # Persistent office/theme/desk/manager settings
│       ├── utils/
│       │   ├── agentGraph.ts     # DAG layout computation
│       │   ├── office2dLayout.ts # Pure 2D floorplan model & seating invariants
│       │   ├── officeTextures.ts # Procedural 3D canvas textures (signs, flags, screens)
│       │   ├── processSessions.ts# Synthetic session projection for live CLI processes
│       │   └── format.ts         # Duration, token, and currency formatting helpers
│       └── components/
│           ├── Office3DScene.tsx # Three.js WebGL 3D office scene & character rigs (lazy)
│           ├── Office2DScene.tsx # Zero-WebGL architectural 2D floorplan view (lazy)
│           ├── OfficeQuotaBar.tsx# Live 5h/7d/context/$ quota monitor overlay
│           ├── AgentFlowGraph.tsx# Interactive DAG graph view
│           ├── SwimlaneTimeline.tsx # Parallel Gantt timeline view
│           ├── AnalyticsCharts.tsx  # Tool & cost analytics view
│           ├── HistoryTab.tsx    # Completed/failed task history table
│           ├── TerminalTab.tsx   # Embedded xterm.js + WebSocket PTY terminal
│           ├── InspectorPanel.tsx# Selected agent/tool detail drawer
│           ├── EventStream.tsx   # Live event log drawer
│           └── SetupModal.tsx    # Hook installation & local log scanner modal
└── tests/
    ├── telemetry.test.ts         # Store, parsers, hooks installer, quota & process radar
    ├── security.test.ts          # Origin validation & static path traversal checks
    ├── agentGraph.test.ts        # DAG layout tests
    ├── customExecutables.test.ts # Custom .exe registry & matcher tests
    ├── office2dLayout.test.ts    # 2D floorplan model & seating invariant tests
    ├── officeSettings.test.ts    # Office settings & migration tests
    ├── processOrder.test.ts      # Manager slot ordering tests
    ├── processSessions.test.ts   # Process-to-session projection tests
    ├── processWindows.test.ts    # Terminal ancestry classification tests
    ├── terminalManager.test.ts   # Interactive PTY smoke test (Windows)
    └── updateChecker.test.ts     # Release version check & updater tests
```

---

## 2. Daily Development Workflow

```bash
# 1. Start both backend (:1453) and Vite HMR frontend (:5173)
npm run dev

# 2. Run strict TypeScript check
npm run typecheck

# 3. Run unit & security tests
npm test

# 4. Run repository secret/hygiene scan
npm run security:check

# 5. Build production bundles (dist/client + dist/server)
npm run build

# 6. Run isolated npm tarball & CLI smoke test
npm run test:package
```

When testing production mode locally, remember to run `npm run build` before `npm start` so `dist/client` and `dist/server` reflect your latest changes.

---

## 3. Extending the Project

### Adding a New AI Provider

1. Add the provider ID to `AgentProvider` in `src/shared/types.ts`.
2. Add a process detection signature in `AI_SIGNATURES` inside `src/server/processScanner.ts`.
3. Add a parser in `src/server/transcriptWatcher.ts` (or a dedicated watcher module) that emits `IncomingTelemetryEvent` objects into `TelemetryStore`.
4. Add unit tests in `tests/telemetry.test.ts` covering both process detection and event parsing.

### Adding New UI Text (Bilingual Rule)

- Keep Turkish (`tr`) and English (`en`) strings synchronized in `src/client/i18n.ts`.
- Avoid hardcoding single-language copy directly in JSX components.

### Working on the 3D Office (`Office3DScene.tsx`)

- **Role seating invariant:** Boss (`role === 'main'`), Team Managers (`generalManager` / `manager`), and CMD/terminal-opened agents (`cmd-process` / `proc-*`) must remain seated at their desks; only on-demand task subagents should walk to the coffee lounge upon completion.
- Dispose Three.js geometries, materials, and canvas textures when rebuilding dynamic rigs or wall signs to prevent GPU memory leaks.
- Test both **Dark** and **Light** themes after visual edits.

---

## 4. Code Quality & Security Standards

- Never log or persist raw environment variables, API keys, or sensitive file contents in telemetry events.
- Keep `TelemetryStore` memory-bounded (clamped payload fields + session/tool/event caps).
- Validate any user-supplied paths, dimensions, or origins at the server boundary (`src/server/index.ts`, `src/server/terminalManager.ts`).
