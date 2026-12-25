import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { HookStatusInfo } from '../shared/types.js';
import {
  discoverTranscriptFiles,
  getClaudeProjectsDir,
  getCodexSessionsDir,
  getHermesSessionsDir,
} from './transcriptWatcher.js';

export const HOOK_EVENTS = [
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
] as const;

const RELAY_MARKER = 'claude-pulse-relay';
const CODEX_RELAY_MARKER = 'claude-pulse-codex-relay';
const STATUSLINE_MARKER = 'statusline-relay.mjs';

export interface HookPaths {
  claudeDir: string;
  settingsPath: string;
  codexDir: string;
  codexConfigPath: string;
  hermesDir: string;
  pulseDir: string;
  relayScriptPath: string;
  codexRelayScriptPath: string;
  statusLineRelayPath: string;
  statusLineOriginalPath: string;
}

export function getHookPaths(homeDir = os.homedir()): HookPaths {
  const claudeDir = path.join(homeDir, '.claude');
  const codexDir = path.join(homeDir, '.codex');
  const hermesDir = path.join(homeDir, '.hermes');
  const pulseDir = path.join(homeDir, '.claude-pulse');
  return {
    claudeDir,
    settingsPath: path.join(claudeDir, 'settings.json'),
    codexDir,
    codexConfigPath: path.join(codexDir, 'config.toml'),
    hermesDir,
    pulseDir,
    relayScriptPath: path.join(pulseDir, 'hook-relay.mjs'),
    codexRelayScriptPath: path.join(pulseDir, 'codex-notify-relay.mjs'),
    statusLineRelayPath: path.join(pulseDir, STATUSLINE_MARKER),
    statusLineOriginalPath: path.join(pulseDir, 'original-statusline.json'),
  };
}

export function buildRelayScript(port = 1453): string {
  return `#!/usr/bin/env node
// ${RELAY_MARKER} — Lightweight, non-blocking telemetry relay for PehlivanCore-Office
const endpoint = process.env.CLAUDE_PULSE_URL || 'http://127.0.0.1:${port}/api/events?provider=claude';
const eventArg = process.argv[2] || '';

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  raw += chunk;
});

process.stdin.on('end', async () => {
  try {
    const parsed = raw.trim() ? JSON.parse(raw) : {};
    if (eventArg && !parsed.hook_event_name) {
      parsed.hook_event_name = eventArg;
    }
    parsed.timestamp = Date.now();
    parsed.source = 'hook';
    parsed.provider = parsed.provider || 'claude';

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
    // Silent by design so Claude Code is never disrupted
  }
  process.exit(0);
});

setTimeout(() => process.exit(0), 1800).unref();
`;
}

export function buildCodexNotifyRelayScript(port = 1453): string {
  return `#!/usr/bin/env node
// ${CODEX_RELAY_MARKER} — Lightweight, non-blocking Codex CLI notify hook relay
const endpoint = process.env.CLAUDE_PULSE_URL || 'http://127.0.0.1:${port}/api/events?provider=codex';
const argPayload = process.argv[2] || '';

async function send() {
  try {
    const parsed = argPayload.trim() ? JSON.parse(argPayload) : {};
    parsed.provider = 'codex';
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
}

send();
setTimeout(() => process.exit(0), 1800).unref();
`;
}

export function buildStatusLineRelayScript(port = 1453): string {
  return `#!/usr/bin/env node
// ${STATUSLINE_MARKER} — Transparent statusLine tee for PehlivanCore-Office live quota & balance!
// Captures Claude Code's exact rate_limits (5h/7d), context_window %, and total_cost_usd,
// saves to ~/.claude-pulse/statusline-live.json, posts to local server, AND forwards stdin/stdout
// verbatim to the user's existing statusLine command (e.g. statusline.ps1).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const pulseDir = path.join(os.homedir(), '.claude-pulse');
const liveFile = path.join(pulseDir, 'statusline-live.json');
const origFile = path.join(pulseDir, 'original-statusline.json');
const endpoint = process.env.CLAUDE_PULSE_QUOTA_URL || 'http://127.0.0.1:${port}/api/quota';

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => { raw += chunk; });

process.stdin.on('end', async () => {
  // 1. Persist live JSON locally + fire non-blocking HTTP push
  try {
    if (raw.trim()) {
      fs.mkdirSync(pulseDir, { recursive: true });
      fs.writeFileSync(liveFile, raw, 'utf8');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 800);
      fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: raw,
        signal: controller.signal,
      }).catch(() => {}).finally(() => clearTimeout(timer));
    }
  } catch {
    // never disrupt Claude statusLine
  }

  // 2. Forward transparently to the user's original statusLine command if one existed
  let origCmd = '';
  try {
    if (fs.existsSync(origFile)) {
      const cfg = JSON.parse(fs.readFileSync(origFile, 'utf8'));
      if (typeof cfg?.command === 'string' && !cfg.command.includes('${STATUSLINE_MARKER}')) {
        origCmd = cfg.command;
      }
    }
  } catch {
    origCmd = '';
  }

  if (!origCmd) {
    process.exit(0);
    return;
  }

  const child = spawn(origCmd, { shell: true, stdio: ['pipe', 'inherit', 'inherit'] });
  child.stdin.end(raw);
  child.on('exit', (code) => process.exit(code ?? 0));
  child.on('error', () => process.exit(0));
});
`;
}

