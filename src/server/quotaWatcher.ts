import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { LiveQuotaSnapshot } from '../shared/types.js';

function toEpochMs(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val < 1e12 ? Math.round(val * 1000) : Math.round(val);
  }
  if (typeof val === 'string' && val.trim()) {
    const num = Number(val);
    if (!Number.isNaN(num)) return num < 1e12 ? Math.round(num * 1000) : Math.round(num);
    const parsed = Date.parse(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return undefined;
}

/**
 * Parses Claude Code's exact `statusLine` JSON payload into a clean `LiveQuotaSnapshot`.
 * Includes exact 5-hour & 7-day rate limits, reset times, context_window %, and total_cost_usd.
 */
export function parseClaudeStatusLinePayload(
  raw: Record<string, unknown>,
  updatedAt = Date.now()
): LiveQuotaSnapshot | null {
  const rateLimits = raw.rate_limits as Record<string, Record<string, unknown>> | undefined;
  const ctx = raw.context_window as Record<string, unknown> | undefined;
  const cost = raw.cost as Record<string, unknown> | undefined;
  const model = raw.model as Record<string, unknown> | undefined;

  if (!rateLimits && !ctx && !cost) return null;

  const fiveHour = rateLimits?.five_hour;
  const sevenDay = rateLimits?.seven_day;
  const curUsage = ctx?.current_usage as Record<string, number> | undefined;

  const contextUsedTokens = curUsage
    ? (curUsage.input_tokens ?? 0) +
      (curUsage.cache_creation_input_tokens ?? 0) +
      (curUsage.cache_read_input_tokens ?? 0)
    : undefined;

  return {
    source: 'claude-statusline',
    updatedAt,
    sessionId: typeof raw.session_id === 'string' ? raw.session_id : undefined,
    modelName:
      typeof model?.display_name === 'string'
        ? model.display_name
        : typeof model?.id === 'string'
          ? model.id
          : undefined,
    fiveHourPct:
      typeof fiveHour?.used_percentage === 'number' ? fiveHour.used_percentage : undefined,
    fiveHourResetsAt: toEpochMs(fiveHour?.resets_at),
    sevenDayPct:
      typeof sevenDay?.used_percentage === 'number' ? sevenDay.used_percentage : undefined,
    sevenDayResetsAt: toEpochMs(sevenDay?.resets_at),
    contextUsedPct:
      typeof ctx?.used_percentage === 'number' ? ctx.used_percentage : undefined,
    contextWindowSize:
      typeof ctx?.context_window_size === 'number' ? ctx.context_window_size : undefined,
    contextUsedTokens,
    sessionCostUsd:
      typeof cost?.total_cost_usd === 'number' ? cost.total_cost_usd : undefined,
  };
}

export class QuotaWatcher {
  private latest: LiveQuotaSnapshot | null = null;
  private lastMtime = 0;
  private timer: NodeJS.Timeout | null = null;
  private listeners = new Set<(quota: LiveQuotaSnapshot) => void>();

  constructor(private homeDir = os.homedir()) {}

  onChange(listener: (quota: LiveQuotaSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getLatest(): LiveQuotaSnapshot | null {
    return this.latest;
  }

  ingestPayload(raw: Record<string, unknown>, updatedAt = Date.now()): LiveQuotaSnapshot | null {
    const parsed = parseClaudeStatusLinePayload(raw, updatedAt);
    if (!parsed) return null;
    this.applyBedrockLedger(parsed);
    this.latest = parsed;
    for (const listener of this.listeners) {
      listener(parsed);
    }
    return parsed;
  }

  start(intervalMs = 2500): void {
    if (this.timer) return;
    this.pollFiles();
    this.timer = setInterval(() => this.pollFiles(), intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  pollFiles(): void {
    const candidates = [
      path.join(this.homeDir, '.claude-pulse', 'statusline-live.json'),
      path.join(this.homeDir, '.claude', 'statusline-last.json'),
    ];

    let newestPath: string | null = null;
    let newestMtime = 0;

    for (const filePath of candidates) {
      try {
        if (!fs.existsSync(filePath)) continue;
        const stat = fs.statSync(filePath);
        if (stat.mtimeMs > newestMtime) {
          newestMtime = stat.mtimeMs;
          newestPath = filePath;
        }
      } catch {
        // ignore
      }
    }

    if (!newestPath || newestMtime <= this.lastMtime) return;

    try {
      const rawText = fs.readFileSync(newestPath, 'utf8');
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      this.lastMtime = newestMtime;
      this.ingestPayload(parsed, newestMtime);
    } catch {
      // ignore partial writes
    }
  }

  private applyBedrockLedger(snapshot: LiveQuotaSnapshot): void {
    try {
      const cfgPath = path.join(this.homeDir, '.claude', 'aws-billing-config.json');
      const ledgerPath = path.join(this.homeDir, '.claude', 'aws-billing-ledger.json');
      if (!fs.existsSync(cfgPath) || !fs.existsSync(ledgerPath)) return;

      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { total_credit_usd?: number };
      const ledger = JSON.parse(fs.readFileSync(ledgerPath, 'utf8')) as {
        sessions?: Record<string, number>;
      };
      if (typeof cfg.total_credit_usd !== 'number' || !ledger.sessions) return;

      const spent = Object.values(ledger.sessions).reduce(
        (sum, v) => sum + (typeof v === 'number' ? v : 0),
        0
      );
      snapshot.bedrockTotalCreditUsd = cfg.total_credit_usd;
      snapshot.bedrockSpentUsd = Math.round(spent * 100) / 100;
      snapshot.bedrockRemainingUsd = Math.max(
        0,
        Math.round((cfg.total_credit_usd - spent) * 100) / 100
      );
    } catch {
      // ignore
    }
  }
}
