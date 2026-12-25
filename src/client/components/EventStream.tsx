import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import type { HookEventName, SessionState } from '@shared/types';
import { formatTime } from '../utils/format';
import { type Locale, t } from '../i18n';

interface Props {
  session: SessionState;
  locale: Locale;
}

const EVENT_COLORS: Record<string, string> = {
  SessionStart: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
  UserPromptSubmit: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  SubagentStart: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  SubagentStop: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
  PreToolUse: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  PostToolUse: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
  PostToolUseFailure: 'bg-rose-500/20 text-rose-300 border-rose-500/45',
  Stop: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
};

export const EventStream: React.FC<Props> = ({ session, locale }) => {
  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState<HookEventName | 'ALL'>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const eventTypes = useMemo(() => {
    const set = new Set<HookEventName>();
    for (const ev of session.events) set.add(ev.eventName);
    return Array.from(set);
  }, [session.events]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...session.events]
      .reverse()
      .filter((ev) => {
        if (filterType !== 'ALL' && ev.eventName !== filterType) return false;
        if (!q) return true;
        const haystack = [
          ev.eventName,
          ev.toolName,
          ev.agentName,
          ev.agentType,
          ev.prompt,
          ev.message,
          ev.error,
          typeof ev.toolInput === 'string' ? ev.toolInput : JSON.stringify(ev.toolInput ?? ''),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });
  }, [session.events, query, filterType]);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#090b10] p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(locale, 'searchEvents')}
            className="w-full rounded-xl border border-slate-800 bg-[#0d111a] py-2 pr-3 pl-9 text-xs text-slate-200 placeholder-slate-500 focus:border-cyan-500/60 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setFilterType('ALL')}
            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition cursor-pointer ${
              filterType === 'ALL'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
            }`}
          >
            {t(locale, 'allEvents')} ({session.events.length})
          </button>
          {eventTypes.map((type) => (
            <button
              key={type}
              onClick={() => setFilterType(type)}
              className={`rounded-lg px-2.5 py-1.5 font-mono text-[11px] transition cursor-pointer ${
                filterType === type
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-auto rounded-2xl border border-slate-800/90 bg-[#0c1018] divide-y divide-slate-800/60">
        {filtered.map((ev) => {
          const isOpen = expandedId === ev.id;
          const badge =
            EVENT_COLORS[ev.eventName] ?? 'bg-slate-800 text-slate-300 border-slate-700';
          // Kim ne yaptı: agent ismine öncelik ver, yoksa event türünden türet
          const actor = ev.agentName || ev.agentType || (ev.eventName.includes('Subagent') ? 'Alt Ajan' : 'Sistem');
          const summary =
            ev.error ??
            ev.prompt ??
            ev.message ??
            (ev.toolName
              ? `${ev.toolName} ${
                  ev.toolInput
                    ? typeof ev.toolInput === 'string'
                      ? ev.toolInput
                      : JSON.stringify(ev.toolInput)
                    : ''
                }`
              : ev.agentName ?? ev.agentType ?? '');

          return (
            <div key={ev.id} className="text-xs">
              <button
                onClick={() => setExpandedId(isOpen ? null : ev.id)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-900/60 transition cursor-pointer"
              >
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                )}
                <span className="w-20 shrink-0 font-mono text-[11px] text-slate-500">
                  {formatTime(ev.timestamp)}
                </span>
                <span
                  className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${badge}`}
                >
                  {ev.eventName}
                </span>
                <span className="shrink-0 rounded bg-slate-700/50 px-2 py-0.5 font-mono text-[11px] text-slate-200 border border-slate-600/40">
                  {actor}
                </span>
                <span className="truncate font-mono text-[11px] text-slate-300">{summary}</span>
              </button>
              {isOpen && (
                <div className="border-t border-slate-800/60 bg-slate-950/90 px-6 py-3">
                  <pre className="max-h-64 overflow-auto font-mono text-[11px] text-slate-300">
                    {JSON.stringify(ev, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
