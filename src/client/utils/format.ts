import type { AgentProvider, NodeStatus, SessionMetrics, SessionState, ToolStat } from '@shared/types';

export function getProviderMeta(provider: AgentProvider | undefined): {
  label: string;
  hex: string;
  badgeDark: string;
  badgeLight: string;
} {
  switch (provider) {
    case 'codex':
      return {
        label: 'Codex',
        hex: '#10b981',
        badgeDark: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
        badgeLight: 'bg-emerald-50 text-emerald-700 border-emerald-300',
      };
    case 'hermes':
      return {
        label: 'Hermes',
        hex: '#f59e0b',
        badgeDark: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
        badgeLight: 'bg-amber-50 text-amber-700 border-amber-300',
      };
    case 'gemini':
      return {
        label: 'Gemini',
        hex: '#38bdf8',
        badgeDark: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
        badgeLight: 'bg-sky-50 text-sky-700 border-sky-300',
      };
    case 'custom':
      return {
        label: 'AI CLI',
        hex: '#06b6d4',
        badgeDark: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
        badgeLight: 'bg-cyan-50 text-cyan-700 border-cyan-300',
      };
    default:
      return {
        label: 'Claude',
        hex: '#818cf8',
        badgeDark: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
        badgeLight: 'bg-indigo-50 text-indigo-700 border-indigo-300',
      };
  }
}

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

function getClientModelPricing(model?: string): {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
} {
  const m = (model ?? '').toLowerCase();
  if (m.includes('opus')) {
    return { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 };
  }
  if (m.includes('haiku')) {
    return { input: 0.8, output: 4, cacheRead: 0.08, cacheWrite: 1.0 };
  }
  if (m.includes('codex') || m.includes('gpt-5') || m.includes('gpt-4')) {
    return { input: 2.5, output: 10, cacheRead: 0.25, cacheWrite: 2.5 };
  }
  if (m.includes('nemotron') || m.includes('hermes') || m.includes('llama')) {
    return { input: 0.4, output: 1.2, cacheRead: 0.1, cacheWrite: 0.4 };
  }
  return { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 };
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
  let totalCacheWriteTokens = 0;
  let computedCostUsd = 0;

  for (const agent of agents) {
    totalInputTokens += agent.tokens.input;
    totalOutputTokens += agent.tokens.output;
    totalCacheReadTokens += agent.tokens.cacheRead;
    totalCacheWriteTokens += agent.tokens.cacheWrite;
    const p = getClientModelPricing(agent.model ?? session.model);
    computedCostUsd +=
      (agent.tokens.input / 1_000_000) * p.input +
      (agent.tokens.output / 1_000_000) * p.output +
      (agent.tokens.cacheRead / 1_000_000) * p.cacheRead +
      (agent.tokens.cacheWrite / 1_000_000) * p.cacheWrite;
  }

  const estimatedCostUsd =
    typeof session.reportedCostUsd === 'number' && session.reportedCostUsd > 0
      ? session.reportedCostUsd
      : computedCostUsd;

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
    totalCacheWriteTokens,
    contextTokens: session.contextTokens || totalInputTokens + totalOutputTokens,
    estimatedCostUsd: Math.round(estimatedCostUsd * 10000) / 10000,
    toolStats,
  };
}