type SettingsHookRule = {
  matcher?: string;
  hooks?: Array<{ type?: string; command?: string; timeout?: number }>;
};

type ClaudeSettings = {
  hooks?: Record<string, SettingsHookRule[]>;
  statusLine?: { type?: string; command?: string; padding?: number };
  [key: string]: unknown;
};

function isPulseRule(rule: SettingsHookRule): boolean {
  return Boolean(
    rule.hooks?.some(
      (h) =>
        typeof h.command === 'string' &&
        (h.command.includes('hook-relay.mjs') || h.command.includes(RELAY_MARKER))
    )
  );
}

export function getHookStatus(homeDir = os.homedir()): HookStatusInfo {
  const paths = getHookPaths(homeDir);
  const claudeProjectsDir = getClaudeProjectsDir(homeDir);
  const codexSessionsDir = getCodexSessionsDir(homeDir);
  const hermesSessionsDir = getHermesSessionsDir(homeDir);

  const claudeProjectsExists = fs.existsSync(claudeProjectsDir);
  const codexSessionsExists = fs.existsSync(codexSessionsDir);
  const hermesSessionsExists = fs.existsSync(hermesSessionsDir);

  const claudeFiles = claudeProjectsExists ? discoverTranscriptFiles(claudeProjectsDir, 50).length : 0;
  const codexFiles = codexSessionsExists ? discoverTranscriptFiles(codexSessionsDir, 50).length : 0;
  const hermesFiles = hermesSessionsExists
    ? discoverTranscriptFiles(hermesSessionsDir, 50, ['.jsonl', '.json']).length
    : 0;

  let configuredEvents: string[] = [];
  if (fs.existsSync(paths.settingsPath)) {
    try {
      const settings = JSON.parse(fs.readFileSync(paths.settingsPath, 'utf8')) as ClaudeSettings;
      if (settings.hooks && typeof settings.hooks === 'object') {
        for (const [eventName, rules] of Object.entries(settings.hooks)) {
          if (Array.isArray(rules) && rules.some(isPulseRule)) {
            configuredEvents.push(eventName);
          }
        }
      }
    } catch {
      configuredEvents = [];
    }
  }

  let codexHookConfigured = false;
  if (fs.existsSync(paths.codexConfigPath)) {
    try {
      const toml = fs.readFileSync(paths.codexConfigPath, 'utf8');
      codexHookConfigured = toml.includes('codex-notify-relay.mjs');
    } catch {
      codexHookConfigured = false;
    }
  }

  const claudeInstalled = fs.existsSync(paths.relayScriptPath) && configuredEvents.length > 0;

  return {
    settingsPath: paths.settingsPath,
    relayScriptPath: paths.relayScriptPath,
    installed: claudeInstalled,
    configuredEvents,
    claudeProjectsDir,
    claudeProjectsExists,
    discoveredTranscripts: claudeFiles + codexFiles + hermesFiles,
    providers: {
      claude: {
        provider: 'claude',
        installed: fs.existsSync(paths.claudeDir),
        dirPath: claudeProjectsDir,
        dirExists: claudeProjectsExists,
        discoveredFiles: claudeFiles,
        hookConfigured: claudeInstalled,
        configPath: paths.settingsPath,
      },
      codex: {
        provider: 'codex',
        installed: fs.existsSync(paths.codexDir),
        dirPath: codexSessionsDir,
        dirExists: codexSessionsExists,
        discoveredFiles: codexFiles,
        hookConfigured: codexHookConfigured,
        configPath: paths.codexConfigPath,
      },
      hermes: {
        provider: 'hermes',
        installed: fs.existsSync(paths.hermesDir),
        dirPath: hermesSessionsDir,
        dirExists: hermesSessionsExists,
        discoveredFiles: hermesFiles,
        hookConfigured: hermesSessionsExists, // Auto-watched via ~/.hermes/sessions
        configPath: path.join(paths.hermesDir, 'config.yaml'),
      },
    },
  };
}

