import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AgentProvider, IncomingTelemetryEvent } from '../shared/types.js';
import type { TelemetryStore } from './store.js';

interface FileCursor {
  offset: number;
  remainder: string;
}

export function getClaudeProjectsDir(homeDir = os.homedir()): string {
  return path.join(homeDir, '.claude', 'projects');
}

export function getCodexSessionsDir(homeDir = os.homedir()): string {
  return path.join(homeDir, '.codex', 'sessions');
}

export function getHermesSessionsDir(homeDir = os.homedir()): string {
  const candidates = [
    path.join(homeDir, '.hermes', 'sessions'),
    path.join(homeDir, 'AppData', 'Local', 'hermes', 'hermes-agent', '.hermes', 'sessions'),
    path.join(homeDir, 'AppData', 'Local', 'hermes', '.hermes', 'sessions'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return candidates[0];
}

export function discoverTranscriptFiles(
  baseDir = getClaudeProjectsDir(),
  limit = 25,
  extensions: string[] = ['.jsonl']
): string[] {
  if (!fs.existsSync(baseDir)) return [];

  const results: Array<{ filePath: string; mtimeMs: number }> = [];

  const walk = (dir: string, depth: number) => {
    if (depth > 4) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        // Skip internal memory/observer helper folders (e.g. claude-mem-observer-sessions)
        if (/claude-mem-observer|observer-sessions/i.test(entry.name)) continue;
        walk(fullPath, depth + 1);
      } else if (entry.isFile() && extensions.some((ext) => entry.name.endsWith(ext))) {
        try {
          const stat = fs.statSync(fullPath);
          results.push({ filePath: fullPath, mtimeMs: stat.mtimeMs });
        } catch {
          // ignore unreadable files
        }
      }
    }
  };

  walk(baseDir, 0);
  results.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return results.slice(0, limit).map((r) => r.filePath);
}

