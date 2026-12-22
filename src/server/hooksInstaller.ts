import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { HookStatusInfo } from '../shared/types.js';
import { discoverTranscriptFiles, getClaudeProjectsDir } from './transcriptWatcher.js';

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

export interface HookPaths {
  claudeDir: string;
  settingsPath: string;
  pulseDir: string;
  relayScriptPath: string;
}

export function getHookPaths(homeDir = os.homedir()): HookPaths {
  const claudeDir = path.join(homeDir, '.claude');
  const pulseDir = path.join(homeDir, '.claude-pulse');
  return {
    claudeDir,
    settingsPath: path.join(claudeDir, 'settings.json'),
    pulseDir,
    relayScriptPath: path.join(pulseDir, 'hook-relay.mjs'),
  };
}

export function buildRelayScript(port = 4318): string {
  return `#!/usr/bin/env node
// ${RELAY_MARKER} — Lightweight, non-blocking telemetry relay for Claude Pulse
// Never blocks Claude Code: exits 0 silently if local server is offline.

const endpoint = process.env.CLAUDE_PULSE_URL || 'http://127.0.0.1:${port}/api/events';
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
  const claudeProjectsDir = path.join(homeDir, '.claude', 'projects');
  const claudeProjectsExists = fs.existsSync(claudeProjectsDir);
  const discoveredTranscripts = claudeProjectsExists
    ? discoverTranscriptFiles(claudeProjectsDir, 50).length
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

  return {
    settingsPath: paths.settingsPath,
    relayScriptPath: paths.relayScriptPath,
    installed: fs.existsSync(paths.relayScriptPath) && configuredEvents.length > 0,
    configuredEvents,
    claudeProjectsDir: homeDir === os.homedir() ? getClaudeProjectsDir() : claudeProjectsDir,
    claudeProjectsExists,
    discoveredTranscripts,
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