export function installHooks(options?: { port?: number; homeDir?: string }): {
  settingsPath: string;
  relayScriptPath: string;
  backupPath?: string;
  eventsConfigured: string[];
} {
  const port = options?.port ?? 1453;
  const paths = getHookPaths(options?.homeDir);

  fs.mkdirSync(paths.pulseDir, { recursive: true });
  fs.mkdirSync(paths.claudeDir, { recursive: true });

  fs.writeFileSync(paths.relayScriptPath, buildRelayScript(port), { encoding: 'utf8', mode: 0o755 });
  fs.writeFileSync(paths.statusLineRelayPath, buildStatusLineRelayScript(port), {
    encoding: 'utf8',
    mode: 0o755,
  });

  let settings: ClaudeSettings = {};
  let backupPath: string | undefined;

  if (fs.existsSync(paths.settingsPath)) {
    const existingRaw = fs.readFileSync(paths.settingsPath, 'utf8');
    backupPath = `${paths.settingsPath}.claude-pulse.bak`;
    fs.writeFileSync(backupPath, existingRaw, 'utf8');
    try {
      settings = JSON.parse(existingRaw) as ClaudeSettings;
    } catch {
      settings = {};
    }
  }

  // Transparently wrap existing statusLine so user keeps their exact terminal statusLine
  // while PehlivanCore-Office gets real live 5h/7d rate limits, context %, and exact $ cost!
  const currentStatusCmd = settings.statusLine?.command;
  if (currentStatusCmd && !currentStatusCmd.includes(STATUSLINE_MARKER)) {
    fs.writeFileSync(
      paths.statusLineOriginalPath,
      JSON.stringify(settings.statusLine, null, 2) + '\n',
      'utf8'
    );
  }
  const normalizedStatusLinePath = paths.statusLineRelayPath.replace(/\\/g, '/');
  settings.statusLine = {
    type: 'command',
    command: `node "${normalizedStatusLinePath}"`,
    padding: settings.statusLine?.padding ?? 0,
  };

  if (!settings.hooks || typeof settings.hooks !== 'object') {
    settings.hooks = {};
  }

  const normalizedRelayPath = paths.relayScriptPath.replace(/\\/g, '/');

  for (const eventName of HOOK_EVENTS) {
    const existingRules = Array.isArray(settings.hooks[eventName]) ? settings.hooks[eventName] : [];
    const filtered = existingRules.filter((r) => !isPulseRule(r));
    const rule: SettingsHookRule = {
      hooks: [
        {
          type: 'command',
          command: `node "${normalizedRelayPath}" ${eventName}`,
          timeout: 5,
        },
      ],
    };
    if (
      eventName === 'PreToolUse' ||
      eventName === 'PostToolUse' ||
      eventName === 'PostToolUseFailure' ||
      eventName === 'SubagentStart' ||
      eventName === 'SubagentStop'
    ) {
      rule.matcher = '.*';
    }
    filtered.push(rule);
    settings.hooks[eventName] = filtered;
  }

  fs.writeFileSync(paths.settingsPath, JSON.stringify(settings, null, 2) + '\n', 'utf8');

  return {
    settingsPath: paths.settingsPath,
    relayScriptPath: paths.relayScriptPath,
    backupPath,
    eventsConfigured: [...HOOK_EVENTS],
  };
}