export function parseTranscriptLine(
  line: string,
  fallbackSessionId: string,
  fallbackProject: string
): IncomingTelemetryEvent[] {
  const trimmed = line.trim();
  if (!trimmed) return [];

  let record: Record<string, unknown>;
  try {
    record = JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    return [];
  }

  const events: IncomingTelemetryEvent[] = [];
  const sessionId =
    typeof record.sessionId === 'string'
      ? record.sessionId
      : typeof record.session_id === 'string'
        ? record.session_id
        : fallbackSessionId;

  const cwd = typeof record.cwd === 'string' ? record.cwd : undefined;
  const projectName = cwd ? path.basename(cwd) : fallbackProject;
  const timestamp =
    typeof record.timestamp === 'string'
      ? Date.parse(record.timestamp) || Date.now()
      : typeof record.timestamp === 'number'
        ? record.timestamp
        : Date.now();

  const isSidechain = Boolean(record.isSidechain);
  const agentId =
    isSidechain && typeof record.agentId === 'string'
      ? `${sessionId}:${record.agentId}`
      : isSidechain && typeof record.parentUuid === 'string'
        ? `${sessionId}:sub-${record.parentUuid.slice(0, 6)}`
        : undefined;

  const message = record.message as Record<string, unknown> | undefined;
  const messageId = typeof message?.id === 'string' ? message.id : undefined;
  const stopReason = typeof message?.stop_reason === 'string' ? message.stop_reason : undefined;
  const role =
    (typeof record.type === 'string' ? record.type : undefined) ??
    (typeof message?.role === 'string' ? message.role : undefined);

  // Handle Claude turn-end system markers so live status flips cleanly from running -> completed!
  if (
    record.type === 'system' &&
    (record.subtype === 'turn_duration' || record.subtype === 'stop_hook_summary')
  ) {
    events.push({
      sessionId,
      timestamp,
      eventName: 'Stop',
      source: 'transcript',
      provider: 'claude',
      cwd,
      projectName,
      agentId,
      durationMs: typeof record.durationMs === 'number' ? record.durationMs : undefined,
    });
    return events;
  }

  const model = typeof message?.model === 'string' ? message.model : undefined;
  const usage = message?.usage as Record<string, number> | undefined;
  const tokens = usage
    ? {
        input: usage.input_tokens ?? 0,
        output: usage.output_tokens ?? 0,
        cacheRead: usage.cache_read_input_tokens ?? 0,
        cacheWrite: usage.cache_creation_input_tokens ?? 0,
      }
    : undefined;
  const contextTokens = tokens
    ? tokens.input + tokens.cacheRead + tokens.cacheWrite
    : undefined;

  const content = message?.content;

  if (role === 'user') {
    if (typeof content === 'string' && content.trim()) {
      events.push({
        sessionId,
        timestamp,
        eventName: 'UserPromptSubmit',
        source: 'transcript',
        provider: 'claude',
        cwd,
        projectName,
        agentId,
        prompt: content.slice(0, 1200),
      });
    } else if (Array.isArray(content)) {
      for (const block of content) {
        if (!block || typeof block !== 'object') continue;
        const b = block as Record<string, unknown>;
        if (b.type === 'tool_result') {
          const isErr = Boolean(b.is_error);
          const outText =
            typeof b.content === 'string'
              ? b.content
              : Array.isArray(b.content)
                ? b.content
                    .map((c) =>
                      typeof c === 'object' && c && 'text' in c ? String((c as { text: unknown }).text) : ''
                    )
                    .join('\n')
                : JSON.stringify(b.content ?? '');
          events.push({
            sessionId,
            timestamp,
            eventName: isErr ? 'PostToolUseFailure' : 'PostToolUse',
            source: 'transcript',
            provider: 'claude',
            cwd,
            projectName,
            agentId,
            toolUseId: typeof b.tool_use_id === 'string' ? b.tool_use_id : undefined,
            toolOutput: outText.slice(0, 4000),
            error: isErr ? outText.slice(0, 500) : undefined,
          });
        } else if (b.type === 'text' && typeof b.text === 'string' && b.text.trim()) {
          events.push({
            sessionId,
            timestamp,
            eventName: 'UserPromptSubmit',
            source: 'transcript',
            provider: 'claude',
            cwd,
            projectName,
            agentId,
            prompt: b.text.slice(0, 1200),
          });
        }
      }
    }
  }

  if (role === 'assistant' && Array.isArray(content)) {
    let attachedTokens = false;
    for (const block of content) {
      if (!block || typeof block !== 'object') continue;
      const b = block as Record<string, unknown>;
      if (b.type === 'tool_use') {
        const toolName = typeof b.name === 'string' ? b.name : 'Tool';
        const input = (b.input as Record<string, unknown> | undefined) ?? {};
        const toolUseId = typeof b.id === 'string' ? b.id : undefined;

        if (toolName === 'Task' || toolName === 'Agent') {
          const subId = `${sessionId}:sub-${(toolUseId ?? String(timestamp)).slice(-8)}`;
          events.push({
            sessionId,
            timestamp,
            eventName: 'SubagentStart',
            source: 'transcript',
            provider: 'claude',
            cwd,
            projectName,
            agentId: subId,
            parentAgentId: agentId ?? `${sessionId}:main`,
            agentType: typeof input.subagent_type === 'string' ? input.subagent_type : 'subagent',
            agentName:
              typeof input.description === 'string'
                ? input.description.slice(0, 40)
                : typeof input.subagent_type === 'string'
                  ? input.subagent_type
                  : 'Subagent',
            prompt: typeof input.prompt === 'string' ? input.prompt.slice(0, 800) : undefined,
            model,
            tokens: !attachedTokens ? tokens : undefined,
          });
          attachedTokens = true;
        }

        events.push({
          sessionId,
          timestamp,
          eventName: 'PreToolUse',
          source: 'transcript',
          provider: 'claude',
          cwd,
          projectName,
          agentId,
          toolUseId,
          toolName,
          toolInput: input,
          model,
          messageId,
          contextTokens,
          tokens: !attachedTokens ? tokens : undefined,
        });
        attachedTokens = true;
      } else if (b.type === 'text' && typeof b.text === 'string' && b.text.trim()) {
        events.push({
          sessionId,
          timestamp,
          eventName: stopReason === 'end_turn' ? 'Stop' : 'Notification',
          source: 'transcript',
          provider: 'claude',
          cwd,
          projectName,
          agentId,
          message: b.text.slice(0, 800),
          model,
          messageId,
          contextTokens,
          tokens: !attachedTokens ? tokens : undefined,
        });
        attachedTokens = true;
      }
    }
    if (stopReason === 'end_turn' && !events.some((e) => e.eventName === 'Stop')) {
      events.push({
        sessionId,
        timestamp,
        eventName: 'Stop',
        source: 'transcript',
        provider: 'claude',
        cwd,
        projectName,
        agentId,
        model,
        messageId,
        contextTokens,
        tokens: !attachedTokens ? tokens : undefined,
      });
    }
  }

  return events;
}

/**
 * Parses OpenAI Codex CLI local rollout JSONL lines (~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl)
 */
