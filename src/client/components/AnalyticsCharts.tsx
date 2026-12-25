import React, { useMemo } from 'react';
import type { SessionMetrics, SessionState } from '@shared/types';
import { formatDuration, formatTokens, getToolAccent } from '../utils/format';
import { type Locale, t } from '../i18n';

interface Props {
  session: SessionState;
  metrics: SessionMetrics;
  now: number;
  locale: Locale;
  isLight: boolean;
}

export const AnalyticsCharts: React.FC<Props> = ({ session, metrics, now, locale, isLight }) => {
  const maxToolCount = Math.max(1, ...metrics.toolStats.map((s) => s.count));
  const chartColors = isLight
    ? {
        track: '#64748b',
        completed: '#047857',
        running: '#0369a1',
        failed: '#be123c',
        grid: '#cbd5e1',
        inactivePoint: '#64748b',
      }
    : {
        track: '#1e293b',
        completed: '#34d399',
        running: '#22d3ee',
        failed: '#fb7185',
        grid: '#263244',
        inactivePoint: '#475569',
      };
  const lightToolAccents: Record<string, string> = {
    '#22d3ee': '#0e7490',
    '#a78bfa': '#6d28d9',
    '#fbbf24': '#b45309',
    '#34d399': '#047857',
    '#38bdf8': '#0369a1',
    '#94a3b8': '#475569',
  };

  // Agent workload bars
  const agentWorkload = useMemo(() => {
    const list = Object.values(session.agents).map((agent) => {
      const end = agent.endedAt ?? (agent.status === 'running' ? now : session.updatedAt);
      const durationMs = Math.max(0, end - agent.startedAt);
      return {
        id: agent.id,
        name: agent.name,
        role: agent.role,
        toolCount: agent.toolIds.length,
        durationMs,
        tokens: agent.tokens.input + agent.tokens.output,
      };
    });
    return list.sort((a, b) => b.durationMs - a.durationMs);
  }, [session, now]);

  const maxAgentDur = Math.max(1, ...agentWorkload.map((a) => a.durationMs));

  // Keep event density tied to the real session interval and retain each bucket's clock range.
  const activityTimeline = useMemo(() => {
    const bucketCount = 18;
    const start = session.startedAt;
    const end = Math.max(
      session.status === 'running' ? now : session.endedAt ?? session.updatedAt,
      start + 1000
    );
    const span = end - start;
    const buckets = Array.from({ length: bucketCount }, (_, index) => ({
      start: start + (index / bucketCount) * span,
      end: start + ((index + 1) / bucketCount) * span,
      count: 0,
    }));

    for (const ev of session.events) {
      const idx = Math.min(
        bucketCount - 1,
        Math.max(0, Math.floor(((ev.timestamp - start) / span) * bucketCount))
      );
      buckets[idx].count += 1;
    }
    return { start, end, buckets };
  }, [session, now]);

  const maxBucket = Math.max(1, ...activityTimeline.buckets.map((bucket) => bucket.count));
  const formatActivityTime = (timestamp: number, withSeconds = false) =>
    new Date(timestamp).toLocaleTimeString(locale === 'tr' ? 'tr-TR' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      ...(withSeconds ? { second: '2-digit' } : {}),
    });

  // Donut chart for tool health
  const completedCount = Math.max(
    0,
    metrics.totalTools - metrics.runningTools - metrics.failedTools
  );
  const totalForDonut = Math.max(1, metrics.totalTools);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const completedLen = (completedCount / totalForDonut) * circumference;
  const runningLen = (metrics.runningTools / totalForDonut) * circumference;
  const failedLen = (metrics.failedTools / totalForDonut) * circumference;

  const sparkW = 500;
  const sparkH = 140;
  const points = activityTimeline.buckets.map((bucket, i) => {
    const x = (i / (activityTimeline.buckets.length - 1)) * sparkW;
    const val = bucket.count;
    const y = sparkH - 14 - (val / maxBucket) * (sparkH - 28);
    return { x, y, val, start: bucket.start, end: bucket.end };
  });
  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${sparkW} ${sparkH} L 0 ${sparkH} Z`;

  return (
    <div className="h-full overflow-auto bg-[#090b10] p-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Card 1: Tool Usage Breakdown */}
        <div className="rounded-2xl border border-slate-800/90 bg-[#0d111a] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">
              {t(locale, 'toolUsageTitle')}
            </h3>
            <span className="font-mono text-xs text-slate-400">
              {metrics.totalTools} {t(locale, 'callsUnit')}
            </span>
          </div>
          {metrics.toolStats.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">{t(locale, 'noToolsYet')}</p>
          ) : (
            <div className="space-y-3">
              {metrics.toolStats.map((stat) => {
                const accent = getToolAccent(stat.toolName);
                const accentHex = isLight
                  ? lightToolAccents[accent.hex.toLowerCase()] ?? '#475569'
                  : accent.hex;
                const widthPct = Math.max(6, (stat.count / maxToolCount) * 100);
                return (
                  <div key={stat.toolName} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-sm"
                          style={{ backgroundColor: accentHex }}
                        />
                        <span className="font-mono font-medium text-slate-200">
                          {stat.toolName}
                        </span>
                        {stat.failed > 0 && (
                          <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
                            {stat.failed} err
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
                        <span>avg {formatDuration(stat.avgDurationMs)}</span>
                        <span className="w-8 text-right font-semibold text-slate-200">
                          {stat.count}
                        </span>
                      </div>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/80">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: accentHex,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Card 2: Execution Health Donut */}
        <div className="rounded-2xl border border-slate-800/90 bg-[#0d111a] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">{t(locale, 'healthTitle')}</h3>
            <span className={`font-mono text-xs ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
              {metrics.successRate}% OK
            </span>
          </div>
          <div className="flex flex-col items-center justify-around gap-6 sm:flex-row">
            <div className="relative flex h-36 w-36 items-center justify-center">
              <svg width="136" height="136" viewBox="0 0 136 136" className="-rotate-90">
                <circle
                  cx="68"
                  cy="68"
                  r={radius}
                  fill="none"
                  stroke={chartColors.track}
                  strokeWidth="14"
                />
                {completedLen > 0 && (
                  <circle
                    cx="68"
                    cy="68"
                    r={radius}
                    fill="none"
                    stroke={chartColors.completed}
                    strokeWidth="14"
                    strokeDasharray={`${completedLen} ${circumference}`}
                    strokeDashoffset={0}
                  />
                )}
                {runningLen > 0 && (
                  <circle
                    cx="68"
                    cy="68"
                    r={radius}
                    fill="none"
                    stroke={chartColors.running}
                    strokeWidth="14"
                    strokeDasharray={`${runningLen} ${circumference}`}
                    strokeDashoffset={-completedLen}
                  />
                )}
                {failedLen > 0 && (
                  <circle
                    cx="68"
                    cy="68"
                    r={radius}
                    fill="none"
                    stroke={chartColors.failed}
                    strokeWidth="14"
                    strokeDasharray={`${failedLen} ${circumference}`}
                    strokeDashoffset={-(completedLen + runningLen)}
                  />
                )}
              </svg>
              <div className="absolute text-center">
                <div className="font-mono text-xl font-bold text-white">
                  {metrics.successRate}%
                </div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  {t(locale, 'successRate')}
                </div>
              </div>
            </div>

            <div className="flex-1 space-y-2.5 text-xs">
              <div className="flex items-center justify-between rounded-lg bg-slate-900/70 px-3 py-2">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className={`h-2.5 w-2.5 rounded-full ${isLight ? 'bg-emerald-700' : 'bg-emerald-400'}`} />
                  {t(locale, 'completed')}
                </span>
                <span className="font-mono font-semibold text-white">{completedCount}</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-slate-900/70 px-3 py-2">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className={`h-2.5 w-2.5 rounded-full animate-pulse ${isLight ? 'bg-sky-700' : 'bg-cyan-400'}`} />
                  {t(locale, 'running')}
                </span>
                <span className={`font-mono font-semibold ${isLight ? 'text-sky-700' : 'text-cyan-300'}`}>
                  {metrics.runningTools}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-slate-900/70 px-3 py-2">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className={`h-2.5 w-2.5 rounded-full ${isLight ? 'bg-rose-700' : 'bg-rose-400'}`} />
                  {t(locale, 'failed')}
                </span>
                <span className={`font-mono font-semibold ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>
                  {metrics.failedTools}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 3: Agent Workload Comparison */}
        <div className="rounded-2xl border border-slate-800/90 bg-[#0d111a] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">
              {t(locale, 'agentWorkloadTitle')}
            </h3>
            <span className="font-mono text-xs text-slate-400">
              {agentWorkload.length} {t(locale, 'agentsUnit')}
            </span>
          </div>
          <div className="space-y-3">
            {agentWorkload.map((agent) => {
              const pct = Math.max(8, (agent.durationMs / maxAgentDur) * 100);
              return (
                <div key={agent.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">{agent.name}</span>
                    <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
                      <span>{agent.toolCount} tools</span>
                      {agent.tokens > 0 && <span>{formatTokens(agent.tokens)} tok</span>}
                      <span className="w-14 text-right text-slate-200">
                        {formatDuration(agent.durationMs)}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/80">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        agent.role === 'main'
                          ? `bg-gradient-to-r ${isLight ? 'from-amber-700 to-orange-700' : 'from-amber-500 to-orange-400'}`
                            : `bg-gradient-to-r ${isLight ? 'from-emerald-700 to-teal-700' : 'from-emerald-500 to-teal-300'}`
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Card 4: Live Activity Throughput Area Chart */}
        <div className="rounded-2xl border border-slate-800/90 bg-[#0d111a] p-5">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">{t(locale, 'activityRateTitle')}</h3>
              <p className="mt-1 text-[10px] text-slate-400">{t(locale, 'activityTimelineHint')}</p>
            </div>
            <span className="shrink-0 font-mono text-xs text-cyan-300">
              {session.events.length} {t(locale, 'eventsUnit')}
            </span>
          </div>
          <div className="mb-1 flex justify-between font-mono text-[9px] text-slate-400">
            <span>{formatActivityTime(activityTimeline.start)}</span>
            <span>{formatActivityTime((activityTimeline.start + activityTimeline.end) / 2)}</span>
            <span>{formatActivityTime(activityTimeline.end)}</span>
          </div>
          {session.events.length > 0 ? (
            <>
              <svg
                viewBox={`0 0 ${sparkW} ${sparkH}`}
                className="h-36 w-full overflow-visible"
                role="img"
                aria-label={`${t(locale, 'activityRateTitle')} ${formatActivityTime(activityTimeline.start)}–${formatActivityTime(activityTimeline.end)}`}
              >
                <defs>
                  <linearGradient id="pulseAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={chartColors.running} stopOpacity="0.28" />
                    <stop offset="100%" stopColor={chartColors.running} stopOpacity="0.015" />
                  </linearGradient>
                </defs>
                {[0.25, 0.5, 0.75].map((r) => (
                  <line
                    key={r}
                    x1={0}
                    x2={sparkW}
                    y1={sparkH * r}
                    y2={sparkH * r}
                    stroke={chartColors.grid}
                    strokeDasharray="3 5"
                  />
                ))}
                <path d={areaPath} fill="url(#pulseAreaGrad)" />
                <path
                  d={linePath}
                  fill="none"
                  stroke={chartColors.running}
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                {points.map((p, i) => (
                  <circle
                    key={i}
                    cx={p.x}
                    cy={p.y}
                    r={p.val > 0 ? 3 : 1.5}
                    fill={p.val > 0 ? chartColors.running : chartColors.inactivePoint}
                  >
                    <title>
                      {formatActivityTime(p.start, true)}–{formatActivityTime(p.end, true)} · {p.val}{' '}
                      {t(locale, 'eventsUnit')}
                    </title>
                  </circle>
                ))}
              </svg>
              <div className="mt-2 flex gap-2 overflow-x-auto border-t border-slate-800 pt-2">
                {session.events.slice(-3).reverse().map((event) => (
                  <div key={event.id} className="flex min-w-0 shrink-0 items-center gap-1.5 text-[9px]">
                    <time
                      className="font-mono font-semibold text-cyan-300"
                      dateTime={new Date(event.timestamp).toISOString()}
                    >
                      {formatActivityTime(event.timestamp, true)}
                    </time>
                    <span className="max-w-32 truncate text-slate-300">
                      {event.toolName ?? event.eventName}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="py-12 text-center text-xs text-slate-400">{t(locale, 'noActivityYet')}</p>
          )}
        </div>
      </div>
    </div>
  );
};
