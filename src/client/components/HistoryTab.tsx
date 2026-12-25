import React, { useMemo } from 'react';
import { Clock, CheckCircle, Loader2, Terminal } from 'lucide-react';
import type { Locale } from '../i18n';
import { t } from '../i18n';
import type { AgentNode, SessionState } from '../../shared/types';
import { formatDuration } from '../utils/format';

interface HistoryTabProps {
  locale: Locale;
  activeSession: SessionState | null;
  allSessions: SessionState[];
}

interface HistoryEntry {
  sessionId: string;
  sessionProject: string;
  agentId: string;
  agentName: string;
  provider: string;
  task: string | null;
  startedAt: number;
  endedAt?: number;
  durationMs?: number;
  status: 'completed' | 'failed' | 'idle';
}

export const HistoryTab: React.FC<HistoryTabProps> = ({
  locale,
  activeSession,
  allSessions,
}) => {
  const history = useMemo<HistoryEntry[]>(() => {
    const entries: HistoryEntry[] = [];
    for (const sess of allSessions) {
      for (const [id, agent] of Object.entries(sess.agents) as [string, AgentNode][]) {
        if (agent.role === 'main') continue; // Patron geçmişe girmez
        if (
          agent.status === 'completed' ||
          agent.status === 'failed' ||
          (agent.status === 'idle' && agent.task)
        ) {
          entries.push({
            sessionId: sess.id,
            sessionProject: sess.projectName,
            agentId: id,
            agentName: agent.customName || agent.name,
            provider: agent.provider,
            task: agent.task ?? null,
            startedAt: agent.startedAt,
            endedAt: agent.endedAt,
            durationMs: agent.durationMs,
            status: agent.status === 'completed' ? 'completed' : agent.status === 'failed' ? 'failed' : 'idle',
          });
        }
      }
    }
    return entries.sort((a, b) => (b.endedAt ?? b.startedAt) - (a.endedAt ?? a.startedAt));
  }, [allSessions]);

  if (history.length === 0) {
    return (
      <div className="flex flex-col h-full w-full items-center justify-center p-8 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 mb-4">
          <Terminal className="h-8 w-8" />
        </div>
        <h3 className="text-sm font-medium text-slate-600 dark:text-slate-400">
          {locale === 'tr' ? 'Henüz geçmiş görev yok' : 'No history yet'}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">
          {locale === 'tr'
            ? 'Tamamlanan veya başarısız olan görevler burada listelenecektir.'
            : 'Completed or failed tasks will be listed here.'}
        </p>
      </div>
    );
  }

  const statusLabel = (s: HistoryEntry['status']) => {
    if (locale === 'tr') {
      return s === 'completed' ? 'Tamamlandı' : s === 'failed' ? 'Hata' : 'Beklemede';
    }
    return s === 'completed' ? 'Completed' : s === 'failed' ? 'Failed' : 'Idle';
  };

  const statusClass = (s: HistoryEntry['status']) => {
    return s === 'completed'
      ? 'text-emerald-600 dark:text-emerald-400'
      : s === 'failed'
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-slate-500 dark:text-slate-400';
  };

  return (
    <div className="flex flex-col h-full w-full border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090b10]">
      {/* Header */}
      <div className="flex shrink-0 items-center gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
        <Terminal className="h-4 w-4 text-slate-500 dark:text-slate-400" />
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
          {locale === 'tr' ? 'Görev Geçmişi' : 'Task History'}
        </span>
        <span className="ml-auto text-[10px] text-slate-400 dark:text-slate-500 font-mono">
          {history.length} {locale === 'tr' ? 'kayıt' : 'records'}
        </span>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
              <th className="px-4 py-2 text-slate-500 dark:text-slate-400 font-medium">{locale === 'tr' ? 'Proje / Oturum' : 'Project / Session'}</th>
              <th className="px-4 py-2 text-slate-500 dark:text-slate-400 font-medium">{locale === 'tr' ? 'Ajan' : 'Agent'}</th>
              <th className="px-4 py-2 text-slate-500 dark:text-slate-400 font-medium">{locale === 'tr' ? 'Görev' : 'Task'}</th>
              <th className="px-4 py-2 text-slate-500 dark:text-slate-400 font-medium">{locale === 'tr' ? 'Sağlayıcı' : 'Provider'}</th>
              <th className="px-4 py-2 text-slate-500 dark:text-slate-400 font-medium">{locale === 'tr' ? 'Süre' : 'Duration'}</th>
              <th className="px-4 py-2 text-slate-500 dark:text-slate-400 font-medium">{locale === 'tr' ? 'Durum' : 'Status'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
            {history.map((entry) => (
              <tr
                key={`${entry.sessionId}-${entry.agentId}-${entry.startedAt}`}
                className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
              >
                <td className="px-4 py-2 text-slate-600 dark:text-slate-300 truncate max-w-[120px]">
                  {entry.sessionProject}
                  <br />
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                    {entry.sessionId.slice(0, 8)}
                  </span>
                </td>
                <td className="px-4 py-2 text-slate-600 dark:text-slate-300">
                  {entry.agentName}
                </td>
                <td className="px-4 py-2 text-slate-600 dark:text-slate-300 truncate max-w-[200px]">
                  {entry.task ?? (locale === 'tr' ? 'Görev tanımlanmadı' : 'No task defined')}
                </td>
                <td className="px-4 py-2 text-slate-600 dark:text-slate-300 font-mono text-[10px]">
                  {entry.provider}
                </td>
                <td className="px-4 py-2 text-slate-600 dark:text-slate-300 font-mono text-[10px]">
                  {entry.durationMs ? formatDuration(entry.durationMs) : '—'}
                </td>
                <td className="px-4 py-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      statusClass(entry.status)
                    }`}
                  >
                    {entry.status === 'completed' ? (
                      <CheckCircle className="h-3 w-3" />
                    ) : entry.status === 'failed' ? (
                      <span className="h-3 w-3">⚠</span>
                    ) : (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    )}
                    {statusLabel(entry.status)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