export function parseCodexLine(
  line: string,
  fallbackSessionId: string
): IncomingTelemetryEvent[] {
  const trimmed = line.trim();
  if (!trimmed) return [];

  let record: Record<string, unknown>;
  try {
    record = JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    return [];
  }

  const events: IncomingTelemetryEvent[] = [];
  const timestamp =
    typeof record.timestamp === 'string'
      ? Date.parse(record.timestamp) || Date.now()
      : typeof record.timestamp === 'number'
        ? record.timestamp
        : Date.now();

  const sessionId = `codex-${fallbackSessionId}`;
  const type = typeof record.type === 'string' ? record.type : '';
  const payload = (record.payload as Record<string, unknown> | undefined) ?? record;

  if (type === 'session_meta') {
    const cwd = typeof payload.cwd === 'string' ? payload.cwd : undefined;
    events.push({
      sessionId,
      timestamp,
      eventName: 'SessionStart',
      source: 'transcript',
      provider: 'codex',
      cwd,
      projectName: cwd ? path.basename(cwd) : 'codex-project',
      model: typeof payload.model === 'string' ? payload.model : 'codex',
    });
    return events;
  }

  if (type === 'response_item') {
    const itemType = typeof payload.type === 'string' ? payload.type : '';
    if (itemType === 'function_call' || itemType === 'custom_tool_call') {
      const toolName = typeof payload.name === 'string' ? payload.name : 'CodexTool';
      const callId = typeof payload.call_id === 'string' ? payload.call_id : undefined;
      let parsedArgs: Record<string, unknown> | string | undefined;
      if (typeof payload.arguments === 'string') {
        try {
          parsedArgs = JSON.parse(payload.arguments) as Record<string, unknown>;
        } catch {
          parsedArgs = payload.arguments;
        }
      } else if (typeof payload.input === 'string') {
        parsedArgs = payload.input;
      }
      events.push({
        sessionId,
        timestamp,
        eventName: 'PreToolUse',
        source: 'transcript',
        provider: 'codex',
        toolUseId: callId,
        toolName,
        toolInput: parsedArgs,
      });
    } else if (itemType === 'function_call_output' || itemType === 'custom_tool_call_output') {
      const callId = typeof payload.call_id === 'string' ? payload.call_id : undefined;
      const out = typeof payload.output === 'string' ? payload.output : JSON.stringify(payload.output ?? '');
      const failed = /exit code [1-9]|error:/i.test(out);
      events.push({
        sessionId,
        timestamp,
        eventName: failed ? 'PostToolUseFailure' : 'PostToolUse',
        source: 'transcript',
        provider: 'codex',
        toolUseId: callId,
        toolOutput: out.slice(0, 4000),
        error: failed ? out.slice(0, 400) : undefined,
      });
    } else if (itemType === 'message' && payload.role === 'user') {
      const content = Array.isArray(payload.content) ? payload.content : [];
      const text = content
        .map((c) => (typeof c === 'object' && c && 'text' in c ? String((c as { text: unknown }).text) : ''))
        .join('\n')
        .trim();
      if (text) {
        events.push({
          sessionId,
          timestamp,
          eventName: 'UserPromptSubmit',
          source: 'transcript',
          provider: 'codex',
          prompt: text.slice(0, 1200),
        });
      }
    }
  } else if (type === 'event_msg') {
    const msgType = typeof payload.type === 'string' ? payload.type : '';
    if (msgType === 'user_message' && typeof payload.message === 'string') {
      events.push({
        sessionId,
        timestamp,
        eventName: 'UserPromptSubmit',
        source: 'transcript',
        provider: 'codex',
        prompt: payload.message.slice(0, 1200),
      });
    } else if (msgType === 'agent_message' && typeof payload.message === 'string') {
      events.push({
        sessionId,
        timestamp,
        eventName: 'Notification',
        source: 'transcript',
        provider: 'codex',
        message: payload.message.slice(0, 800),
      });
    } else if (msgType === 'token_count') {
      const info = payload.info as Record<string, unknown> | undefined;
      const last = info?.last_token_usage as Record<string, number> | undefined;
      if (last) {
        events.push({
          sessionId,
          timestamp,
          eventName: 'Notification',
          source: 'transcript',
          provider: 'codex',
          tokens: {
            input: last.input_tokens ?? 0,
            output: last.output_tokens ?? 0,
            cacheRead: last.cached_input_tokens ?? 0,
          },
        });
      }
    }
  }

  return events;
}

/**
 * Parses Nous Research Hermes Agent local session JSONL/JSON records (~/.hermes/sessions/)
 */
