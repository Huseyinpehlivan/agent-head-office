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
import { parseCodexLine, parseHermesLine, parseTranscriptLine } from '../src/server/transcriptWatcher.js';
import {
  getHookStatus,
  installCodexHook,
  installHooks,
  uninstallCodexHook,
  uninstallHooks,
} from '../src/server/hooksInstaller.js';
import {
  collapseStandaloneDesktopProcesses,
  LiveProcessScanner,
  matchAiProcess,
} from '../src/server/processScanner.js';
import { parseClaudeStatusLinePayload } from '../src/server/quotaWatcher.js';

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

  it('parses OpenAI Codex CLI rollout JSONL function_call and token_count lines', () => {
    const callLine = JSON.stringify({
      type: 'response_item',
      timestamp: '2026-08-04T21:14:09.000Z',
      payload: {
        type: 'function_call',
        name: 'shell',
        call_id: 'call_42',
        arguments: JSON.stringify({ command: 'npm test' }),
      },
    });
    const events = parseCodexLine(callLine, 'abc123');
    expect(events).toHaveLength(1);
    expect(events[0].provider).toBe('codex');
    expect(events[0].eventName).toBe('PreToolUse');
    expect(events[0].toolName).toBe('shell');
  });

  it('parses Hermes Agent tool_calls and subagent delegation lines', () => {
    const hermesLine = JSON.stringify({
      session_id: 'h-99',
      role: 'assistant',
      model: 'hermes-4-70b',
      tool_calls: [
        {
          id: 'tc_1',
          function: {
            name: 'delegate_research',
            arguments: JSON.stringify({ query: 'redis lock' }),
          },
        },
      ],
      usage: { prompt_tokens: 400, completion_tokens: 120 },
    });
    const events = parseHermesLine(hermesLine, 'h-99');
    expect(events.map((e) => e.eventName)).toEqual(['SubagentStart', 'PreToolUse']);
    expect(events[0].provider).toBe('hermes');
    expect(events[1].tokens?.input).toBe(400);
  });
});

describe('Codex Hook Installer', () => {
  it('installs and uninstalls Codex notify hook cleanly in config.toml', () => {
    const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-pulse-codex-'));
    try {
      const codexDir = path.join(tmpHome, '.codex');
      fs.mkdirSync(codexDir, { recursive: true });
      const cfg = path.join(codexDir, 'config.toml');
      fs.writeFileSync(cfg, 'model = "gpt-5.3-codex"\n[mcp_servers]\n');

      installCodexHook({ homeDir: tmpHome, port: 4318 });
      const status = getHookStatus(tmpHome);
      expect(status.providers.codex.hookConfigured).toBe(true);
      const afterInstall = fs.readFileSync(cfg, 'utf8');
      expect(afterInstall).toContain('notify = ["node"');
      expect(afterInstall).toContain('model = "gpt-5.3-codex"');

      uninstallCodexHook(tmpHome);
      const afterRemove = fs.readFileSync(cfg, 'utf8');
      expect(afterRemove).not.toContain('codex-notify-relay.mjs');
      expect(afterRemove).toContain('model = "gpt-5.3-codex"');
    } finally {
      fs.rmSync(tmpHome, { recursive: true, force: true });
    }
  });
});

