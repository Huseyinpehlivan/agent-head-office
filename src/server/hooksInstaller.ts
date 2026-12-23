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

export interface HookPaths {
  claudeDir: string;
  settingsPath: string;
  codexDir: string;
  codexConfigPath: string;
  hermesDir: string;
  pulseDir: string;
  relayScriptPath: string;
  codexRelayScriptPath: string;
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
  };
}

export function buildRelayScript(port = 4318): string {
  return `#!/usr/bin/env node
// ${RELAY_MARKER} — Lightweight, non-blocking telemetry relay for Claude Pulse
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

export function buildCodexNotifyRelayScript(port = 4318): string {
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

type SettingsHookRule = {
  matcher?: string;
  hooks?: Array<{ type?: string; command?: string; timeout?: number }>;
};

type ClaudeSettings = {
  hooks?: Record<string, SettingsHookRule[]>;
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
  const port = options?.port ?? 4318;
  const paths = getHookPaths(options?.homeDir);

  fs.mkdirSync(paths.pulseDir, { recursive: true });
  fs.mkdirSync(paths.claudeDir, { recursive: true });

  fs.writeFileSync(paths.relayScriptPath, buildRelayScript(port), { encoding: 'utf8', mode: 0o755 });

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
        fs.writeFileSync(paths.settingsPath, JSON.stringify(settings, null, 2) + '\n', 'utf8');
      }
    } catch {
      // ignore malformed settings
    }
  }

  let relayRemoved = false;
  if (fs.existsSync(paths.relayScriptPath)) {
    fs.unlinkSync(paths.relayScriptPath);
    relayRemoved = true;
  }

  return { removedEvents, relayRemoved };
}

export function installCodexHook(options?: { port?: number; homeDir?: string }): {
  configPath: string;
  relayScriptPath: string;
  backupPath?: string;
} {
  const port = options?.port ?? 4318;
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
