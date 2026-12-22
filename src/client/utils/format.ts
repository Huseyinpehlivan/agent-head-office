import type { NodeStatus, SessionMetrics, SessionState, ToolStat } from '@shared/types';

export function formatDuration(ms: number | undefined): string {
  if (ms === undefined || Number.isNaN(ms)) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const mins = Math.floor(ms / 60_000);
  const secs = Math.round((ms % 60_000) / 1000);
  return `${mins}m ${secs}s`;
}

export function formatTokens(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(2)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}k`;
  return String(count);
}

export function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function getToolAccent(toolName: string): {
  bg: string;
  border: string;
  text: string;
  hex: string;
} {
  const lower = toolName.toLowerCase();
  if (['read', 'glob', 'grep', 'ls', 'find'].some((k) => lower.includes(k))) {
    return {
      bg: 'bg-cyan-500/12',
      border: 'border-cyan-500/40',
      text: 'text-cyan-300',
      hex: '#22d3ee',
    };
  }
  if (['edit', 'write', 'multiedit', 'notebook'].some((k) => lower.includes(k))) {
    return {
      bg: 'bg-violet-500/15',
      border: 'border-violet-500/45',
      text: 'text-violet-300',
      hex: '#a78bfa',
    };
  }
  if (['bash', 'shell', 'exec', 'terminal'].some((k) => lower.includes(k))) {
    return {
      bg: 'bg-amber-500/15',
      border: 'border-amber-500/45',
      text: 'text-amber-300',
      hex: '#fbbf24',
    };
  }
  if (['task', 'agent', 'subagent'].some((k) => lower.includes(k))) {
    return {
      bg: 'bg-emerald-500/15',
      border: 'border-emerald-500/45',
      text: 'text-emerald-300',
      hex: '#34d399',
    };
  }
  if (['web', 'fetch', 'search', 'mcp'].some((k) => lower.includes(k))) {
    return {
      bg: 'bg-sky-500/15',
      border: 'border-sky-500/45',
      text: 'text-sky-300',
      hex: '#38bdf8',
    };
  }
  return {
    bg: 'bg-slate-500/15',
    border: 'border-slate-500/40',
    text: 'text-slate-300',
    hex: '#94a3b8',
  };
}

export function getStatusColor(status: NodeStatus): {
  dot: string;
  badge: string;
  hex: string;
} {
  switch (status) {
    case 'running':
      return {
        dot: 'bg-cyan-400 animate-pulse',
        badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
        hex: '#22d3ee',
      };
    case 'completed':
      return {
        dot: 'bg-emerald-400',
        badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
        hex: '#34d399',
      };
    case 'failed':
      return {
        dot: 'bg-rose-400',
        badge: 'bg-rose-500/15 text-rose-300 border-rose-500/45',
        hex: '#fb7185',
      };
    default:
      return {
        dot: 'bg-slate-400',
        badge: 'bg-slate-500/15 text-slate-300 border-slate-500/35',
        hex: '#94a3b8',
      };
  }
}

export function computeClientMetrics(session: SessionState): SessionMetrics {
  const agents = Object.values(session.agents);
  const tools = Object.values(session.tools);

  const activeAgents = agents.filter((a) => a.status === 'running').length;
  const runningTools = tools.filter((t) => t.status === 'running').length;
  const failedTools = tools.filter((t) => t.status === 'failed').length;
  const finishedTools = tools.filter((t) => t.status === 'completed' || t.status === 'failed');

  const durations = finishedTools
    .map((t) => t.durationMs ?? (t.endedAt ? Math.max(0, t.endedAt - t.startedAt) : 0))
    .filter((d) => d >= 0);

  const avgToolDurationMs =
    durations.length > 0 ? Math.round(durations.reduce((s, d) => s + d, 0) / durations.length) : 0;

  const successRate =
    finishedTools.length > 0
      ? Math.round(((finishedTools.length - failedTools) / finishedTools.length) * 1000) / 10
      : 100;

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCacheReadTokens = 0;
  for (const agent of agents) {
    totalInputTokens += agent.tokens.input;
    totalOutputTokens += agent.tokens.output;
    totalCacheReadTokens += agent.tokens.cacheRead;
  }

  const estimatedCostUsd =
    (totalInputTokens / 1_000_000) * 3 +
    (totalOutputTokens / 1_000_000) * 15 +
    (totalCacheReadTokens / 1_000_000) * 0.3;

  const statMap = new Map<string, ToolStat>();
  for (const tool of tools) {
    const existing = statMap.get(tool.toolName) ?? {
      toolName: tool.toolName,
      count: 0,
      failed: 0,
      running: 0,
      avgDurationMs: 0,
      totalDurationMs: 0,
    };
    existing.count += 1;
    if (tool.status === 'failed') existing.failed += 1;
    if (tool.status === 'running') existing.running += 1;
    const dur = tool.durationMs ?? (tool.endedAt ? Math.max(0, tool.endedAt - tool.startedAt) : 0);
    existing.totalDurationMs += dur;
    statMap.set(tool.toolName, existing);
  }

  const toolStats = Array.from(statMap.values())
    .map((s) => ({
      ...s,
      avgDurationMs: s.count > 0 ? Math.round(s.totalDurationMs / s.count) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    totalAgents: agents.length,
    activeAgents,
    totalTools: tools.length,
    runningTools,
    failedTools,
    successRate,
    avgToolDurationMs,
    totalInputTokens,
    totalOutputTokens,
    totalCacheReadTokens,
    estimatedCostUsd: Math.round(estimatedCostUsd * 10000) / 10000,
    toolStats,
  };
}
