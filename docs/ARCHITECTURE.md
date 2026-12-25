# System Architecture / Sistem Mimarisi

**Agent Head Office** (`agent-head-office`) is a local-first, event-driven observability server paired with a React 19 + Three.js WebGL frontend.

---

## 1. High-Level Data Flow

```mermaid
sequenceDiagram
    participant CLI as AI CLI (Claude / Codex / Hermes)
    participant Relay as Local Hook Relay / File Watcher
    participant Server as Node HTTP + WS Server (127.0.0.1:1453)
    participant Store as TelemetryStore (In-Memory)
    participant UI as React + Three.js Client

    CLI->>Relay: Lifecycle event / JSONL line / SQLite row / statusLine JSON
    Relay->>Server: POST /api/events or /api/quota (or file poll)
    Server->>Store: normalizeHookPayload() -> store.ingest()
    Store-->>Server: Batched session update (150 ms debounce)
    Server-->>UI: WebSocket broadcast (session_update / processes_update / quota_update)
    UI->>UI: Update 3D character rigs, monitors, DAG graph, Gantt & quota bars
```

---

## 2. Backend Subsystems (`src/server/`)

### Telemetry Store (`store.ts`)
- Holds up to `30` active/recent sessions in memory, with bounded per-session collections (`300` events, `400` tools, `100` prompts) and payload clamping (`compactEvent`, `compactToolInput`) to guarantee stable long-running RAM usage (~80–100 MB).
- Deduplicates streaming token usage by `messageId` and computes latest-turn `contextTokens` accurately rather than summing cached reads across turns.
- Reconciles stale non-simulator sessions from `running` → `completed` after `90s` of inactivity.

### Multi-Source Ingestion
1. **HTTP Hooks (`hooksInstaller.ts` + `/api/events`):** Lightweight Node relay scripts installed under `~/.claude-pulse/` forward Claude Code & Codex CLI events with a 1.2s abort timeout and silent exit so the host CLI is never blocked.
2. **Incremental Transcript Watcher (`transcriptWatcher.ts`):** Tracks byte offsets per `.jsonl` file (up to 2 MB chunks) for Claude Code (`~/.claude/projects`), Codex CLI (`~/.codex/sessions`), and Hermes Agent (`~/.hermes/sessions`).
3. **Hermes SQLite Watcher (`hermesWatcher.ts`):** Lazily loads Node's built-in `node:sqlite` (`DatabaseSync` with `{ readOnly: true }`) to poll Hermes `state.db` incrementally by `messages.id`.
4. **Live Quota Watcher (`quotaWatcher.ts`):** Ingests exact Claude Code `statusLine` payloads (5h/7d rate limits, reset timestamps, `context_window` %, and `total_cost_usd`).
5. **OS Process Radar (`processScanner.ts`):** Uses fast `tasklist.exe` + periodic targeted `Win32_Process` CIM queries on Windows, and `ps -eo pid,ppid,etimes,comm,args` on macOS/Linux. Classifies process ancestry against known terminal hosts so child helper processes aren't double-counted.

### Embedded PTY Terminal (`terminalManager.ts`)
- Manages interactive pseudo-terminals via `node-pty` (`cmd.exe` / `powershell.exe` on Windows, `$SHELL` / `/bin/bash` on Unix).
- Maintains a single output listener per PTY with an `80,000`-character ring buffer so reconnecting browser tabs restore terminal history via `?backlog=1` without duplicating listeners.
- Terminal WebSockets are tracked separately from dashboard telemetry broadcasts to avoid unnecessary memory/network traffic.

---

## 3. Frontend Subsystems (`src/client/`)

- **3D Virtual Office (`Office3DScene.tsx` + `officeTextures.ts`):** Procedural Three.js WebGL scene with `RoomEnvironment` PBR lighting, dynamic room expansion as agent count grows, LEGO-inspired articulated character rigs, and distance-scaled floating status bubbles.
- **Role-Based Seating Model:**
  - `staysSeated(agent)` keeps Boss, Team Managers, and CMD/terminal-hosted agents permanently seated at their assigned desks.
  - Task-spawned subagents walk from dispatch to desk, animate typing according to tool type, celebrate on completion, and walk to the coffee corner.
- **Views & State (`App.tsx`):** Single WebSocket connection hydrates initial snapshot (`sessions`, `hookStatus`, `detectedProcesses`, `liveQuota`), merges live process projections (`processSessions.ts`), and persists visual preferences in `localStorage` (`officeSettings.ts`).

---

## 4. Security Architecture

| Layer | Control |
| :--- | :--- |
| **Network Exposure** | Bound to `127.0.0.1` by default (`HOST` env var). |
| **Cross-Origin Defense** | `isAllowedOrigin()` validates HTTP & WebSocket `Origin` headers against loopback origins (`localhost`, `127.0.0.1`, `[::1]`) — blocking external sites from invoking `/api/terminals`, `/api/hooks/*`, or `/ws`. |
| **Static Asset Safety** | `resolveStaticPath()` enforces `path.relative` containment and blocks traversal, sibling-prefix bypasses, null bytes, and malformed URI encoding. |
| **Resource Limits** | `readJsonBody()` enforces a 2 MB hard cap and immediately destroys oversized request streams; terminal `resize()` clamps dimensions (`10..500` × `5..200`). |
| **Optional Terminal Lock-Down** | Setting `ENABLE_TERMINAL=false` disables all terminal REST endpoints and WebSocket upgrades. |
| **Repository Hygiene** | `scripts/security-check.mjs` runs in CI to block accidental commits of `.env`, keys, tokens, databases, or local user paths. |
