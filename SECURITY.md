# Security Policy / Güvenlik Politikası

## Supported Versions

| Version | Supported |
| ------- | --------- |
| `1.x`   | ✅ Yes    |
| `< 1.0` | ❌ No     |

## Local-First Security Architecture

**Agent Head Office** (`agent-head-office`) is designed to run **100% locally** on your machine (`127.0.0.1`):

- **Zero External Telemetry:** No prompts, source code, session logs, tokens, or usage metrics are ever transmitted to any external server.
- **No Cloud API Keys Required:** The dashboard reads local hook events, local transcript/SQLite files, and OS process lists — it never requires Anthropic, OpenAI, or other API keys.
- **Origin Validation (CSRF / CSWSH Protection):** HTTP API endpoints and WebSocket connections (including the embedded PTY terminal) strictly validate browser `Origin` headers against loopback origins (`localhost` / `127.0.0.1` / `[::1]`).
- **Optional Terminal Lock-Down:** If you do not need the embedded terminal tab, set `ENABLE_TERMINAL=false` to disable all `/api/terminals` and terminal WebSocket endpoints completely.
- **Safe Static Serving:** Static frontend assets are served with strict path-traversal protection and standard security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).

> ⚠️ **Important:** Do **not** bind `HOST=0.0.0.0` or expose port `1453` to an untrusted network, especially while `ENABLE_TERMINAL=true`.

## Reporting a Vulnerability

If you discover a security vulnerability, **please do NOT open a public GitHub Issue**.

1. Use **GitHub Private Vulnerability Reporting** via the repository's **Security → Advisories → Report a vulnerability** page.
2. Include as much detail as possible:
   - Affected component/file and reproduction steps
   - Impact assessment (e.g., XSS, CSRF, path traversal, privilege escalation)
   - Suggested fix or mitigation, if available

### Response Timeline

- **Acknowledgment:** Within 48 hours
- **Initial Triage & Assessment:** Within 5 business days
- **Fix & Coordinated Disclosure:** As soon as a verified patch is ready, credited to the reporter (unless anonymity is requested)

## Security Hygiene for Contributors

Before pushing or opening a pull request, run:

```bash
npm run security:check
```

Never commit `.env` files, API keys, private keys, personal `~/.claude` / `~/.codex` / `~/.hermes` logs, SQLite databases, or exported session telemetry JSON files.
