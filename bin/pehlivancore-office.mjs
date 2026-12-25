#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const HOOK_EVENTS = [
  'SessionStart',
  'SessionEnd',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'PostToolUseFailure',
  'SubagentStart',
  'SubagentStop',
  'Notification',
  'Stop',
];

const command = process.argv[2] || 'help';
const portIdx = process.argv.indexOf('--port');
const port = portIdx !== -1 && process.argv[portIdx + 1] ? Number(process.argv[portIdx + 1]) : 1453;

const homeDir = os.homedir();
const claudeDir = path.join(homeDir, '.claude');
const settingsPath = path.join(claudeDir, 'settings.json');
const pulseDir = path.join(homeDir, '.claude-pulse');
const relayScriptPath = path.join(pulseDir, 'hook-relay.mjs');

function isPulseRule(rule) {
  return Boolean(
    rule?.hooks?.some(
      (h) =>
        typeof h.command === 'string' &&
        (h.command.includes('hook-relay.mjs') || h.command.includes('claude-pulse-relay'))
    )
  );
}

function buildRelayScript(targetPort) {
  return `#!/usr/bin/env node
// claude-pulse-relay — Lightweight, non-blocking telemetry relay for PehlivanCore-Office
const endpoint = process.env.CLAUDE_PULSE_URL || 'http://127.0.0.1:${targetPort}/api/events';
const eventArg = process.argv[2] || '';

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => { raw += chunk; });
process.stdin.on('end', async () => {
  try {
    const parsed = raw.trim() ? JSON.parse(raw) : {};
    if (eventArg && !parsed.hook_event_name) parsed.hook_event_name = eventArg;
    parsed.timestamp = Date.now();
    parsed.source = 'hook';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    try {
      await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Silent when server is offline
  }
  process.exit(0);
});
setTimeout(() => process.exit(0), 1800).unref();
`;
}

if (command === 'init' || command === 'install') {
  fs.mkdirSync(pulseDir, { recursive: true });
  fs.mkdirSync(claudeDir, { recursive: true });
  fs.writeFileSync(relayScriptPath, buildRelayScript(port), { encoding: 'utf8', mode: 0o755 });

  let settings = {};
  if (fs.existsSync(settingsPath)) {
    const raw = fs.readFileSync(settingsPath, 'utf8');
    fs.writeFileSync(`${settingsPath}.claude-pulse.bak`, raw, 'utf8');
    try {
      settings = JSON.parse(raw);
    } catch {
      settings = {};
    }
  }

  if (!settings.hooks || typeof settings.hooks !== 'object') {
    settings.hooks = {};
  }

  const normalizedRelayPath = relayScriptPath.replace(/\\/g, '/');
  for (const eventName of HOOK_EVENTS) {
    const existing = Array.isArray(settings.hooks[eventName]) ? settings.hooks[eventName] : [];
    const filtered = existing.filter((r) => !isPulseRule(r));
    const rule = {
      hooks: [{ type: 'command', command: `node "${normalizedRelayPath}" ${eventName}`, timeout: 5 }],
    };
    if (
      ['PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'SubagentStart', 'SubagentStop'].includes(
        eventName
      )
    ) {
      rule.matcher = '.*';
    }
    filtered.push(rule);
    settings.hooks[eventName] = filtered;
  }

  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n', 'utf8');
  console.log('✅ PehlivanCore-Office hooks installed successfully!');
  console.log(`   Relay script : ${relayScriptPath}`);
  console.log(`   Settings     : ${settingsPath}`);
  console.log(`   Events       : ${HOOK_EVENTS.join(', ')}`);
  console.log(`\nRun "npm run dev" or "npm start" and open http://localhost:${port}`);
} else if (command === 'uninstall' || command === 'remove') {
  if (fs.existsSync(settingsPath)) {
    try {
      const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      if (settings.hooks && typeof settings.hooks === 'object') {
        for (const eventName of Object.keys(settings.hooks)) {
          if (!Array.isArray(settings.hooks[eventName])) continue;
          settings.hooks[eventName] = settings.hooks[eventName].filter((r) => !isPulseRule(r));
          if (settings.hooks[eventName].length === 0) delete settings.hooks[eventName];
        }
        if (Object.keys(settings.hooks).length === 0) delete settings.hooks;
        fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n', 'utf8');
      }
    } catch {
      // ignore
    }
  }
  if (fs.existsSync(relayScriptPath)) {
    fs.unlinkSync(relayScriptPath);
  }
  console.log('🧹 PehlivanCore-Office hooks removed cleanly.');
} else if (command === 'status') {
  let events = [];
  if (fs.existsSync(settingsPath)) {
    try {
      const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      for (const [k, v] of Object.entries(settings.hooks || {})) {
        if (Array.isArray(v) && v.some(isPulseRule)) events.push(k);
      }
    } catch {
      // ignore
    }
  }
  const installed = fs.existsSync(relayScriptPath) && events.length > 0;
  console.log(`PehlivanCore-Office Hook Status: ${installed ? 'INSTALLED ✅' : 'NOT INSTALLED ❌'}`);
  console.log(`Settings path : ${settingsPath}`);
  console.log(`Relay script  : ${relayScriptPath}`);
  console.log(`Active events : ${events.length ? events.join(', ') : 'none'}`);
} else if (command === 'start') {
  const serverEntry = path.join(projectRoot, 'dist', 'server', 'server', 'index.js');
  if (!fs.existsSync(serverEntry)) {
    console.error('Build not found. Run "npm run build" first, or use "npm run dev".');
    process.exit(1);
  }
  const child = spawn(process.execPath, [serverEntry, '--port', String(port)], {
    stdio: 'inherit',
  });
  child.on('exit', (code) => process.exit(code ?? 0));
} else {
  console.log(`
PehlivanCore-Office CLI — 3D Real-Time Multi-Agent Virtual Office & Visualizer

Usage:
  pehlivancore-office init [--port 1453]   Install Claude Code telemetry hooks into ~/.claude/settings.json
  pehlivancore-office status               Check hook installation status
  pehlivancore-office uninstall            Remove PehlivanCore-Office hooks cleanly
  pehlivancore-office start [--port 1453]  Start the local dashboard server
`);
}