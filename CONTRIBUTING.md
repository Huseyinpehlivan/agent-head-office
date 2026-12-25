# Contributing to Arıtk Sanal Ofis

Thank you for your interest in contributing to **Arıtk Sanal Ofis**!

## Local Development

```bash
git clone https://github.com/HuseyinPehlivanDev/claude-pulse.git
cd claude-pulse
npm install
npm run dev
```

## Checks Before Opening a PR

```bash
npm run typecheck
npm test
npm run build
```

## Ideas & Pull Requests

- New visualization modes (e.g., flamegraphs, file heatmaps, session replay scrubber)
- Native OpenTelemetry (OTLP) receiver mode alongside hooks & JSONL watcher
- Exporting session graphs as SVG / PNG
- Additional localizations

Please keep pull requests focused, well-tested, and local-first (no external telemetry).