describe('Live CMD / OS AI Process Scanner', () => {
  it('detects Claude, Codex, Hermes, and Gemini CLI processes while ignoring claude-pulse itself', () => {
    expect(
      matchAiProcess({ pid: 101, name: 'node.exe', commandLine: 'node C:\\npm\\@openai\\codex\\bin\\codex.js' })
        ?.provider
    ).toBe('codex');

    expect(
      matchAiProcess({ pid: 102, name: 'python.exe', commandLine: 'python -m hermes_agent --tui' })
        ?.provider
    ).toBe('hermes');

    expect(
      matchAiProcess({ pid: 103, name: 'cmd.exe', commandLine: 'cmd.exe /c claude' })?.provider
    ).toBe('claude');

    expect(
      matchAiProcess({ pid: 104, name: 'node.exe', commandLine: 'node gemini-cli' })?.provider
    ).toBe('gemini');

    // Antigravity desktop binary & agy CLI detection (while ignoring Electron helpers & scratch paths)
    const agyDesktop = matchAiProcess({
      pid: 106,
      name: 'Antigravity.exe',
      commandLine: '"C:\\Program Files\\Antigravity\\Antigravity.exe"',
    });
    expect(agyDesktop?.provider).toBe('gemini');
    expect(agyDesktop?.label).toBe('Antigravity');

    const agyCli = matchAiProcess({
      pid: 107,
      name: 'agy.exe',
      commandLine: 'agy.exe chat "review diff"',
    });
    expect(agyCli?.provider).toBe('gemini');
    expect(agyCli?.label).toBe('Antigravity');

    expect(
      matchAiProcess({
        pid: 108,
        name: 'Antigravity.exe',
        commandLine: '"C:\\Program Files\\Antigravity\\Antigravity.exe" --type=renderer',
      })
    ).toBeNull();

    expect(
      matchAiProcess({
        pid: 109,
        name: 'node.exe',
        commandLine: 'node C:\\Users\\dev\\.gemini\\antigravity\\scratch\\my-app\\index.js',
      })
    ).toBeNull();

    // Desktop AI .exe detection (ChatGPT, Copilot, gh copilot, Cursor, Windsurf, LM Studio)
    expect(
      matchAiProcess({ pid: 110, name: 'ChatGPT.exe', commandLine: '"C:\\Apps\\ChatGPT.exe"' })
        ?.label
    ).toBe('ChatGPT');
    expect(
      matchAiProcess({ pid: 111, name: 'Copilot.exe', commandLine: '"C:\\Apps\\Copilot.exe"' })
        ?.label
    ).toBe('Copilot');
    expect(
      matchAiProcess({ pid: 112, name: 'gh.exe', commandLine: 'gh copilot suggest "find files"' })
        ?.label
    ).toBe('Copilot');
    expect(
      matchAiProcess({ pid: 113, name: 'Cursor.exe', commandLine: '"C:\\Apps\\Cursor.exe"' })
        ?.label
    ).toBe('Cursor');
    expect(
      matchAiProcess({ pid: 114, name: 'Windsurf.exe', commandLine: '"C:\\Apps\\Windsurf.exe"' })
        ?.label
    ).toBe('Windsurf');
    expect(
      matchAiProcess({ pid: 115, name: 'LM Studio.exe', commandLine: '"C:\\Apps\\LM Studio.exe"' })
        ?.label
    ).toBe('LM Studio');
    expect(
      matchAiProcess({
        pid: 116,
        name: 'ChatGPT.exe',
        commandLine: '"C:\\Apps\\ChatGPT.exe" --type=gpu-process',
      })
    ).toBeNull();

    // Even user-registered custom Electron executables must ignore Electron helper processes
    expect(
      matchAiProcess(
        {
          pid: 117,
          name: 'Antigravity.exe',
          commandLine: '"C:\\Apps\\Antigravity.exe" --type=renderer --lang=en',
        },
        [
          {
            id: 'custom-agy',
            label: 'Antigravity',
            executablePath: 'Antigravity.exe',
            provider: 'custom',
            addedAt: 1000,
          },
        ]
      )
    ).toBeNull();

    // Standalone desktop apps collapse to 1 root PID per binary while CLI terminals remain distinct
    const collapsed = collapseStandaloneDesktopProcesses([
      {
        standalone: true,
        proc: {
          pid: 9002,
          name: 'Antigravity.exe',
          provider: 'gemini',
          label: 'Antigravity',
          commandLine: 'Antigravity.exe',
          terminal: 'Antigravity',
          startedAt: 2000,
        },
      },
      {
        standalone: true,
        proc: {
          pid: 9001,
          name: 'Antigravity.exe',
          provider: 'gemini',
          label: 'Antigravity',
          commandLine: 'Antigravity.exe',
          terminal: 'Antigravity',
          startedAt: 1000,
        },
      },
      {
        standalone: true,
        proc: {
          pid: 9051,
          name: 'gemini.exe',
          provider: 'custom',
          label: 'Gemini',
          commandLine: 'gemini.exe',
          terminal: 'Gemini',
          startedAt: 1200,
        },
      },
      {
        standalone: true,
        proc: {
          pid: 9052,
          name: 'node.exe',
          provider: 'custom',
          label: 'Gemini',
          commandLine: 'node gemini',
          terminal: 'Gemini',
          startedAt: 1300,
        },
      },
      {
        standalone: false,
        proc: {
          pid: 9101,
          name: 'claude.exe',
          provider: 'claude',
          label: 'Claude Code',
          commandLine: 'claude',
          terminal: 'cmd',
          startedAt: 1500,
        },
      },
      {
        standalone: false,
        proc: {
          pid: 9102,
          name: 'claude.exe',
          provider: 'claude',
          label: 'Claude Code',
          commandLine: 'claude',
          terminal: 'cmd',
          startedAt: 1600,
        },
      },
    ]);
    expect(collapsed.map((p) => p.pid)).toEqual([9101, 9102, 9001, 9051]);

    // Authoritative deep scan immediately evicts filtered helper PIDs even if OS PID is still alive
    const scanner = new LiveProcessScanner();
    scanner.reconcile(
      [
        { pid: 7001, name: 'Antigravity.exe', provider: 'gemini', label: 'Antigravity', commandLine: 'Antigravity.exe', terminal: 'Antigravity' },
        { pid: 7002, name: 'Antigravity.exe', provider: 'gemini', label: 'Antigravity', commandLine: 'Antigravity.exe', terminal: 'Antigravity' },
      ],
      1000,
      new Set([7001, 7002]),
      false
    );
    expect(scanner.getDetectedProcesses()).toHaveLength(2);
    scanner.reconcile(
      [
        { pid: 7001, name: 'Antigravity.exe', provider: 'gemini', label: 'Antigravity', commandLine: 'Antigravity.exe', terminal: 'Antigravity' },
      ],
      2000,
      new Set([7001, 7002]),
      true
    );
    expect(scanner.getDetectedProcesses().map((p) => p.pid)).toEqual([7001]);

    // Must ignore our own dashboard process!
    expect(
      matchAiProcess({ pid: 105, name: 'node.exe', commandLine: 'node dist/server/claude-pulse/index.js' })
    ).toBeNull();
  });

  it('tracks live CMD processes cleanly without polluting real workflow tool calls', () => {
    const store = new TelemetryStore();
    const scanner = new LiveProcessScanner(store);

    const first = scanner.reconcile(
      [
        { pid: 5001, name: 'codex.exe', provider: 'codex', label: 'OpenAI Codex', commandLine: 'codex' },
        { pid: 5002, name: 'hermes.exe', provider: 'hermes', label: 'Hermes Agent', commandLine: 'hermes' },
      ],
      1000
    );
    expect(first).toHaveLength(2);
    expect(store.getSessions()).toHaveLength(0); // Never injects fake Bash sessions!

    // Codex closes in CMD -> removed cleanly from active detected processes
    const second = scanner.reconcile(
      [{ pid: 5002, name: 'hermes.exe', provider: 'hermes', label: 'Hermes Agent', commandLine: 'hermes' }],
      5000
    );
    expect(second).toHaveLength(1);
    expect(second[0].provider).toBe('hermes');
  });

  it('deduplicates messageId usage and tracks exact latest-turn contextTokens (not cumulative cache sum)', () => {
    const store = new TelemetryStore();
    store.ingest({
      sessionId: 'ctx-1',
      eventName: 'Notification',
      messageId: 'msg_1',
      model: 'claude-sonnet-4-6',
      tokens: { input: 100, output: 200, cacheRead: 50_000, cacheWrite: 1_000 },
      timestamp: 1000,
    });
    // Duplicate streaming row with same messageId must NOT double-count tokens!
    store.ingest({
      sessionId: 'ctx-1',
      eventName: 'Notification',
      messageId: 'msg_1',
      model: 'claude-sonnet-4-6',
      tokens: { input: 100, output: 200, cacheRead: 50_000, cacheWrite: 1_000 },
      timestamp: 1050,
    });
    // Second turn: context grew to 62,200 tokens (NOT 51,100 + 62,200 = 113,300!)
    store.ingest({
      sessionId: 'ctx-1',
      eventName: 'Stop',
      messageId: 'msg_2',
      model: 'claude-sonnet-4-6',
      tokens: { input: 200, output: 300, cacheRead: 62_000, cacheWrite: 0 },
      timestamp: 2000,
    });

    const sess = store.getSession('ctx-1')!;
    const metrics = computeSessionMetrics(sess);
    expect(sess.status).toBe('completed');
    expect(metrics.totalOutputTokens).toBe(500); // 200 + 300 (deduped!)
    expect(metrics.contextTokens).toBe(62_200); // Exact latest turn context, NOT 113k!
  });

  it('parses exact Claude Code statusLine 5h/7d rate_limits, context_window, and total_cost_usd', () => {
    const parsed = parseClaudeStatusLinePayload({
      session_id: 's-live',
      model: { id: 'claude-opus-5-6', display_name: 'Opus 5.6' },
      cost: { total_cost_usd: 0.4335 },
      context_window: {
        context_window_size: 1000000,
        used_percentage: 31,
        current_usage: { input_tokens: 2, cache_creation_input_tokens: 2116, cache_read_input_tokens: 59994 },
      },
      rate_limits: {
        five_hour: { used_percentage: 23, resets_at: 1796948400 },
        seven_day: { used_percentage: 9, resets_at: 1797505200 },
      },
    });

    expect(parsed).not.toBeNull();
    expect(parsed!.fiveHourPct).toBe(23);
    expect(parsed!.sevenDayPct).toBe(9);
    expect(parsed!.contextUsedPct).toBe(31);
    expect(parsed!.contextWindowSize).toBe(1000000);
    expect(parsed!.contextUsedTokens).toBe(62112);
    expect(parsed!.sessionCostUsd).toBe(0.4335);
  });
});

