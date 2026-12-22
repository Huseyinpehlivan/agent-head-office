import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IncomingTelemetryEvent } from '../shared/types.js';
import type { TelemetryStore } from './store.js';

interface FileCursor {
  offset: number;
  remainder: string;
}

export function getClaudeProjectsDir(): string {
  return path.join(os.homedir(), '.claude', 'projects');
}

export function discoverTranscriptFiles(baseDir = getClaudeProjectsDir(), limit = 25): string[] {
  if (!fs.existsSync(baseDir)) return [];

  const results: Array<{ filePath: string; mtimeMs: number }> = [];

  const walk = (dir: string, depth: number) => {
    if (depth > 3) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, depth + 1);
      } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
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
  const role =
    (typeof record.type === 'string' ? record.type : undefined) ??
    (typeof message?.role === 'string' ? message.role : undefined);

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

  const content = message?.content;

  if (role === 'user') {
    if (typeof content === 'string' && content.trim()) {
      events.push({
        sessionId,
        timestamp,
        eventName: 'UserPromptSubmit',
        source: 'transcript',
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
                    .map((c) => (typeof c === 'object' && c && 'text' in c ? String((c as { text: unknown }).text) : ''))
                    .join('\n')
                : JSON.stringify(b.content ?? '');
          events.push({
            sessionId,
            timestamp,
            eventName: isErr ? 'PostToolUseFailure' : 'PostToolUse',
            source: 'transcript',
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

        // Detect subagent spawning via Task / Agent tool
        if (toolName === 'Task' || toolName === 'Agent') {
          const subId = `${sessionId}:sub-${(toolUseId ?? String(timestamp)).slice(-8)}`;
          events.push({
            sessionId,
            timestamp,
            eventName: 'SubagentStart',
            source: 'transcript',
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
          cwd,
          projectName,
          agentId,
          toolUseId,
          toolName,
          toolInput: input,
          model,
          tokens: !attachedTokens ? tokens : undefined,
        });
        attachedTokens = true;
      } else if (b.type === 'text' && typeof b.text === 'string' && b.text.trim()) {
        events.push({
          sessionId,
          timestamp,
          eventName: 'Notification',
          source: 'transcript',
          cwd,
          projectName,
          agentId,
          message: b.text.slice(0, 800),
          model,
          tokens: !attachedTokens ? tokens : undefined,
        });
        attachedTokens = true;
      }
    }
  }

  return events;
}

export class TranscriptWatcher {
  private cursors = new Map<string, FileCursor>();
  private interval: NodeJS.Timeout | null = null;

  constructor(
    private store: TelemetryStore,
    private baseDir = getClaudeProjectsDir()
  ) {}

  importRecent(limit = 5): { filesImported: number; eventsImported: number } {
    const files = discoverTranscriptFiles(this.baseDir, limit);
    let eventsImported = 0;
    for (const filePath of files) {
      eventsImported += this.readIncremental(filePath, true);
    }
    return { filesImported: files.length, eventsImported };
  }

  startPolling(intervalMs = 2500): void {
    if (this.interval) return;
    // Initialize cursors to end-of-file for existing transcripts so we only stream new live writes
    const existing = discoverTranscriptFiles(this.baseDir, 20);
    for (const filePath of existing) {
      try {
        const stat = fs.statSync(filePath);
        this.cursors.set(filePath, { offset: stat.size, remainder: '' });
      } catch {
        // ignore
      }
    }

    this.interval = setInterval(() => {
      const files = discoverTranscriptFiles(this.baseDir, 15);
      for (const filePath of files) {
        this.readIncremental(filePath, false);
      }
    }, intervalMs);
  }

  stop(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  private readIncremental(filePath: string, fromStart: boolean): number {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(filePath);
    } catch {
      return 0;
    }

    const cursor = this.cursors.get(filePath) ?? {
      offset: fromStart ? 0 : 0,
      remainder: '',
    };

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
      const parsed = parseTranscriptLine(line, fallbackSessionId, fallbackProject);
      for (const ev of parsed) {
        this.store.ingest(ev);
        count++;
      }
    }
    return count;
  }
}