export function uninstallHooks(homeDir = os.homedir()): {
  removedEvents: string[];
  relayRemoved: boolean;
} {
  const paths = getHookPaths(homeDir);
  const removedEvents: string[] = [];

  if (fs.existsSync(paths.settingsPath)) {
    try {
      const settings = JSON.parse(fs.readFileSync(paths.settingsPath, 'utf8')) as ClaudeSettings;
      if (settings.hooks && typeof settings.hooks === 'object') {
        for (const eventName of Object.keys(settings.hooks)) {
          const rules = settings.hooks[eventName];
          if (!Array.isArray(rules)) continue;
          const nextRules = rules.filter((r) => !isPulseRule(r));
          if (nextRules.length !== rules.length) {
            removedEvents.push(eventName);
          }
          if (nextRules.length === 0) {
            delete settings.hooks[eventName];
          } else {
            settings.hooks[eventName] = nextRules;
          }
        }
        if (Object.keys(settings.hooks).length === 0) {
          delete settings.hooks;
        }
      }
      // Restore original statusLine if we wrapped it
      if (settings.statusLine?.command?.includes(STATUSLINE_MARKER)) {
        if (fs.existsSync(paths.statusLineOriginalPath)) {
          try {
            settings.statusLine = JSON.parse(
              fs.readFileSync(paths.statusLineOriginalPath, 'utf8')
            ) as ClaudeSettings['statusLine'];
          } catch {
            delete settings.statusLine;
          }
        } else {
          delete settings.statusLine;
        }
      }
      fs.writeFileSync(paths.settingsPath, JSON.stringify(settings, null, 2) + '\n', 'utf8');
    } catch {
      // ignore malformed settings
    }
  }

  let relayRemoved = false;
  if (fs.existsSync(paths.relayScriptPath)) {
    fs.unlinkSync(paths.relayScriptPath);
    relayRemoved = true;
  }
  if (fs.existsSync(paths.statusLineRelayPath)) {
    fs.unlinkSync(paths.statusLineRelayPath);
  }

  return { removedEvents, relayRemoved };
}

export function installCodexHook(options?: { port?: number; homeDir?: string }): {
  configPath: string;
  relayScriptPath: string;
  backupPath?: string;
} {
  const port = options?.port ?? 1453;
  const paths = getHookPaths(options?.homeDir);
  fs.mkdirSync(paths.pulseDir, { recursive: true });
  fs.mkdirSync(paths.codexDir, { recursive: true });

  fs.writeFileSync(paths.codexRelayScriptPath, buildCodexNotifyRelayScript(port), {
    encoding: 'utf8',
    mode: 0o755,
  });

  let existing = '';
  let backupPath: string | undefined;
  if (fs.existsSync(paths.codexConfigPath)) {
    existing = fs.readFileSync(paths.codexConfigPath, 'utf8');
    backupPath = `${paths.codexConfigPath}.claude-pulse.bak`;
    fs.writeFileSync(backupPath, existing, 'utf8');
  }

  const normalizedRelay = paths.codexRelayScriptPath.replace(/\\/g, '/');
  const notifyLine = `notify = ["node", "${normalizedRelay}"] # ${CODEX_RELAY_MARKER}`;

  const lines = existing
    .split(/\r?\n/)
    .filter((l) => !l.includes(CODEX_RELAY_MARKER) && !l.includes('codex-notify-relay.mjs'));

  // Insert at top level (before any [section] table headers in TOML!)
  const firstTableIdx = lines.findIndex((l) => l.trim().startsWith('['));
  if (firstTableIdx === -1) {
    lines.push(notifyLine);
  } else {
    lines.splice(firstTableIdx, 0, notifyLine);
  }

  fs.writeFileSync(paths.codexConfigPath, lines.join('\n').trim() + '\n', 'utf8');

  return {
    configPath: paths.codexConfigPath,
    relayScriptPath: paths.codexRelayScriptPath,
    backupPath,
  };
}

export function uninstallCodexHook(homeDir = os.homedir()): { removed: boolean } {
  const paths = getHookPaths(homeDir);
  let removed = false;
  if (fs.existsSync(paths.codexConfigPath)) {
    const raw = fs.readFileSync(paths.codexConfigPath, 'utf8');
    const filtered = raw
      .split(/\r?\n/)
      .filter((l) => !l.includes(CODEX_RELAY_MARKER) && !l.includes('codex-notify-relay.mjs'));
    fs.writeFileSync(paths.codexConfigPath, filtered.join('\n').trim() + '\n', 'utf8');
    removed = true;
  }
  if (fs.existsSync(paths.codexRelayScriptPath)) {
    fs.unlinkSync(paths.codexRelayScriptPath);
    removed = true;
  }
  return { removed };
}
