# Contributing to Agent Head Office

Thank you for your interest in contributing to **Agent Head Office** (`agent-head-office`)! We welcome developers, designers, and AI tooling enthusiasts from around the world.

Please read our [Code of Conduct](CODE_OF_CONDUCT.md) and [Security Policy](SECURITY.md) before participating.

---

## Core Design Principles

1. **100% Local-First & Private:** Never introduce cloud telemetry, external analytics, or mandatory external API calls.
2. **Non-Blocking Observation:** Installed CLI hooks must always fail silently and never slow down or block Claude Code, Codex CLI, or Hermes Agent.
3. **Bilingual Parity (TR / EN):** Every user-facing string in the UI should support both Turkish (`tr`) and English (`en`) via `src/client/i18n.ts`.
4. **Cross-Platform Friendly:** Keep core server, watchers, and UI compatible with Windows, macOS, and Linux (Node.js >= 20).

---

## Getting Started

1. Fork the repository and clone your fork:
   ```bash
   git clone https://github.com/<your-username>/agent-head-office.git
   cd agent-head-office
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the development environment (local collector `:1453` + Vite HMR `:5173`):
   ```bash
   npm run dev
   ```
4. Read [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and [docs/GOOD_FIRST_ISSUES.md](docs/GOOD_FIRST_ISSUES.md) to explore the codebase and starter tasks.

---

## Branch & Commit Guidelines

- Create a focused branch from `main`:
  - `feat/<short-name>` for new features
  - `fix/<short-name>` for bug fixes
  - `docs/<short-name>` for documentation updates
  - `refactor/<short-name>` for internal improvements
- Use [Conventional Commits](https://www.conventionalcommits.org/) for clear history:
  - `feat: add session export filter by provider`
  - `fix: clamp terminal resize bounds on small viewports`
  - `docs: add macOS installation notes`

---

## Verification Checklist Before Opening a Pull Request

Run all checks locally and ensure they pass with zero errors:

```bash
npm run security:check
npm run typecheck
npm test
npm run build
npm run test:package
```

- Add or update unit tests under `tests/` when changing server parsing, store logic, process scanning, security rules, or settings.
- For release and tagging procedures, see [docs/RELEASING.md](docs/RELEASING.md).
- For UI / 3D visual changes, attach a before/after screenshot (both Dark and Light modes if applicable) to your Pull Request.
- Never commit `.env` files, personal session logs, API keys, or local exports.

---

## High-Impact Areas for Contributions

- Additional AI CLI providers & watchers (e.g., Gemini CLI transcripts, OpenCode, Aider, MCP telemetry)
- New 3D office themes, props, and accessibility improvements
- Session replay scrubber & SVG/PNG graph export
- OpenTelemetry (OTLP) local receiver mode
- Additional UI languages beyond Turkish and English
