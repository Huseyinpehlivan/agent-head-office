import React from 'react';
import { Bot, Cpu, Terminal, X, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import type { SessionState } from '@shared/types';
import { formatDuration, formatTime, formatTokens, getStatusColor, getToolAccent } from '../utils/format';
import { type Locale, t } from '../i18n';
import type { SelectedItem } from './AgentFlowGraph';

interface Props {
  session: SessionState | null;
  selected: SelectedItem;
  now: number;
  onSelect: (item: SelectedItem) => void;
  locale: Locale;
}

export const InspectorPanel: React.FC<Props> = ({
  session,
  selected,
  now,
  onSelect,
  locale,
}) => {
  if (!session || !selected) {
    return (
      <aside className="hidden w-80 shrink-0 flex-col border-l border-slate-800/90 bg-[#0b0e16] xl:flex">
        <div className="border-b border-slate-800/80 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          {t(locale, 'inspectorTitle')}
        </div>
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/70 text-slate-500">
            <Terminal className="h-5 w-5" />
          </div>
          <p className="text-xs leading-relaxed text-slate-500">{t(locale, 'selectNodeHint')}</p>
        </div>
      </aside>
    );
  }

  const agent = selected.kind === 'agent' ? session.agents[selected.id] : undefined;
  const tool = selected.kind === 'tool' ? session.tools[selected.id] : undefined;

  if (!agent && !tool) return null;

  const toggleAgentTask = async (agentId: string, completed: boolean) => {
    try {
      const res = await fetch(`/api/sessions/${session.id}/agent-task`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId, task: agent?.task ?? null, taskCompleted: completed }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.error('Task toggle failed:', err.error);
      }
    } catch {
      // ignore network errors
    }
  };

  return (
    <aside className="flex w-80 shrink-0 flex-col border-l border-slate-800/90 bg-[#0b0e16] lg:w-96">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-2">
          {agent ? (
            agent.role === 'main' ? (
              <Cpu className="h-4 w-4 text-indigo-400" />
            ) : (
              <Bot className="h-4 w-4 text-emerald-400" />
            )
          ) : (
            <Terminal className="h-4 w-4 text-cyan-400" />
          )}
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            {t(locale, 'inspectorTitle')}
          </span>
        </div>
        <button
          onClick={() => onSelect(null)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-auto p-4 text-xs">
        {agent && (
          <>
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">{agent.name}</h3>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] ${
                    getStatusColor(agent.status).badge
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${getStatusColor(agent.status).dot}`} />
                  {agent.status}
                </span>
              </div>
              <p className="mt-1 font-mono text-[11px] text-slate-400">
                {agent.agentType} · {formatTime(agent.startedAt)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-2.5">
                <div className="text-[10px] uppercase text-slate-500">{t(locale, 'duration')}</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100">
                  {formatDuration(
                    agent.status === 'running'
                      ? Math.max(0, now - agent.startedAt)
                      : agent.durationMs ?? (agent.endedAt ? agent.endedAt - agent.startedAt : 0)
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-2.5">
                <div className="text-[10px] uppercase text-slate-500">{t(locale, 'tokens')}</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100">
                  {formatTokens(agent.tokens.input + agent.tokens.output)}
                </div>
              </div>
            </div>

            {agent.model && (
              <div className="rounded-xl border border-slate-800 bg-slate-900/40 px-3 py-2">
                <span className="text-[10px] uppercase text-slate-500">{t(locale, 'model')}</span>
                <div className="mt-0.5 font-mono text-xs text-cyan-300">{agent.model}</div>
              </div>
            )}

            {agent.prompt && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {t(locale, 'prompt')}
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs leading-relaxed text-slate-200">
                  {agent.prompt}
                </div>
              </div>
            )}

            {agent.lastMessage && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {t(locale, 'lastMessage')}
                </div>
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-3 text-xs leading-relaxed text-emerald-100/90">
                  {agent.lastMessage}
                </div>
              </div>
            )}

            {agent.task && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {t(locale, 'taskLabel')}
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs leading-relaxed text-slate-200">
                  <button
                    onClick={() => toggleAgentTask(agent.id, !agent.taskCompleted)}
                    className={`rounded border px-1.5 py-1 text-[10px] font-semibold transition cursor-pointer ${
                      agent.taskCompleted
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-300'
                        : 'border-slate-600 bg-slate-900 text-slate-400 hover:border-emerald-500 hover:text-emerald-300'
                    }`}
                    title={t(locale, 'taskCompletedHint')}
                  >
                    {agent.taskCompleted ? '✅' : '⬜'}
                    {t(locale, 'taskCompletedLabel')}
                  </button>
                  <span className="truncate">{agent.task}</span>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {t(locale, 'childTools')} ({agent.toolIds.length})
              </div>
              <div className="space-y-1.5">
                {agent.toolIds.map((tid) => {
                  const child = session.tools[tid];
                  if (!child) return null;
                  const acc = getToolAccent(child.toolName);
                  return (
                    <button
                      key={tid}
                      onClick={() => onSelect({ kind: 'tool', id: tid })}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-slate-900/50 px-3 py-2 text-left hover:border-slate-600 transition cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className={`font-mono text-[11px] font-semibold ${acc.text}`}>
                          {child.toolName}
                        </span>
                        <div className="truncate font-mono text-[10px] text-slate-400">
                          {child.summary}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-slate-400">
                        {formatDuration(
                          child.status === 'running'
                            ? Math.max(0, now - child.startedAt)
                            : child.durationMs
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {tool && (
          <>
            <div>
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono text-xs font-semibold ${
                    getToolAccent(tool.toolName).bg
                  } ${getToolAccent(tool.toolName).border} ${getToolAccent(tool.toolName).text}`}
                >
                  <Terminal className="h-3.5 w-3.5" />
                  {tool.toolName}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] ${
                    getStatusColor(tool.status).badge
                  }`}
                >
                  {tool.status === 'running' && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                  {tool.status === 'completed' && <CheckCircle2 className="h-2.5 w-2.5" />}
                  {tool.status === 'failed' && <AlertTriangle className="h-2.5 w-2.5" />}
                  {tool.status}
                </span>
              </div>
              <p className="mt-2 font-mono text-[11px] text-slate-300 break-all">{tool.summary}</p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-2.5">
                <div className="text-[10px] uppercase text-slate-500">{t(locale, 'duration')}</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100">
                  {formatDuration(
                    tool.status === 'running'
                      ? Math.max(0, now - tool.startedAt)
                      : tool.durationMs ?? (tool.endedAt ? tool.endedAt - tool.startedAt : 0)
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-2.5">
                <div className="text-[10px] uppercase text-slate-500">{t(locale, 'startedLabel')}</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100">
                  {formatTime(tool.startedAt)}
                </div>
              </div>
            </div>

            {tool.error && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-rose-400">
                  {t(locale, 'error')}
                </div>
                <pre className="max-h-40 overflow-auto rounded-xl border border-rose-500/40 bg-rose-950/35 p-3 font-mono text-[11px] text-rose-200 whitespace-pre-wrap">
                  {tool.error}
                </pre>
              </div>
            )}

            {tool.input !== undefined && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {t(locale, 'input')}
                </div>
                <pre className="max-h-56 overflow-auto rounded-xl border border-slate-800 bg-slate-950/90 p-3 font-mono text-[11px] text-cyan-200/90 whitespace-pre-wrap">
                  {typeof tool.input === 'string'
                    ? tool.input
                    : JSON.stringify(tool.input, null, 2)}
                </pre>
              </div>
            )}

            {tool.output && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {t(locale, 'output')}
                </div>
                <pre className="max-h-64 overflow-auto rounded-xl border border-slate-800 bg-slate-950/90 p-3 font-mono text-[11px] text-slate-300 whitespace-pre-wrap">
                  {tool.output}
                </pre>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
