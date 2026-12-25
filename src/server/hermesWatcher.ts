import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TelemetryStore } from './store.js';

interface HermesSessionRow {
  id: string;
  title?: string | null;
  display_name?: string | null;
  model?: string | null;
  model_config?: string | null;
  parent_session_id?: string | null;
  started_at?: number | string | null;
  ended_at?: number | string | null;
  last_activity_at?: number | string | null;
  cwd?: string | null;
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_tokens?: number | null;
  cache_write_tokens?: number | null;
  estimated_cost_usd?: number | null;
  actual_cost_usd?: number | null;
  pinned?: number | null;
  hidden?: number | null;
  archived?: number | null;
}

interface HermesMessageRow {
  id: number;
  session_id: string;
  role: string;
  content?: string | null;
  tool_call_id?: string | null;
  tool_calls?: string | null;
  tool_name?: string | null;
  timestamp?: number | string | null;
  finish_reason?: string | null;
}

function toMs(val: number | string | null | undefined): number {
  if (typeof val === 'number') {
    // Hermes stores unix timestamps in seconds (e.g. 1766474876.12) or ms
    return val < 1e12 ? Math.round(val * 1000) : Math.round(val);
  }
  if (typeof val === 'string' && val.trim()) {
    const num = Number(val);
    if (!Number.isNaN(num)) return num < 1e12 ? Math.round(num * 1000) : Math.round(num);
    const parsed = Date.parse(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return Date.now();
}

export function findHermesStateDb(homeDir = os.homedir()): string | null {
  const candidates = [
    path.join(homeDir, 'AppData', 'Local', 'hermes', 'state.db'),
    path.join(homeDir, '.hermes', 'state.db'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function extractContextTokensFromConfig(modelConfig: string | null | undefined): number {
  if (!modelConfig) return 0;
  try {
    const parsed = JSON.parse(modelConfig) as {
      _usage_anchor?: { prompt_tokens?: number };
    };
    return parsed?._usage_anchor?.prompt_tokens ?? 0;
  } catch {
    return 0;
  }
}

/**
 * Reads live Hermes Agent sessions, tool calls, subagents, exact context tokens,
 * and costs directly from Hermes's SQLite database (`state.db`) using Node's built-in `node:sqlite`.
 */
export class HermesSqliteWatcher {
  private lastMessageId = new Map<string, number>();
  private lastSessionSig = new Map<string, string>();
  private interval: NodeJS.Timeout | null = null;
  private sqliteModule: { DatabaseSync: new (path: string, opts?: { readOnly?: boolean }) => any } | null =
    null;
  private initAttempted = false;

  constructor(
    private store: TelemetryStore,
    private homeDir = os.homedir()
  ) {}

  start(intervalMs = 3000): void {
    if (this.interval) return;
    void this.pollNow();
    this.interval = setInterval(() => {
      void this.pollNow();
    }, intervalMs);
  }

  stop(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  private async loadSqlite(): Promise<boolean> {
    if (this.sqliteModule) return true;
    if (this.initAttempted) return false;
    this.initAttempted = true;
    try {
      const mod = await import('node:sqlite');
      if (mod && typeof mod.DatabaseSync === 'function') {
        this.sqliteModule = mod as unknown as {
          DatabaseSync: new (path: string, opts?: { readOnly?: boolean }) => any;
        };
        return true;
      }
    } catch {
      // Node < 22.5 without built-in sqlite — skip cleanly
    }
    return false;
  }

  async pollNow(): Promise<number> {
    const dbPath = findHermesStateDb(this.homeDir);
    if (!dbPath) return 0;
    if (!(await this.loadSqlite()) || !this.sqliteModule) return 0;

    let db: any = null;
    try {
      db = new this.sqliteModule.DatabaseSync(dbPath, { readOnly: true });

      const sessions = db
        .prepare(
          `SELECT id, title, display_name, model, model_config, parent_session_id,
                  started_at, ended_at, last_activity_at, cwd,
                  input_tokens, output_tokens, cache_read_tokens, cache_write_tokens,
                  estimated_cost_usd, actual_cost_usd
           FROM sessions
           WHERE COALESCE(hidden, 0) = 0 AND COALESCE(archived, 0) = 0
           ORDER BY COALESCE(last_activity_at, started_at) DESC
           LIMIT 50`
        )
        .all() as HermesSessionRow[];

      const now = Date.now();
      let eventsIngested = 0;

      for (const s of sessions) {
        const lastActMs = toMs(s.last_activity_at ?? s.started_at);
        // Son 48 saate etkin olan oturumları ofiste tut, pinned olanları hiç silme
        if (!s.pinned && now - lastActMs > 48 * 60 * 60 * 1000) continue;

        const sessionId = `hermes-${s.id.slice(-14)}`;
        const projectName =
          (s.title && s.title.trim().slice(0, 32)) ||
          (s.cwd ? path.basename(s.cwd) : 'Hermes Agent');
        const contextTokens = extractContextTokensFromConfig(s.model_config);
        const reportedCostUsd =
          (typeof s.actual_cost_usd === 'number' && s.actual_cost_usd > 0
            ? s.actual_cost_usd
            : typeof s.estimated_cost_usd === 'number' && s.estimated_cost_usd > 0
              ? s.estimated_cost_usd
              : undefined);

        const sig = `${lastActMs}:${s.ended_at ?? ''}:${s.input_tokens ?? 0}:${s.output_tokens ?? 0}:${contextTokens}`;
        const prevSig = this.lastSessionSig.get(s.id);
        const lastMsgId = this.lastMessageId.get(s.id) ?? 0;

        const isActive = !s.ended_at && now - lastActMs <= 90_000;

        if (prevSig !== sig) {
          this.lastSessionSig.set(s.id, sig);
          this.store.ingest({
            sessionId,
            eventName: isActive ? 'SessionStart' : 'Notification',
            source: 'transcript',
            provider: 'hermes',
            cwd: s.cwd ?? undefined,
            projectName,
            model: s.model ?? 'hermes',
            contextTokens: contextTokens || undefined,
            reportedCostUsd,
            messageId: `hermes-meta-${s.id}-${s.input_tokens ?? 0}-${s.output_tokens ?? 0}`,
            tokens:
              prevSig === undefined
                ? {
                    input: s.input_tokens ?? 0,
                    output: s.output_tokens ?? 0,
                    cacheRead: s.cache_read_tokens ?? 0,
                    cacheWrite: s.cache_write_tokens ?? 0,
                  }
                : undefined,
            timestamp: toMs(s.started_at),
          });
          eventsIngested++;
        }

        // Fetch new messages incrementally
        const messages = db
          .prepare(
            `SELECT id, session_id, role, content, tool_call_id, tool_calls, tool_name, timestamp, finish_reason
             FROM messages
             WHERE session_id = ? AND id > ?
             ORDER BY id ASC
             LIMIT 120`
          )
          .all(s.id, lastMsgId) as HermesMessageRow[];

        for (const msg of messages) {
          this.lastMessageId.set(s.id, Math.max(this.lastMessageId.get(s.id) ?? 0, msg.id));
          const ts = toMs(msg.timestamp);

          if (msg.role === 'user' && msg.content?.trim()) {
            this.store.ingest({
              sessionId,
              eventName: 'UserPromptSubmit',
              source: 'transcript',
              provider: 'hermes',
              projectName,
              model: s.model ?? 'hermes',
              prompt: msg.content.slice(0, 1000),
              timestamp: ts,
            });
            eventsIngested++;
          } else if (msg.role === 'assistant') {
            let parsedCalls: Array<Record<string, unknown>> = [];
            if (msg.tool_calls) {
              try {
                const raw = JSON.parse(msg.tool_calls);
                if (Array.isArray(raw)) parsedCalls = raw;
              } catch {
                // ignore
              }
            }

            for (const tc of parsedCalls) {
              const fn = (tc.function as Record<string, unknown> | undefined) ?? tc;
              const toolName = String(fn.name ?? 'HermesTool');
              const tcId = typeof tc.id === 'string' ? tc.id : `h-${msg.id}-${toolName}`;
              let toolInput: Record<string, unknown> | string | undefined;
              if (typeof fn.arguments === 'string') {
                try {
                  toolInput = JSON.parse(fn.arguments) as Record<string, unknown>;
                } catch {
                  toolInput = fn.arguments;
                }
              } else if (fn.arguments && typeof fn.arguments === 'object') {
                toolInput = fn.arguments as Record<string, unknown>;
              }

              if (/delegate|subagent|spawn/i.test(toolName)) {
                this.store.ingest({
                  sessionId,
                  eventName: 'SubagentStart',
                  source: 'transcript',
                  provider: 'hermes',
                  projectName,
                  agentId: `${sessionId}:sub-${tcId.slice(-8)}`,
                  agentName: `Hermes ${toolName}`,
                  agentType: 'hermes-subagent',
                  model: s.model ?? 'hermes',
                  timestamp: ts,
                });
              }

              this.store.ingest({
                sessionId,
                eventName: 'PreToolUse',
                source: 'transcript',
                provider: 'hermes',
                projectName,
                toolUseId: tcId,
                toolName,
                toolInput,
                model: s.model ?? 'hermes',
                timestamp: ts,
              });
              eventsIngested++;
            }

            if (msg.finish_reason === 'stop' || (msg.content?.trim() && parsedCalls.length === 0)) {
              this.store.ingest({
                sessionId,
                eventName: 'Stop',
                source: 'transcript',
                provider: 'hermes',
                projectName,
                model: s.model ?? 'hermes',
                message: msg.content?.slice(0, 600),
                timestamp: ts,
              });
              eventsIngested++;
            }
          } else if (msg.role === 'tool') {
            const out = (msg.content ?? '').slice(0, 3000);
            const failed = /"error"\s*:|traceback|exception/i.test(out);
            this.store.ingest({
              sessionId,
              eventName: failed ? 'PostToolUseFailure' : 'PostToolUse',
              source: 'transcript',
              provider: 'hermes',
              projectName,
              toolUseId: msg.tool_call_id ?? undefined,
              toolName: msg.tool_name ?? 'HermesTool',
              toolOutput: out,
              error: failed ? out.slice(0, 300) : undefined,
              timestamp: ts,
            });
            eventsIngested++;
          }
        }

        // Reflect accurate live vs idle state
        const stored = this.store.getSession(sessionId);
        if (stored && !isActive && stored.status === 'running') {
          this.store.ingest({
            sessionId,
            eventName: 'Stop',
            source: 'transcript',
            provider: 'hermes',
            projectName,
            timestamp: lastActMs,
          });
        }
      }

      return eventsIngested;
    } catch {
      return 0;
    } finally {
      try {
        db?.close();
      } catch {
        // ignore
      }
    }
  }
}
