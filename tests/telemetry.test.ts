import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeSessionMetrics,
  normalizeHookPayload,
  summarizeToolInput,
  TelemetryStore,
} from '../src/server/store.js';
import { parseTranscriptLine } from '../src/server/transcriptWatcher.js';
import { getHookStatus, installHooks, uninstallHooks } from '../src/server/hooksInstaller.js';

describe('TelemetryStore & Metrics', () => {
  it('tracks main agent, parallel subagents, tools, and failures', () => {
    const store = new TelemetryStore();

    store.ingest({
      sessionId: 'sess-1',
      eventName: 'SessionStart',
      projectName: 'demo-repo',
      timestamp: 1000,
    });

    store.ingest({
      sessionId: 'sess-1',
      eventName: 'SubagentStart',
      agentId: 'sess-1:sub-1',
      agentName: 'Explore',
      agentType: 'Explore',
      timestamp: 1200,
    });

    store.ingest({
      sessionId: 'sess-1',
      eventName: 'PreToolUse',
      agentId: 'sess-1:sub-1',
      toolUseId: 'tool-1',
      toolName: 'Read',
      toolInput: { file_path: 'src/app.ts' },
      timestamp: 1300,
    });

    store.ingest({
      sessionId: 'sess-1',
      eventName: 'PostToolUse',
      agentId: 'sess-1:sub-1',
      toolUseId: 'tool-1',
      toolName: 'Read',
      toolOutput: 'ok',
      timestamp: 1800,
      tokens: { input: 1000, output: 200 },
    });

    store.ingest({
      sessionId: 'sess-1',
      eventName: 'PreToolUse',
      agentId: 'sess-1:sub-1',
      toolUseId: 'tool-2',
      toolName: 'Bash',
      toolInput: { command: 'npm test' },
      timestamp: 1900,
    });

    store.ingest({
      sessionId: 'sess-1',
      eventName: 'PostToolUseFailure',
      agentId: 'sess-1:sub-1',
      toolUseId: 'tool-2',
      toolName: 'Bash',
      error: 'Exit code 1',
      timestamp: 2400,
    });

    store.ingest({
      sessionId: 'sess-1',
      eventName: 'SubagentStop',
      agentId: 'sess-1:sub-1',
      timestamp: 2500,
    });

    const session = store.getSession('sess-1');
    expect(session).toBeDefined();
    expect(Object.keys(session!.agents)).toHaveLength(2);
    expect(Object.keys(session!.tools)).toHaveLength(2);
    expect(session!.tools['tool-1'].durationMs).toBe(500);
    expect(session!.tools['tool-2'].status).toBe('failed');

    const metrics = computeSessionMetrics(session!);
    expect(metrics.totalAgents).toBe(2);
    expect(metrics.totalTools).toBe(2);
    expect(metrics.failedTools).toBe(1);
    expect(metrics.successRate).toBe(50);
    expect(metrics.avgToolDurationMs).toBe(500);
    expect(metrics.totalInputTokens).toBe(1000);
  });

  it('normalizes raw Claude Code hook payloads', () => {
    const normalized = normalizeHookPayload({
      hook_event_name: 'PreToolUse',
      session_id: 'abc-123',
      cwd: '/Users/dev/my-app',
      tool_name: 'Edit',
      tool_use_id: 'tu_99',
      tool_input: { file_path: '/Users/dev/my-app/src/index.ts' },
    });

    expect(normalized.eventName).toBe('PreToolUse');
    expect(normalized.sessionId).toBe('abc-123');
    expect(normalized.projectName).toBe('my-app');
    expect(normalized.toolName).toBe('Edit');
    expect(summarizeToolInput('Edit', normalized.toolInput)).toBe('src/index.ts');
  });
});

describe('Transcript JSONL Parser', () => {
  it('parses assistant tool_use and Task subagent blocks', () => {
    const line = JSON.stringify({
      type: 'assistant',
      sessionId: 'tr-1',
      cwd: '/repo/pulse',
      timestamp: '2026-01-01T00:00:00.000Z',
      message: {
        role: 'assistant',
        model: 'claude-sonnet-4-6',
        usage: { input_tokens: 500, output_tokens: 150 },
        content: [
          {
            type: 'tool_use',
            id: 'toolu_abc12345',
            name: 'Task',
            input: {
              subagent_type: 'Explore',
              description: 'Find auth routes',
              prompt: 'Locate auth middleware',
            },
          },
        ],
      },
    });

    const events = parseTranscriptLine(line, 'fallback', 'pulse');
    expect(events.map((e) => e.eventName)).toEqual(['SubagentStart', 'PreToolUse']);
    expect(events[0].agentType).toBe('Explore');
    expect(events[0].tokens?.input).toBe(500);
  });
});

describe('Hook Installer', () => {
  it('safely installs and uninstalls hooks without clobbering existing user hooks', () => {
    const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-pulse-test-'));
    try {
      const claudeDir = path.join(tmpHome, '.claude');
      fs.mkdirSync(claudeDir, { recursive: true });
      const settingsFile = path.join(claudeDir, 'settings.json');
      fs.writeFileSync(
        settingsFile,
        JSON.stringify({
          theme: 'dark',
          hooks: {
            PreToolUse: [
              { matcher: 'Bash', hooks: [{ type: 'command', command: 'echo user-hook' }] },
            ],
          },
        })
      );

      const installed = installHooks({ homeDir: tmpHome, port: 4318 });
      expect(fs.existsSync(installed.relayScriptPath)).toBe(true);
      expect(installed.backupPath && fs.existsSync(installed.backupPath)).toBe(true);

      const status = getHookStatus(tmpHome);
      expect(status.installed).toBe(true);
      expect(status.configuredEvents.length).toBeGreaterThanOrEqual(8);

      const afterInstall = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
      expect(afterInstall.theme).toBe('dark');
      expect(afterInstall.hooks.PreToolUse).toHaveLength(2);

      const removed = uninstallHooks(tmpHome);
      expect(removed.relayRemoved).toBe(true);

      const afterUninstall = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
      expect(afterUninstall.theme).toBe('dark');
      expect(afterUninstall.hooks.PreToolUse).toHaveLength(1);
      expect(afterUninstall.hooks.PreToolUse[0].hooks[0].command).toBe('echo user-hook');
    } finally {
      fs.rmSync(tmpHome, { recursive: true, force: true });
    }
  });
});
