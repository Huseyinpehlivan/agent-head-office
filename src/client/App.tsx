import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bot,
  Box,
  Clock,
  Coins,
  FolderDown,
  GanttChartSquare,
  GitBranch,
  Globe,
  Play,
  Plug,
  Radio,
  RotateCcw,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { HookStatusInfo, ServerWsMessage, SessionState } from '@shared/types';
import { AgentFlowGraph, type SelectedItem } from './components/AgentFlowGraph';
import { AnalyticsCharts } from './components/AnalyticsCharts';
import { EventStream } from './components/EventStream';
import { InspectorPanel } from './components/InspectorPanel';
import { Office3DScene } from './components/Office3DScene';
import { SetupModal } from './components/SetupModal';
import { SwimlaneTimeline } from './components/SwimlaneTimeline';
import { type Locale, t } from './i18n';
import { computeClientMetrics, formatDuration, formatTokens } from './utils/format';

type ActiveTab = 'office' | 'graph' | 'timeline' | 'analytics' | 'events';

const DEFAULT_OFFICE_NAME = 'PehlivanCore';
const DEFAULT_BOSS_NAME = 'Patron Hüseyin';
const STORAGE_OFFICE_KEY = 'claude-pulse-office-name';
const STORAGE_BOSS_KEY = 'claude-pulse-boss-name';