export function parseHermesLine(
  line: string,
  fallbackSessionId: string
): IncomingTelemetryEvent[] {
  const trimmed = line.trim();
  if (!trimmed) return [];

  let record: Record<string, unknown>;
  try {
    record = JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    return [];
  }

  const events: IncomingTelemetryEvent[] = [];
  const sessionId = `hermes-${typeof record.session_id === 'string' ? record.session_id : fallbackSessionId}`;
  const timestamp =
    typeof record.timestamp === 'string'
      ? Date.parse(record.timestamp) || Date.now()
      : typeof record.timestamp === 'number'
        ? record.timestamp
        : Date.now();
  const model = typeof record.model === 'string' ? record.model : undefined;
  const usage = record.usage as Record<string, number> | undefined;
  const tokens = usage
    ? {
        input: usage.prompt_tokens ?? usage.input_tokens ?? 0,
        output: usage.completion_tokens ?? usage.output_tokens ?? 0,
      }
    : undefined;

  // Support both single-message JSONL lines and full session JSON objects with `messages: [...]`
  const messages = Array.isArray(record.messages)
    ? (record.messages as Array<Record<string, unknown>>)
    : [record];

  for (const msg of messages) {
    const role = typeof msg.role === 'string' ? msg.role : '';
    if (role === 'user' && typeof msg.content === 'string' && msg.content.trim()) {
      events.push({
        sessionId,
        timestamp,
        eventName: 'UserPromptSubmit',
        source: 'transcript',
        provider: 'hermes',
        projectName: 'hermes-agent',
        prompt: msg.content.slice(0, 1200),
      });
    } else if (role === 'assistant') {
      const toolCalls = Array.isArray(msg.tool_calls)
        ? (msg.tool_calls as Array<Record<string, unknown>>)
        : [];
      for (const tc of toolCalls) {
        const fn = (tc.function as Record<string, unknown> | undefined) ?? tc;
        const toolName = typeof fn.name === 'string' ? fn.name : 'HermesTool';
        const tcId = typeof tc.id === 'string' ? tc.id : undefined;
        let parsedArgs: Record<string, unknown> | string | undefined;
        if (typeof fn.arguments === 'string') {
          try {
            parsedArgs = JSON.parse(fn.arguments) as Record<string, unknown>;
          } catch {
            parsedArgs = fn.arguments;
          }
        } else if (fn.arguments && typeof fn.arguments === 'object') {
          parsedArgs = fn.arguments as Record<string, unknown>;
        }

        if (/delegate|subagent|spawn/i.test(toolName)) {
          events.push({
            sessionId,
            timestamp,
            eventName: 'SubagentStart',
            source: 'transcript',
            provider: 'hermes',
            agentId: `${sessionId}:sub-${(tcId ?? String(timestamp)).slice(-8)}`,
            agentName: `Hermes ${toolName}`,
            agentType: 'hermes-subagent',
            model,
          });
        }

        events.push({
          sessionId,
          timestamp,
          eventName: 'PreToolUse',
          source: 'transcript',
          provider: 'hermes',
          projectName: 'hermes-agent',
          toolUseId: tcId,
          toolName,
          toolInput: parsedArgs,
          model,
          tokens,
        });
      }
      if (typeof msg.content === 'string' && msg.content.trim()) {
        events.push({
          sessionId,
          timestamp,
          eventName: 'Notification',
          source: 'transcript',
          provider: 'hermes',
          projectName: 'hermes-agent',
          message: msg.content.slice(0, 800),
          model,
          tokens: toolCalls.length === 0 ? tokens : undefined,
        });
      }
    } else if (role === 'tool') {
      const out = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content ?? '');
      events.push({
        sessionId,
        timestamp,
        eventName: 'PostToolUse',
        source: 'transcript',
        provider: 'hermes',
        projectName: 'hermes-agent',
        toolUseId: typeof msg.tool_call_id === 'string' ? msg.tool_call_id : undefined,
        toolName: typeof msg.name === 'string' ? msg.name : undefined,
        toolOutput: out.slice(0, 4000),
      });
    }
  }

  return events;
}

export class TranscriptWatcher {
  private cursors = new Map<string, FileCursor>();
  private interval: NodeJS.Timeout | null = null;

  constructor(
    private store: TelemetryStore,
    private homeDir = os.homedir()
  ) {}

