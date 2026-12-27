# Good First Issues — Contributor Roadmap

Welcome! Below are **15 scoped, beginner-to-intermediate contribution candidates** grounded directly in the `agent-head-office` codebase. Pick one, open an issue (or comment on an existing one), and submit a focused Pull Request following [CONTRIBUTING.md](../CONTRIBUTING.md).

> **Tip:** Always keep changes 100% local-first, maintain **TR/EN** parity in `src/client/i18n.ts`, and verify with `npm run security:check && npm run typecheck && npm test && npm run test:package`.

---

## Three tasks to try with the [sample session](DEMO.md)

Suggested label for each task below is `good first issue`. Check for an existing issue before opening one. Include English and Turkish labels in `src/client/i18n.ts`.

- **#2 · Filter task history by provider** — In `src/client/components/HistoryTab.tsx`, add a provider selector and visible result count. After the simulation, choose Codex and verify that every visible row belongs to Codex. Choose All to restore the original count. Show a clear empty state when nothing matches.
- **#3 · Show errors only** — In `src/client/components/EventStream.tsx`, keep the existing search and event-type filter. Add a toggle for events with an error. Run the simulation to completion and search for AssertionError. With the toggle on, verify the failed Bash call remains. Clear the search and toggle to restore the full stream.
- **#4 · Copy a tool input** — In `src/client/components/InspectorPanel.tsx`, add a keyboard-accessible copy button next to the displayed input. Test a Bash command and a JSON object. Paste into a plain-text editor and compare with the displayed value. Deny clipboard access and check that the UI reports failure without losing the selection.

## UI, UX & Bilingual Polish

### 1. Add keyboard shortcuts overlay (`?` modal)
- **Area:** `src/client/App.tsx`, `src/client/i18n.ts`
- **Difficulty:** Beginner
- **Scope:** Add a lightweight modal triggered by `?` listing quick tab navigation (`1`–`6`), camera mode switching, and simulation start, with full TR/EN labels.

### 2. Add provider filter chips to Task History tab
- **Area:** `src/client/components/HistoryTab.tsx`, `src/client/i18n.ts`
- **Difficulty:** Beginner
- **Scope:** Allow filtering completed task history by provider (`All`, `Claude`, `Codex`, `Hermes`, `Custom`) and show the filtered item count.

### 3. Add search & severity filter to Live Event Stream
- **Area:** `src/client/components/EventStream.tsx`
- **Difficulty:** Beginner
- **Scope:** Add an "Errors only" toggle alongside the existing text search so developers can isolate failed tool calls quickly.

### 4. Add copy-to-clipboard button on Inspector payloads
- **Area:** `src/client/components/InspectorPanel.tsx`, `src/client/i18n.ts`
- **Difficulty:** Beginner
- **Scope:** Add a one-click copy button with temporary confirmation feedback for inspected event JSON and tool arguments.

### 5. Persist active dashboard tab and theme preference in `localStorage`
- **Area:** `src/client/App.tsx`, `src/client/types/officeSettings.ts`
- **Difficulty:** Beginner
- **Scope:** Restore the user's last selected view tab gracefully on page reload (falling back cleanly to the 3D office tab if invalid or terminal is disabled).

---

## Visualization & 3D Office

### 6. Add SVG export for the Agent Flow Graph (DAG)
- **Area:** `src/client/components/AgentFlowGraph.tsx`, `src/client/utils/agentGraph.ts`
- **Difficulty:** Intermediate
- **Scope:** Provide a local "Export SVG" button that downloads the current DAG topology without any external service calls.

### 7. Add zoom / time-window selector to Swimlane Timeline (Gantt)
- **Area:** `src/client/components/SwimlaneTimeline.tsx`
- **Difficulty:** Intermediate
- **Scope:** Add preset time windows (`Last 5m`, `Last 30m`, `Full Session`) to make long multi-agent runs easier to inspect.

### 8. Add CSV export option to Analytics Charts
- **Area:** `src/client/components/AnalyticsCharts.tsx`, `src/client/utils/format.ts`
- **Difficulty:** Beginner
- **Scope:** Export tool usage counts, average latency, and success rates as a properly escaped local `.csv` file.

### 9. Add a 3D camera "Reset View" shortcut and button
- **Area:** `src/client/components/Office3DScene.tsx`
- **Difficulty:** Beginner
- **Scope:** Allow users who orbited/panned the 3D scene to smoothly return to the default camera angle with a single click or `R` key.

### 10. Display quota warning highlight thresholds in Office Quota Bar
- **Area:** `src/client/components/OfficeQuotaBar.tsx`
- **Difficulty:** Beginner
- **Scope:** Visually emphasize 5h/7d quota gauges when usage crosses 80% (amber) and 95% (red) with accessible contrast in both Light and Dark themes.

---

## CLI, Platform & Watchers

### 11. Add `agent-head-office doctor` CLI diagnostic command
- **Area:** `bin/agent-head-office.mjs`, `tests/`
- **Difficulty:** Intermediate
- **Scope:** Print Node.js version, `node:sqlite` availability, port availability, hook relay status, and detected local AI CLI config directories without modifying any files.

### 12. Support `--no-open` / `--host` CLI flags on `agent-head-office start`
- **Area:** `bin/agent-head-office.mjs`, `src/server/index.ts`
- **Difficulty:** Beginner
- **Scope:** Allow passing `--host 127.0.0.1` explicitly via CLI (keeping loopback default) and add unit tests for CLI flag parsing.

### 13. Add Gemini CLI session log watcher (read-only)
- **Area:** `src/server/transcriptWatcher.ts`, `src/shared/types.ts`, `tests/telemetry.test.ts`
- **Difficulty:** Intermediate
- **Scope:** Detect and parse local read-only Gemini CLI session logs into normalized telemetry events with unit tests using fixture files.

### 14. Improve Linux `.desktop` launcher icon & terminal-free launch
- **Area:** `scripts/install-shortcut.mjs`, `docs/INSTALLATION.md`
- **Difficulty:** Beginner
- **Scope:** Verify generated `~/.local/share/applications/headoffice.desktop` conforms cleanly to `desktop-file-validate` and includes uninstall cleanup tests.

### 15. Expand unit test coverage for `customExecutables` & `hooksInstaller`
- **Area:** `tests/customExecutables.test.ts`, `src/server/hooksInstaller.ts`
- **Difficulty:** Beginner
- **Scope:** Add isolated temp-directory tests verifying that `installHooks` preserves unrelated user hooks, creates a `.bak` backup, and `uninstallHooks` restores original `statusLine` cleanly.
