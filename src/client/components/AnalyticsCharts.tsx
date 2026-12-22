import React, { useMemo } from 'react';
import type { SessionMetrics, SessionState } from '@shared/types';
import { formatDuration, formatTokens, getToolAccent } from '../utils/format';
import { type Locale, t } from '../i18n';

interface Props {
  session: SessionState;
  metrics: SessionMetrics;
  now: number;
  locale: Locale;
}

export const AnalyticsCharts: React.FC<Props> = ({ session, metrics, now, locale }) => {
  const maxToolCount = Math.max(1, ...metrics.toolStats.map((s) => s.count));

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

  // Activity sparkline (16 time buckets across the session)
  const activitySeries = useMemo(() => {
    const bucketCount = 18;
    const start = session.startedAt;
    const end = Math.max(
      session.status === 'running' ? now : session.endedAt ?? session.updatedAt,
      start + 1000
    );
    const span = end - start;
    const buckets = Array.from({ length: bucketCount }, () => 0);

    for (const ev of session.events) {
      const idx = Math.min(
        bucketCount - 1,
        Math.max(0, Math.floor(((ev.timestamp - start) / span) * bucketCount))
      );
      buckets[idx] += 1;
    }
    return buckets;
  }, [session, now]);

  const maxBucket = Math.max(1, ...activitySeries);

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
  const points = activitySeries.map((val, i) => {
    const x = (i / (activitySeries.length - 1)) * sparkW;
    const y = sparkH - 14 - (val / maxBucket) * (sparkH - 28);
    return { x, y, val };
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
                const widthPct = Math.max(6, (stat.count / maxToolCount) * 100);
                return (
                  <div key={stat.toolName} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-sm"
                          style={{ backgroundColor: accent.hex }}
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
                          backgroundColor: accent.hex,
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
            <span className="font-mono text-xs text-emerald-400">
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
                  stroke="#1e293b"
                  strokeWidth="14"
                />
                {completedLen > 0 && (
                  <circle
                    cx="68"
                    cy="68"
                    r={radius}
                    fill="none"
                    stroke="#34d399"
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
                    stroke="#22d3ee"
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
                    stroke="#fb7185"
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
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  {t(locale, 'completed')}
                </span>
                <span className="font-mono font-semibold text-white">{completedCount}</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-slate-900/70 px-3 py-2">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-cyan-400 animate-pulse" />
                  {t(locale, 'running')}
                </span>
                <span className="font-mono font-semibold text-cyan-300">
                  {metrics.runningTools}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-slate-900/70 px-3 py-2">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                  {t(locale, 'failed')}
                </span>
                <span className="font-mono font-semibold text-rose-300">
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
                          ? 'bg-gradient-to-r from-indigo-500 to-cyan-400'
                          : 'bg-gradient-to-r from-emerald-500 to-teal-300'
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
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">
              {t(locale, 'activityRateTitle')}
            </h3>
            <span className="font-mono text-xs text-cyan-300">
              {session.events.length} {t(locale, 'eventsUnit')}
            </span>
          </div>
          <svg viewBox={`0 0 ${sparkW} ${sparkH}`} className="h-40 w-full overflow-visible">
            <defs>
              <linearGradient id="pulseAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.0" />
              </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75].map((r) => (
              <line
                key={r}
                x1={0}
                x2={sparkW}
                y1={sparkH * r}
                y2={sparkH * r}
                stroke="#1e293b"
                strokeDasharray="4 4"
              />
            ))}
            <path d={areaPath} fill="url(#pulseAreaGrad)" />
            <path
              d={linePath}
              fill="none"
              stroke="#22d3ee"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            {points.map((p, i) => (
              <circle
                key={i}
                cx={p.x}
                cy={p.y}
                r={p.val > 0 ? 3 : 1.5}
                fill={p.val > 0 ? '#67e8f9' : '#334155'}
              />
            ))}
          </svg>
        </div>
      </div>
    </div>
  );
};