  private getTargets(): Array<{ provider: AgentProvider; dir: string; exts: string[] }> {
    const hermesDirs = Array.from(
      new Set([
        path.join(this.homeDir, '.hermes', 'sessions'),
        path.join(this.homeDir, 'AppData', 'Local', 'hermes', 'hermes-agent', '.hermes', 'sessions'),
        path.join(this.homeDir, 'AppData', 'Local', 'hermes', '.hermes', 'sessions'),
      ])
    );
    return [
      { provider: 'claude', dir: getClaudeProjectsDir(this.homeDir), exts: ['.jsonl'] },
      { provider: 'codex', dir: getCodexSessionsDir(this.homeDir), exts: ['.jsonl'] },
      ...hermesDirs.map((dir) => ({
        provider: 'hermes' as AgentProvider,
        dir,
        exts: ['.jsonl', '.json'],
      })),
    ];
  }

  importRecent(limitPerProvider = 4): {
    filesImported: number;
    eventsImported: number;
    byProvider: Record<string, number>;
  } {
    let filesImported = 0;
    let eventsImported = 0;
    const byProvider: Record<string, number> = { claude: 0, codex: 0, hermes: 0 };

    for (const target of this.getTargets()) {
      const files = discoverTranscriptFiles(target.dir, limitPerProvider, target.exts);
      for (const filePath of files) {
        const count = this.readIncremental(filePath, target.provider, true);
        filesImported += 1;
        eventsImported += count;
        byProvider[target.provider] = (byProvider[target.provider] ?? 0) + count;
      }
    }

    return { filesImported, eventsImported, byProvider };
  }

  startPolling(intervalMs = 2500): void {
    if (this.interval) return;
    const recentThresholdMs = 15 * 60 * 1000; // Auto-load sessions modified in last 15 minutes
    const now = Date.now();

    for (const target of this.getTargets()) {
      const existing = discoverTranscriptFiles(target.dir, 15, target.exts);
      for (const filePath of existing) {
        try {
          const stat = fs.statSync(filePath);
          if (now - stat.mtimeMs <= recentThresholdMs) {
            // Active session already running before dashboard started: load it immediately!
            this.readIncremental(filePath, target.provider, true);
          } else {
            this.cursors.set(filePath, { offset: stat.size, remainder: '' });
          }
        } catch {
          // ignore
        }
      }
    }

    this.interval = setInterval(() => {
      for (const target of this.getTargets()) {
        const files = discoverTranscriptFiles(target.dir, 10, target.exts);
        for (const filePath of files) {
          this.readIncremental(filePath, target.provider, false);
        }
      }
    }, intervalMs);
  }

  stop(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  private readIncremental(filePath: string, provider: AgentProvider, fromStart: boolean): number {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(filePath);
    } catch {
      return 0;
    }

    // Handle single-document .json files (e.g. Hermes session_*.json)
    if (filePath.endsWith('.json')) {
      const cursor = this.cursors.get(filePath);
      if (!fromStart && cursor && cursor.offset >= stat.size) return 0;
      try {
        const content = fs.readFileSync(filePath, 'utf8');
        this.cursors.set(filePath, { offset: stat.size, remainder: '' });
        const fallbackId = path.basename(filePath, '.json');
        const parsed = parseHermesLine(content, fallbackId);
        for (const ev of parsed) this.store.ingest(ev);
        return parsed.length;
      } catch {
        return 0;
      }
    }

    const cursor = this.cursors.get(filePath) ?? { offset: 0, remainder: '' };
    const startOffset = fromStart ? 0 : cursor.offset;
    if (stat.size <= startOffset) {
      this.cursors.set(filePath, { offset: stat.size, remainder: cursor.remainder });
      return 0;
    }

    const bytesToRead = Math.min(stat.size - startOffset, 2 * 1024 * 1024);
    const buffer = Buffer.alloc(bytesToRead);
    let fd: number | undefined;
    try {
      fd = fs.openSync(filePath, 'r');
      fs.readSync(fd, buffer, 0, bytesToRead, startOffset);
    } catch {
      return 0;
    } finally {
      if (fd !== undefined) fs.closeSync(fd);
    }

    const chunk = cursor.remainder + buffer.toString('utf8');
    const lines = chunk.split(/\r?\n/);
    const remainder = lines.pop() ?? '';
    this.cursors.set(filePath, { offset: startOffset + bytesToRead, remainder });

    const fallbackSessionId = path.basename(filePath, '.jsonl');
    const fallbackProject = path.basename(path.dirname(filePath));

    let count = 0;
    for (const line of lines) {
      const parsed =
        provider === 'codex'
          ? parseCodexLine(line, fallbackSessionId)
          : provider === 'hermes'
            ? parseHermesLine(line, fallbackSessionId)
            : parseTranscriptLine(line, fallbackSessionId, fallbackProject);
      for (const ev of parsed) {
        this.store.ingest(ev);
        count++;
      }
    }
    return count;
  }
}