export default function App() {
  const [sessions, setSessions] = useState<SessionState[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [hookStatus, setHookStatus] = useState<HookStatusInfo | null>(null);
  const [connected, setConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('office');
  const [selected, setSelected] = useState<SelectedItem>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [locale, setLocale] = useState<Locale>('tr');
  const [officeName, setOfficeName] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_OFFICE_KEY) || DEFAULT_OFFICE_NAME;
    } catch {
      return DEFAULT_OFFICE_NAME;
    }
  });
  const [bossName, setBossName] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_BOSS_KEY) || DEFAULT_BOSS_NAME;
    } catch {
      return DEFAULT_BOSS_NAME;
    }
  });
  const [now, setNow] = useState(() => Date.now());
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_OFFICE_KEY, officeName);
    } catch {
      // ignore storage errors
    }
  }, [officeName]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_BOSS_KEY, bossName);
    } catch {
      // ignore storage errors
    }
  }, [bossName]);

  // Live clock ticker for smooth elapsed timers while any session is running
  useEffect(() => {
    const hasActive = sessions.some((s) => s.status === 'running');
    if (!hasActive) return;
    const id = setInterval(() => setNow(Date.now()), 120);
    return () => clearInterval(id);
  }, [sessions]);

  // WebSocket live telemetry connection with auto-reconnect
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        setConnected(true);
      };

      ws.onclose = () => {
        setConnected(false);
        if (!disposed) {
          reconnectTimer = setTimeout(connect, 1800);
        }
      };

      ws.onerror = () => {
        ws?.close();
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as ServerWsMessage;
          if (msg.type === 'snapshot') {
            setSessions(msg.sessions);
            setHookStatus(msg.hookStatus);
            setActiveSessionId((prev) => prev ?? msg.sessions[0]?.id ?? null);
          } else if (msg.type === 'session_update') {
            setSessions((prev) => {
              const idx = prev.findIndex((s) => s.id === msg.session.id);
              if (idx === -1) return [msg.session, ...prev];
              const copy = [...prev];
              copy[idx] = msg.session;
              return copy.sort((a, b) => b.updatedAt - a.updatedAt);
            });
            setActiveSessionId((prev) => prev ?? msg.session.id);
          } else if (msg.type === 'cleared') {
            setSessions([]);
            setActiveSessionId(null);
            setSelected(null);
          }
        } catch {
          // ignore malformed messages
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  const rawActiveSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null,
    [sessions, activeSessionId]
  );

  // Apply customizable Boss/Main Agent name across 3D office, graphs, timeline & inspector
  const activeSession = useMemo(() => {
    if (!rawActiveSession) return null;
    const customBoss = bossName.trim() || DEFAULT_BOSS_NAME;
    const nextAgents: SessionState['agents'] = {};
    for (const [id, agent] of Object.entries(rawActiveSession.agents)) {
      nextAgents[id] = agent.role === 'main' ? { ...agent, name: customBoss } : agent;
    }
    return { ...rawActiveSession, agents: nextAgents };
  }, [rawActiveSession, bossName]);

  const metrics = useMemo(
    () => (activeSession ? computeClientMetrics(activeSession) : null),
    [activeSession]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const handleSimulate = async () => {
    try {
      const res = await fetch('/api/simulate', { method: 'POST' });
      const data = await res.json();
      if (data.sessionId) {
        setActiveSessionId(data.sessionId);
        setSelected(null);
        showToast(
          locale === 'tr'
            ? 'Canlı çoklu-ajan simülasyonu başlatıldı'
            : 'Live multi-agent simulation started'
        );
      }
    } catch {
      showToast('Server unreachable');
    }
  };

  const handleImportTranscripts = async () => {
    try {
      const res = await fetch('/api/transcripts/import', { method: 'POST' });
      const data = await res.json();
      showToast(
        locale === 'tr'
          ? `${data.filesImported ?? 0} oturum dosyası tarandı (${data.eventsImported ?? 0} olay)`
          : `Scanned ${data.filesImported ?? 0} transcript files (${data.eventsImported ?? 0} events)`
      );
    } catch {
      showToast('Failed to import transcripts');
    }
  };

  const handleClear = async () => {
    await fetch('/api/sessions/clear', { method: 'POST' });
    setSelected(null);
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#090b10] text-slate-100">
      {/* Top Navigation & Command Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-800/90 bg-[#0c1018]/95 px-4 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400/25 to-indigo-500/25 border border-cyan-500/40 shadow-lg shadow-cyan-500/10">
            <Activity className="h-5 w-5 text-cyan-300" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-tight text-white">
                {officeName.trim() || DEFAULT_OFFICE_NAME}
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                  connected
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                }`}
              >
                <Radio className={`h-2.5 w-2.5 ${connected ? 'animate-pulse' : ''}`} />
                {connected ? t(locale, 'connected') : t(locale, 'disconnected')}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">{t(locale, 'brandSubtitle')}</p>
          </div>
        </div>

        {/* Session Selector + Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeSession?.id ?? ''}
            onChange={(e) => {
              setActiveSessionId(e.target.value);
              setSelected(null);
            }}
            className="max-w-[240px] rounded-xl border border-slate-800 bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          >
            {sessions.length === 0 ? (
              <option value="">{t(locale, 'noSession')}</option>
            ) : (
              sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.status === 'running' ? '● ' : '○ '}
                  {s.projectName} ({s.id.slice(0, 10)})
                </option>
              ))
            )}
          </select>

          <button
            onClick={handleSimulate}
            className="flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition cursor-pointer shadow-lg shadow-cyan-500/15"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {t(locale, 'simulateRun')}
          </button>

          <button
            onClick={handleImportTranscripts}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition cursor-pointer"
          >
            <FolderDown className="h-3.5 w-3.5 text-indigo-400" />
            <span className="hidden sm:inline">{t(locale, 'importLogs')}</span>
          </button>

          <button
            onClick={() => setCustomizeOpen((v) => !v)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              customizeOpen
                ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-700/80 bg-slate-900 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden sm:inline">{t(locale, 'customizeOffice')}</span>
          </button>

          <button
            onClick={() => setSetupOpen(true)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              hookStatus?.installed
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
            }`}
          >
            <Plug className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t(locale, 'setupHooks')}</span>
          </button>

          {sessions.length > 0 && (
            <button
              onClick={handleClear}
              title={t(locale, 'clear')}
              className="rounded-xl border border-slate-800 bg-slate-900 p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-300 transition cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            onClick={() => setLocale((l) => (l === 'en' ? 'tr' : 'en'))}
            className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-slate-300 hover:border-slate-600 transition cursor-pointer"
            title="Switch Language (EN / TR)"
          >
            <Globe className="h-3.5 w-3.5 text-cyan-400" />
            {locale.toUpperCase()}
          </button>
        </div>
      </header>

      {/* Main Content */}
      {!activeSession || !metrics ? (
        <main className="flex flex-1 flex-col items-center justify-center bg-dot-grid p-6 text-center">
          <div className="max-w-lg rounded-3xl border border-slate-800/90 bg-[#0d111a]/95 p-8 shadow-2xl backdrop-blur-md">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/20 to-indigo-500/25 border border-cyan-500/35">
              <Sparkles className="h-7 w-7 text-cyan-300" />
            </div>
            <h2 className="text-lg font-bold text-white">{t(locale, 'emptyTitle')}</h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              {t(locale, 'emptyDesc')}
            </p>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                onClick={handleSimulate}
                className="flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                {t(locale, 'launchDemo')}
              </button>
              <button
                onClick={() => setSetupOpen(true)}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition cursor-pointer"
              >
                <Plug className="h-4 w-4 text-emerald-400" />
                {t(locale, 'configureHooks')}
              </button>
            </div>

            <button
              onClick={handleImportTranscripts}
              className="mt-3 inline-flex items-center gap-1.5 text-xs text-indigo-300 hover:text-indigo-200 transition cursor-pointer"
            >
              <FolderDown className="h-3.5 w-3.5" />
              {t(locale, 'importTranscripts')}
            </button>
          </div>
        </main>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* KPI Strip */}
          <section className="grid shrink-0 grid-cols-2 gap-2.5 border-b border-slate-800/80 bg-[#0b0e16] px-4 py-2.5 md:grid-cols-5">
            <div className="flex items-center gap-3 rounded-xl border border-slate-800/90 bg-[#0f1420] px-3 py-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  {t(locale, 'activeAgents')}
                </div>
                <div className="font-mono text-sm font-bold text-white">
                  {metrics.totalAgents}{' '}
                  <span className="text-[11px] font-normal text-cyan-300">
                    ({metrics.activeAgents} {t(locale, 'activeSuffix')})
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-slate-800/90 bg-[#0f1420] px-3 py-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300">
                <Wrench className="h-4 w-4" />
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  {t(locale, 'toolCalls')}
                </div>
                <div className="font-mono text-sm font-bold text-white">
                  {metrics.totalTools}{' '}
                  {metrics.runningTools > 0 && (
                    <span className="text-[11px] font-normal text-cyan-300">
                      ({metrics.runningTools} {t(locale, 'runningSuffix')})
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-slate-800/90 bg-[#0f1420] px-3 py-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300">
                <Clock className="h-4 w-4" />
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  {t(locale, 'avgLatency')}
                </div>
                <div className="font-mono text-sm font-bold text-white">
                  {formatDuration(metrics.avgToolDurationMs)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-slate-800/90 bg-[#0f1420] px-3 py-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  {t(locale, 'successRate')}
                </div>
                <div className="font-mono text-sm font-bold text-emerald-300">
                  {metrics.successRate}%
                </div>
              </div>
            </div>

            <div className="col-span-2 flex items-center gap-3 rounded-xl border border-slate-800/90 bg-[#0f1420] px-3 py-2 md:col-span-1">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300">
                <Coins className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-[10px] uppercase tracking-wider text-slate-400">
                  {t(locale, 'tokensCost')}
                </div>
                <div className="truncate font-mono text-sm font-bold text-white">
                  {formatTokens(metrics.totalInputTokens + metrics.totalOutputTokens)}{' '}
                  <span className="text-[11px] font-normal text-slate-400">
                    ~${metrics.estimatedCostUsd.toFixed(3)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Sub-Navigation View Tabs */}
          <div className="flex shrink-0 items-center justify-between border-b border-slate-800/80 bg-[#0c1018] px-4">
            <nav className="flex items-center gap-1 overflow-x-auto">
              {(
                [
                  { id: 'office', label: t(locale, 'tabOffice'), icon: Box },
                  { id: 'graph', label: t(locale, 'tabGraph'), icon: GitBranch },
                  { id: 'timeline', label: t(locale, 'tabTimeline'), icon: GanttChartSquare },
                  { id: 'analytics', label: t(locale, 'tabAnalytics'), icon: BarChart3 },
                  { id: 'events', label: t(locale, 'tabEvents'), icon: ScrollText },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-medium transition cursor-pointer ${
                    activeTab === id
                      ? 'border-cyan-400 text-cyan-300'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </nav>

            {activeSession.prompts[0] && (
              <div className="hidden max-w-md truncate font-mono text-[11px] text-slate-400 lg:block">
                {t(locale, 'promptPrefix')}:{' '}
                <span className="text-slate-200">{activeSession.prompts[0].text}</span>
              </div>
            )}
          </div>

          {/* Main Workspace + Inspector */}
          <div className="flex flex-1 overflow-hidden">
            <div className="flex-1 overflow-hidden">
              {activeTab === 'office' && (
                <Office3DScene
                  session={activeSession}
                  now={now}
                  selected={selected}
                  onSelect={setSelected}
                  locale={locale}
                  officeName={officeName}
                />
              )}
              {activeTab === 'graph' && (
                <AgentFlowGraph
                  session={activeSession}
                  now={now}
                  selected={selected}
                  onSelect={setSelected}
                  locale={locale}
                />
              )}
              {activeTab === 'timeline' && (
                <SwimlaneTimeline
                  session={activeSession}
                  now={now}
                  selected={selected}
                  onSelect={setSelected}
                  locale={locale}
                />
              )}
              {activeTab === 'analytics' && (
                <AnalyticsCharts
                  session={activeSession}
                  metrics={metrics}
                  now={now}
                  locale={locale}
                />
              )}
              {activeTab === 'events' && (
                <EventStream session={activeSession} locale={locale} />
              )}
            </div>

            {(activeTab === 'office' || activeTab === 'graph' || activeTab === 'timeline') && (
              <InspectorPanel
                session={activeSession}
                selected={selected}
                now={now}
                onSelect={setSelected}
                locale={locale}
              />
            )}
          </div>
        </div>
      )}

      {/* Office & Boss Name Customization Modal */}
      {customizeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0d111a] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-amber-400" />
                <h2 className="text-sm font-semibold text-white">
                  {t(locale, 'customizeOffice')}
                </h2>
              </div>
              <button
                onClick={() => {
                  setOfficeName(DEFAULT_OFFICE_NAME);
                  setBossName(DEFAULT_BOSS_NAME);
                }}
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                {t(locale, 'resetDefaults')}
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="mb-1.5 block font-medium text-slate-300">
                  {t(locale, 'officeNameLabel')}
                </label>
                <input
                  type="text"
                  maxLength={28}
                  value={officeName}
                  onChange={(e) => setOfficeName(e.target.value)}
                  placeholder={DEFAULT_OFFICE_NAME}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block font-medium text-slate-300">
                  {t(locale, 'bossNameLabel')}
                </label>
                <input
                  type="text"
                  maxLength={28}
                  value={bossName}
                  onChange={(e) => setBossName(e.target.value)}
                  placeholder={DEFAULT_BOSS_NAME}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setCustomizeOpen(false)}
                className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition cursor-pointer"
              >
                {t(locale, 'saveClose')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Setup Modal */}
      <SetupModal
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        hookStatus={hookStatus}
        onStatusChange={setHookStatus}
        onImportTranscripts={handleImportTranscripts}
        locale={locale}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed right-4 bottom-4 z-50 rounded-xl border border-cyan-500/40 bg-slate-950/95 px-4 py-2.5 text-xs font-medium text-cyan-200 shadow-2xl backdrop-blur">
          {toast}
        </div>
      )}
    </div>
  );
}