describe('setAgentTask (store)', () => {
  it('sets task text and completion flag on an existing agent', () => {
    const store = new TelemetryStore();
    store.ingest({
      sessionId: 'sess-task',
      eventName: 'SessionStart',
      projectName: 'demo-repo',
      timestamp: 1000,
    });
    store.ingest({
      sessionId: 'sess-task',
      eventName: 'SubagentStart',
      agentId: 'sess-task:agent-1',
      agentName: 'Explorer',
      agentType: 'Explore',
      timestamp: 1200,
    });

    const ok = store.setAgentTask('sess-task', 'sess-task:agent-1', 'kod incelemesi yap', true);
    expect(ok).toBe(true);

    const agent = store.getSession('sess-task')!.agents['sess-task:agent-1'];
    expect(agent.task).toBe('kod incelemesi yap');
    expect(agent.taskCompleted).toBe(true);
  });

  it('clears task when task is null and completed is false', () => {
    const store = new TelemetryStore();
    store.ingest({
      sessionId: 'sess-task-2',
      eventName: 'SessionStart',
      projectName: 'demo-repo',
      timestamp: 1000,
    });

    const ok = store.setAgentTask('sess-task-2', 'sess-task-2:main', null, false);
    expect(ok).toBe(true);

    const agent = store.getSession('sess-task-2')!.agents['sess-task-2:main'];
    expect(agent.task).toBeNull();
    expect(agent.taskCompleted).toBe(false);
  });

  it('returns false for unknown session or agent', () => {
    const store = new TelemetryStore();
    expect(store.setAgentTask('nope', 'agent-1', 'x', true)).toBe(false);

    store.ingest({
      sessionId: 'sess-task-3',
      eventName: 'SessionStart',
      projectName: 'demo-repo',
      timestamp: 1000,
    });
    expect(store.setAgentTask('sess-task-3', 'no-agent', 'x', true)).toBe(false);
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
