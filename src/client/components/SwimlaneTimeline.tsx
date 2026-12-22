import React, { useMemo } from 'react';
import { Bot, Cpu } from 'lucide-react';
import type { SessionState } from '@shared/types';
import { formatDuration, getStatusColor, getToolAccent } from '../utils/format';
import { type Locale, t } from '../i18n';
import type { SelectedItem } from './AgentFlowGraph';

interface Props {
  session: SessionState;
  now: number;
  selected: SelectedItem;
  onSelect: (item: SelectedItem) => void;
  locale: Locale;
}

export const SwimlaneTimeline: React.FC<Props> = ({
  session,
  now,
  selected,
  onSelect,
  locale,
}) => {
  const { agents, minTime, totalSpan } = useMemo(() => {
    const list = Object.values(session.agents).sort((a, b) => {
      if (a.role === 'main') return -1;
      if (b.role === 'main') return 1;
      return a.startedAt - b.startedAt;
    });

    const min = session.startedAt;
    const isRunning = session.status === 'running';
    const maxEnd = Math.max(
      isRunning ? now : session.endedAt ?? session.updatedAt,
      ...Object.values(session.tools).map((tool) => tool.endedAt ?? now),
      min + 1000
    );

    return {
      agents: list,
      minTime: min,
      totalSpan: Math.max(1000, maxEnd - min),
    };
  }, [session, now]);

  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#090b10] p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs text-slate-400">{t(locale, 'timelineHint')}</p>
        <span className="font-mono text-xs text-slate-400">
          {t(locale, 'totalSpan')}: <strong className="text-slate-200">{formatDuration(totalSpan)}</strong>
        </span>
      </div>

      <div className="flex-1 overflow-auto rounded-2xl border border-slate-800/90 bg-[#0c1018]">
        {/* Time Ruler Header */}
        <div className="sticky top-0 z-10 flex border-b border-slate-800 bg-slate-950/95 backdrop-blur">
          <div className="w-56 shrink-0 border-r border-slate-800 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {t(locale, 'agentLane')}
          </div>
          <div className="relative flex-1 px-4 py-2.5">
            <div className="flex justify-between font-mono text-[11px] text-slate-500">
              {ticks.map((ratio) => (
                <span key={ratio}>+{formatDuration(totalSpan * ratio)}</span>
              ))}
            </div>
          </div>
        </div>

        {/* Agent Swimlanes */}
        <div className="divide-y divide-slate-800/70">
          {agents.map((agent) => {
            const tools = agent.toolIds.map((id) => session.tools[id]).filter(Boolean);
            const agentStartPct = Math.max(0, ((agent.startedAt - minTime) / totalSpan) * 100);
            const agentEnd = agent.endedAt ?? (agent.status === 'running' ? now : session.updatedAt);
            const agentWidthPct = Math.max(1.5, ((agentEnd - agent.startedAt) / totalSpan) * 100);
            const statusColor = getStatusColor(agent.status);
            const isAgentSelected = selected?.kind === 'agent' && selected.id === agent.id;

            return (
              <div key={agent.id} className="flex min-h-[72px] hover:bg-slate-900/35 transition">
                {/* Lane Label */}
                <button
                  onClick={() => onSelect({ kind: 'agent', id: agent.id })}
                  className={`flex w-56 shrink-0 items-center gap-2.5 border-r border-slate-800/80 px-4 py-3 text-left transition cursor-pointer ${
                    isAgentSelected ? 'bg-cyan-500/10' : ''
                  }`}
                >
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      agent.role === 'main'
                        ? 'bg-indigo-500/20 text-indigo-300'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {agent.role === 'main' ? (
                      <Cpu className="h-3.5 w-3.5" />
                    ) : (
                      <Bot className="h-3.5 w-3.5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className={`h-2 w-2 rounded-full ${statusColor.dot}`} />
                      <span className="truncate text-xs font-medium text-slate-200">
                        {agent.name}
                      </span>
                    </div>
                    <div className="truncate font-mono text-[10px] text-slate-500">
                      {agent.toolIds.length} {t(locale, 'toolsUnit')} ·{' '}
                      {formatDuration(Math.max(0, agentEnd - agent.startedAt))}
                    </div>
                  </div>
                </button>

                {/* Timeline Bars */}
                <div className="relative flex-1 px-4 py-3">
                  {/* Vertical grid guides */}
                  {ticks.slice(1, -1).map((ratio) => (
                    <div
                      key={ratio}
                      style={{ left: `${ratio * 100}%` }}
                      className="pointer-events-none absolute top-0 bottom-0 w-px bg-slate-800/45"
                    />
                  ))}

                  {/* Agent lifespan backdrop bar */}
                  <div
                    style={{
                      left: `${agentStartPct}%`,
                      width: `${Math.min(100 - agentStartPct, agentWidthPct)}%`,
                    }}
                    className="absolute top-2.5 bottom-2.5 rounded-lg border border-slate-700/40 bg-slate-800/25"
                  />

                  {/* Individual Tool Bars */}
                  {tools.map((tool) => {
                    const leftPct = Math.max(0, ((tool.startedAt - minTime) / totalSpan) * 100);
                    const end = tool.endedAt ?? (tool.status === 'running' ? now : tool.startedAt + 100);
                    const widthPct = Math.max(1.2, ((end - tool.startedAt) / totalSpan) * 100);
                    const accent = getToolAccent(tool.toolName);
                    const isToolSelected = selected?.kind === 'tool' && selected.id === tool.id;

                    return (
                      <button
                        key={tool.id}
                        onClick={() => onSelect({ kind: 'tool', id: tool.id })}
                        title={`${tool.toolName}: ${tool.summary} (${formatDuration(
                          Math.max(0, end - tool.startedAt)
                        )})`}
                        style={{
                          left: `${leftPct}%`,
                          width: `${Math.min(100 - leftPct, widthPct)}%`,
                          backgroundColor:
                            tool.status === 'failed'
                              ? 'rgba(244, 63, 94, 0.35)'
                              : `${accent.hex}2e`,
                          borderColor:
                            tool.status === 'failed' ? '#fb7185' : accent.hex,
                        }}
                        className={`absolute top-4 h-9 overflow-hidden rounded-md border px-2 text-left transition cursor-pointer hover:brightness-125 ${
                          isToolSelected ? 'ring-2 ring-cyan-300 z-10' : ''
                        } ${tool.status === 'running' ? 'animate-pulse' : ''}`}
                      >
                        <div className="truncate font-mono text-[10px] font-semibold text-white">
                          {tool.toolName}
                        </div>
                        <div className="truncate font-mono text-[9px] text-slate-300/80">
                          {tool.summary}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
