import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bot,
  Box,
  Clock,
  Coins,
  Flag,
  FolderDown,
  GanttChartSquare,
  Gauge,
  GitBranch,
  Moon,
  Palette,
  Play,
  Plug,
  Radar,
  Radio,
  RotateCcw,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Download,
  User,
  Wrench,
} from 'lucide-react';
import type {
  DetectedAiProcess,
  HookStatusInfo,
  LiveQuotaSnapshot,
  ServerWsMessage,
  SessionState,
} from '@shared/types';
import { AgentFlowGraph, type SelectedItem } from './components/AgentFlowGraph';
import { AnalyticsCharts } from './components/AnalyticsCharts';
import { EventStream } from './components/EventStream';
import { InspectorPanel } from './components/InspectorPanel';
import { Office3DScene } from './components/Office3DScene';
import { SetupModal } from './components/SetupModal';
import { SwimlaneTimeline } from './components/SwimlaneTimeline';
import { type Locale, t } from './i18n';
import {
  BANNER_PRESETS,
  COUNTRY_FLAG_OPTIONS,
  type CountryFlagCode,
  DEFAULT_CHARACTER_ASSIGNMENTS,
  DEFAULT_OFFICE_SETTINGS,
  type CharacterAssignment,
  type CharacterType,
  type AgentRole,
  isValidHexColor,
  loadOfficeSettings,
  normalizeHex,
  type OfficeSettings,
  saveOfficeSettings,
} from './types/officeSettings';
import { computeClientMetrics, formatDuration, formatTokens } from './utils/format';

type ActiveTab = 'office' | 'graph' | 'timeline' | 'analytics' | 'events';

const ALL_SESSIONS_ID = '__ALL_LIVE__';

export default function App() {
  const [sessions, setSessions] = useState<SessionState[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>(ALL_SESSIONS_ID);
  const [hookStatus, setHookStatus] = useState<HookStatusInfo | null>(null);
  const [detectedProcesses, setDetectedProcesses] = useState<DetectedAiProcess[]>([]);
  const [liveQuota, setLiveQuota] = useState<LiveQuotaSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('office');
  const [selected, setSelected] = useState<SelectedItem>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [settings, setSettings] = useState<OfficeSettings>(() => loadOfficeSettings());
  const locale: Locale = settings.locale;
  const [hexDraft1, setHexDraft1] = useState(() => loadOfficeSettings().bannerColor1);
  const [hexDraft2, setHexDraft2] = useState(() => loadOfficeSettings().bannerColor2);
  const [charAssignments, setCharAssignments] = useState<CharacterAssignment[]>(() => [...settings.characterAssignments]);
  const [draftChar, setDraftChar] = useState<CharacterAssignment>({
    agentId: '',
    characterType: 'neutral',
    roleTitle: 'agent',
    customName: '',
  });
  const [editingAgentIndex, setEditingAgentIndex] = useState<number | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [toast, setToast] = useState<string | null>(null);

  const isLight = settings.theme === 'light';

  // Sync HTML theme class & localStorage (include character assignments)
  useEffect(() => {
    saveOfficeSettings({ ...settings, characterAssignments: charAssignments });
    document.documentElement.classList.toggle('light-theme', settings.theme === 'light');
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings, charAssignments]);

  const updateSetting = <K extends keyof OfficeSettings>(key: K, value: OfficeSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  /* Karakter & Rol Atama (Character & Role Assignment) */
  const updateCharAssignment = (index: number, field: keyof CharacterAssignment, value: string) => {
    setCharAssignments((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const removeCharAssignment = (index: number) => {
    setCharAssignments((prev) => prev.filter((_, i) => i !== index));
  };

  const addCharAssignment = () => {
    if (!draftChar.agentId.trim()) return;
    setCharAssignments((prev) => [...prev, { ...draftChar }]);
    setDraftChar({ agentId: '', characterType: 'neutral', roleTitle: 'agent', customName: '' });
  };

  const resetCharAssignments = () => {
    setCharAssignments([...DEFAULT_CHARACTER_ASSIGNMENTS]);
  };

  /* Karakter atamalarını session ajanlarına uygula (customName, task, roleTitle, characterType) */
  const applyCharAssignments = (agents: SessionState['agents']): SessionState['agents'] => {
    const result: SessionState['agents'] = {};
    for (const [id, agent] of Object.entries(agents)) {
      const assignment = charAssignments.find((a) => a.agentId === id);
      result[id] = {
        ...agent,
        ...(assignment?.customName ? { customName: assignment.customName } : {}),
        ...(assignment?.task ? { task: assignment.task } : {}),
        ...(assignment?.roleTitle ? { roleTitle: assignment.roleTitle } : {}),
        ...(assignment?.characterType ? { characterType: assignment.characterType } : {}),
      };
    }
    return result;
  };

  // Gentle 1s clock ticker while any session is running (avoids 8x/sec React re-renders)
  useEffect(() => {
    const hasActive = sessions.some((s) => s.status === 'running');
    if (!hasActive) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [sessions]);

  // WebSocket connection with auto-reconnect
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      ws = new WebSocket(wsUrl);

      ws.onopen = () => setConnected(true);
      ws.onclose = () => {
        setConnected(false);
        if (!disposed) reconnectTimer = setTimeout(connect, 1800);
      };
      ws.onerror = () => ws?.close();

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as ServerWsMessage;
          if (msg.type === 'snapshot') {
            setSessions(msg.sessions);
            setHookStatus(msg.hookStatus);
            setDetectedProcesses(msg.detectedProcesses ?? []);
            setLiveQuota(msg.liveQuota ?? null);
          } else if (msg.type === 'quota_update') {
            setLiveQuota(msg.liveQuota);
          } else if (msg.type === 'processes_update') {
            setDetectedProcesses(msg.detectedProcesses);
          } else if (msg.type === 'session_update') {
            setSessions((prev) => {
              const idx = prev.findIndex((s) => s.id === msg.session.id);
              if (idx === -1) return [msg.session, ...prev];
              const copy = [...prev];
              copy[idx] = msg.session;
              return copy.sort((a, b) => b.updatedAt - a.updatedAt);
            });
          } else if (msg.type === 'cleared') {
            setSessions([]);
            setActiveSessionId(ALL_SESSIONS_ID);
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

  // Merge all active/recent sessions (Claude + Hermes + Codex + CMD) into ONE unified 3D Office!
  const activeSession = useMemo(() => {
    if (sessions.length === 0) return null;
    const customBoss = settings.bossName.trim() || DEFAULT_OFFICE_SETTINGS.bossName;

    if (activeSessionId !== ALL_SESSIONS_ID) {
      const picked = sessions.find((s) => s.id === activeSessionId) ?? sessions[0];
      const nextAgents: SessionState['agents'] = {};
      for (const [id, agent] of Object.entries(picked.agents)) {
        nextAgents[id] = agent.role === 'main' ? { ...agent, name: customBoss } : agent;
      }
      return { ...picked, agents: applyCharAssignments(nextAgents) };
    }

    // Unified Office View: if only 1 session exists, show it directly
    if (sessions.length === 1) {
      const only = sessions[0];
      const nextAgents: SessionState['agents'] = {};
      for (const [id, agent] of Object.entries(only.agents)) {
        nextAgents[id] = agent.role === 'main' ? { ...agent, name: customBoss } : agent;
      }
      return { ...only, agents: applyCharAssignments(nextAgents) };
    }

    // Merge multiple concurrent real sessions (Claude + Hermes + Codex) into 1 unified office
    const runningSessions = sessions.filter((s) => s.status === 'running');
    const sourceList = runningSessions.length > 0 ? runningSessions : sessions.slice(0, 4);

    const unifiedMainId = 'unified:main';
    const earliest = Math.min(...sourceList.map((s) => s.startedAt));
    const latest = Math.max(...sourceList.map((s) => s.updatedAt));
    const anyRunning = sourceList.some((s) => s.status === 'running');
    const maxContextTokens = Math.max(0, ...sourceList.map((s) => s.contextTokens || 0));

    const mergedAgents: SessionState['agents'] = {
      [unifiedMainId]: {
        id: unifiedMainId,
        sessionId: ALL_SESSIONS_ID,
        parentAgentId: null,
        name: customBoss,
        agentType: 'orchestrator',
        role: 'main',
        provider: 'claude',
        status: anyRunning ? 'running' : 'completed',
        startedAt: earliest,
        endedAt: anyRunning ? undefined : latest,
        toolIds: [],
        tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      },
    };
    const mergedTools: SessionState['tools'] = {};
    const mergedPrompts: SessionState['prompts'] = [];
    const mergedEvents: SessionState['events'] = [];

    for (const sess of sourceList) {
      mergedPrompts.push(...sess.prompts);
      mergedEvents.push(...sess.events);
      for (const [tid, tool] of Object.entries(sess.tools)) {
        mergedTools[tid] = tool;
      }

      const sessAgents = Object.values(sess.agents);
      const hasSubagents = sessAgents.some((a) => a.role === 'subagent');

      for (const agent of sessAgents) {
        if (agent.role === 'main') {
          // Accumulate tokens into Patron Hüseyin
          mergedAgents[unifiedMainId].tokens.input += agent.tokens.input;
          mergedAgents[unifiedMainId].tokens.output += agent.tokens.output;
          mergedAgents[unifiedMainId].tokens.cacheRead += agent.tokens.cacheRead;
          mergedAgents[unifiedMainId].tokens.cacheWrite += agent.tokens.cacheWrite;

          // If this session has no subagents (e.g. standalone Claude/Codex/Hermes CLI session),
          // give it its own desk in the unified office so all panels appear side-by-side!
          if (!hasSubagents && sess.id !== 'pc-live-cmd') {
            const deskAgentId = `${sess.id}:panel`;
            mergedAgents[deskAgentId] = {
              ...agent,
              id: deskAgentId,
              role: 'subagent',
              parentAgentId: unifiedMainId,
              name: `${sess.projectName}`,
            };
          } else {
            mergedAgents[unifiedMainId].toolIds.push(...agent.toolIds);
          }
        } else {
          mergedAgents[agent.id] = {
            ...agent,
            parentAgentId: unifiedMainId,
          };
        }
      }
    }

    mergedEvents.sort((a, b) => a.timestamp - b.timestamp);

    return {
      id: ALL_SESSIONS_ID,
      projectName: locale === 'tr' ? 'Tüm Aktif AI Ofisi' : 'All Active AI Office',
      source: 'hook',
      provider: 'claude',
      status: anyRunning ? 'running' : 'completed',
      startedAt: earliest,
      updatedAt: latest,
      endedAt: anyRunning ? undefined : latest,
      contextTokens: maxContextTokens,
      prompts: mergedPrompts,
      agents: applyCharAssignments(mergedAgents),
      tools: mergedTools,
      events: mergedEvents.slice(-1200),
    } satisfies SessionState;
  }, [sessions, activeSessionId, settings.bossName, locale, charAssignments]);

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
            ? 'Canlı 3D çoklu-ajan ofis simülasyonu başlatıldı'
            : 'Live 3D multi-agent simulation started'
        );
      }
    } catch {
      showToast('Sunucuya bağlanılamadı');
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
      showToast('Oturum dosyaları içe aktarılamadı');
    }
  };

  const handleDownloadSessions = async () => {
    try {
      const res = await fetch('/api/sessions/export');
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `claude-pulse-export-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(
        locale === 'tr'
          ? 'Oturumlar dışa aktarıldı (JSON)'
          : 'Sessions exported (JSON)'
      );
    } catch {
      showToast(
        locale === 'tr'
          ? 'Oturumlar dışa aktarılamadı'
          : 'Failed to export sessions'
      );
    }
  };

  const handleScanProcesses = async () => {
    try {
      const res = await fetch('/api/processes/scan', { method: 'POST' });
      const data = await res.json();
      const procs = (data.processes ?? []) as DetectedAiProcess[];
      setDetectedProcesses(procs);
      const activeCount = procs.filter((p) => p.active).length;
      showToast(
        locale === 'tr'
          ? activeCount > 0
            ? `CMD / PC tarandı: ${activeCount} aktif AI süreci ofise eklendi!`
            : 'CMD / PC tarandı: Şu an çalışan Claude, Codex, Hermes veya Gemini süreci bulunamadı.'
          : activeCount > 0
            ? `Scanned PC/CMD: ${activeCount} active AI process(es) joined the office!`
            : 'Scanned PC/CMD: No active Claude, Codex, Hermes, or Gemini processes found.'
      );
    } catch {
      showToast('Tarama başarısız');
    }
  };

  const handleClear = async () => {
    await fetch('/api/sessions/clear', { method: 'POST' });
    setSelected(null);
  };

  const handleHexInput = (which: 1 | 2, value: string) => {
    if (which === 1) {
      setHexDraft1(value);
      if (isValidHexColor(value)) {
        updateSetting('bannerColor1', normalizeHex(value, settings.bannerColor1));
      }
    } else {
      setHexDraft2(value);
      if (isValidHexColor(value)) {
        updateSetting('bannerColor2', normalizeHex(value, settings.bannerColor2));
      }
    }
  };

  const applyPreset = (c1: string, c2: string) => {
    setHexDraft1(c1);
    setHexDraft2(c2);
    setSettings((prev) => ({ ...prev, bannerColor1: c1, bannerColor2: c2 }));
  };

  return (
    <div
      className={`theme-shell flex h-screen w-screen flex-col overflow-hidden transition-colors ${
        isLight ? 'bg-slate-100 text-slate-900' : 'bg-[#090b10] text-slate-100'
      }`}
    >
      {/* Top Command Bar */}
      <header
        className={`flex shrink-0 flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5 backdrop-blur-md transition-colors ${
          isLight
            ? 'border-slate-200 bg-white/95'
            : 'border-slate-800/90 bg-[#0c1018]/95'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-xl border shadow-sm ${
              isLight
                ? 'bg-gradient-to-br from-sky-50 to-indigo-100 border-sky-200'
                : 'bg-gradient-to-br from-cyan-400/25 to-indigo-500/25 border-cyan-500/40'
            }`}
          >
            <Activity className={`h-5 w-5 ${isLight ? 'text-sky-600' : 'text-cyan-300'}`} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1
                className={`text-sm font-bold tracking-tight ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {settings.officeName.trim() || DEFAULT_OFFICE_SETTINGS.officeName}
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                  connected
                    ? isLight
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                      : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : isLight
                      ? 'border-rose-300 bg-rose-50 text-rose-700'
                      : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                }`}
              >
                <Radio className={`h-2.5 w-2.5 ${connected ? 'animate-pulse' : ''}`} />
                {connected ? t(locale, 'connected') : t(locale, 'disconnected')}
              </span>
            </div>
            <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {t(locale, 'brandSubtitle')}
            </p>
          </div>
        </div>

        {/* Session & Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeSessionId}
            onChange={(e) => {
              setActiveSessionId(e.target.value);
              setSelected(null);
            }}
            className={`max-w-[240px] rounded-xl border px-3 py-1.5 font-mono text-xs focus:outline-none ${
              isLight
                ? 'border-slate-300 bg-slate-50 text-slate-800 focus:border-sky-500'
                : 'border-slate-800 bg-slate-950 text-slate-200 focus:border-cyan-500'
            }`}
          >
            {sessions.length === 0 ? (
              <option value={ALL_SESSIONS_ID}>{t(locale, 'noSession')}</option>
            ) : (
              <>
                <option value={ALL_SESSIONS_ID}>
                  🏢 {locale === 'tr' ? `Tüm Ofis (${sessions.length} oturum)` : `All Office (${sessions.length} sessions)`}
                </option>
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.status === 'running' ? '● ' : '○ '}
                    [{s.provider.toUpperCase()}] {s.projectName} ({s.id.slice(0, 8)})
                  </option>
                ))}
              </>
            )}
          </select>

          <button
            onClick={handleSimulate}
            className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer shadow-sm ${
              isLight
                ? 'bg-sky-600 text-white hover:bg-sky-500'
                : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
            }`}
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {t(locale, 'simulateRun')}
          </button>

          <button
            onClick={handleScanProcesses}
            title={
              locale === 'tr'
                ? 'Bilgisayarda ve CMD içinde çalışan Claude, Codex, Hermes, Gemini süreçlerini anında tara'
                : 'Scan PC & CMD for running Claude, Codex, Hermes, and Gemini processes'
            }
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              detectedProcesses.some((p) => p.active)
                ? isLight
                  ? 'border-emerald-400 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : isLight
                  ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  : 'border-slate-700/80 bg-slate-900 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Radar
              className={`h-3.5 w-3.5 ${
                detectedProcesses.some((p) => p.active)
                  ? 'text-emerald-400 animate-spin'
                  : 'text-cyan-400'
              }`}
            />
            <span className="hidden md:inline">
              {locale === 'tr' ? 'CMD AI Tara' : 'Scan CMD AI'}
            </span>
            {detectedProcesses.filter((p) => p.active).length > 0 && (
              <span className="rounded-full bg-emerald-500 px-1.5 py-0.2 font-mono text-[10px] font-bold text-slate-950">
                {detectedProcesses.filter((p) => p.active).length}
              </span>
            )}
          </button>

          <button
            onClick={handleImportTranscripts}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              isLight
                ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                : 'border-slate-700/80 bg-slate-900 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <FolderDown className="h-3.5 w-3.5 text-indigo-500" />
            <span className="hidden md:inline">{t(locale, 'importLogs')}</span>
          </button>

          <button
            onClick={handleDownloadSessions}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer shadow-sm ${
              isLight
                ? 'border-emerald-400 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden md:inline">
              {locale === 'tr' ? 'Oturumları İndir' : 'Export Sessions'}
            </span>
          </button>

          <button
            onClick={() => setCustomizeOpen((v) => !v)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              customizeOpen
                ? isLight
                  ? 'border-sky-500 bg-sky-50 text-sky-700'
                  : 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                : isLight
                  ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  : 'border-slate-700/80 bg-slate-900 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-amber-500" />
            <span className="hidden sm:inline">{t(locale, 'customizeOffice')}</span>
          </button>

          <button
            onClick={() => setSetupOpen(true)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              hookStatus?.installed
                ? isLight
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                : isLight
                  ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
            }`}
          >
            <Plug className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t(locale, 'setupHooks')}</span>
          </button>

          {sessions.length > 0 && (
            <button
              onClick={handleClear}
              title={t(locale, 'clear')}
              className={`rounded-xl border p-1.5 transition cursor-pointer ${
                isLight
                  ? 'border-slate-300 bg-white text-slate-500 hover:border-rose-300 hover:text-rose-600'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-rose-500/40 hover:text-rose-300'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Theme Toggle (Light / Dark) */}
          <button
            onClick={() => updateSetting('theme', isLight ? 'dark' : 'light')}
            title={isLight ? t(locale, 'themeDark') : t(locale, 'themeLight')}
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              isLight
                ? 'border-slate-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
                : 'border-slate-800 bg-slate-950 text-cyan-300 hover:border-slate-600'
            }`}
          >
            {isLight ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span className="hidden lg:inline">
              {isLight ? t(locale, 'themeLight') : t(locale, 'themeDark')}
            </span>
          </button>

          {/* Language Mode Switcher with Symbols (TR default | EN) */}
          <div
            className={`flex items-center rounded-xl border p-0.5 ${
              isLight ? 'border-slate-300 bg-slate-100' : 'border-slate-800 bg-slate-950'
            }`}
            title="Dil Modu / Language Mode (TR / EN)"
          >
            <button
              onClick={() => updateSetting('locale', 'tr')}
              className={`flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[11px] font-bold transition cursor-pointer ${
                locale === 'tr'
                  ? isLight
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'bg-cyan-500/20 text-cyan-300'
                  : isLight
                    ? 'text-slate-500 hover:text-slate-800'
                    : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              <span aria-hidden="true">🇹🇷</span>
              TR
            </button>
            <button
              onClick={() => updateSetting('locale', 'en')}
              className={`flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[11px] font-bold transition cursor-pointer ${
                locale === 'en'
                  ? isLight
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'bg-cyan-500/20 text-cyan-300'
                  : isLight
                    ? 'text-slate-500 hover:text-slate-800'
                    : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              <span aria-hidden="true">🇬🇧</span>
              EN
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      {!activeSession || !metrics ? (
        <main
          className={`flex flex-1 flex-col items-center justify-center bg-dot-grid p-6 text-center ${
            isLight ? 'bg-slate-100' : 'bg-[#090b10]'
          }`}
        >
          <div
            className={`max-w-lg rounded-3xl border p-8 shadow-2xl backdrop-blur-md ${
              isLight
                ? 'border-slate-200 bg-white/95'
                : 'border-slate-800/90 bg-[#0d111a]/95'
            }`}
          >
            <div
              className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border ${
                isLight
                  ? 'bg-gradient-to-br from-sky-100 to-indigo-100 border-sky-200'
                  : 'bg-gradient-to-br from-cyan-500/20 to-indigo-500/25 border-cyan-500/35'
              }`}
            >
              <Sparkles className={`h-7 w-7 ${isLight ? 'text-sky-600' : 'text-cyan-300'}`} />
            </div>
            <h2 className={`text-lg font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {t(locale, 'emptyTitle')}
            </h2>
            <p
              className={`mt-2 text-xs leading-relaxed ${
                isLight ? 'text-slate-600' : 'text-slate-400'
              }`}
            >
              {t(locale, 'emptyDesc')}
            </p>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                onClick={handleSimulate}
                className={`flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold transition cursor-pointer ${
                  isLight
                    ? 'bg-sky-600 text-white hover:bg-sky-500'
                    : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                }`}
              >
                <Play className="h-4 w-4 fill-current" />
                {t(locale, 'launchDemo')}
              </button>
              <button
                onClick={() => setSetupOpen(true)}
                className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium transition cursor-pointer ${
                  isLight
                    ? 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Plug className="h-4 w-4 text-emerald-500" />
                {t(locale, 'configureHooks')}
              </button>
            </div>

            <button
              onClick={handleImportTranscripts}
              className={`mt-3 inline-flex items-center gap-1.5 text-xs transition cursor-pointer ${
                isLight
                  ? 'text-indigo-600 hover:text-indigo-500'
                  : 'text-indigo-300 hover:text-indigo-200'
              }`}
            >
              <FolderDown className="h-3.5 w-3.5" />
              {t(locale, 'importTranscripts')}
            </button>
          </div>
        </main>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* KPI Summary Strip */}
          <section
            className={`grid shrink-0 grid-cols-2 gap-2.5 border-b px-4 py-2.5 md:grid-cols-5 ${
              isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800/80 bg-[#0b0e16]'
            }`}
          >
            {[
              {
                icon: Bot,
                iconCls: isLight
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-emerald-500/15 text-emerald-300',
                label: t(locale, 'activeAgents'),
                value: `${metrics.totalAgents}`,
                sub: `(${metrics.activeAgents} ${t(locale, 'activeSuffix')})`,
              },
              {
                icon: Wrench,
                iconCls: isLight ? 'bg-sky-100 text-sky-700' : 'bg-cyan-500/15 text-cyan-300',
                label: t(locale, 'toolCalls'),
                value: `${metrics.totalTools}`,
                sub:
                  metrics.runningTools > 0
                    ? `(${metrics.runningTools} ${t(locale, 'runningSuffix')})`
                    : '',
              },
              {
                icon: Clock,
                iconCls: isLight ? 'bg-amber-100 text-amber-700' : 'bg-amber-500/15 text-amber-300',
                label: t(locale, 'avgLatency'),
                value: formatDuration(metrics.avgToolDurationMs),
                sub: '',
              },
              {
                icon: ShieldCheck,
                iconCls: isLight
                  ? 'bg-indigo-100 text-indigo-700'
                  : 'bg-indigo-500/15 text-indigo-300',
                label: t(locale, 'successRate'),
                value: `${metrics.successRate}%`,
                sub: '',
                emeraldVal: true,
              },
              {
                icon: Coins,
                iconCls: isLight
                  ? 'bg-violet-100 text-violet-700'
                  : 'bg-violet-500/15 text-violet-300',
                label: t(locale, 'tokensCost'),
                value: formatTokens(metrics.totalInputTokens + metrics.totalOutputTokens),
                sub: `~$${metrics.estimatedCostUsd.toFixed(3)}`,
                span2: true,
              },
            ].map((kpi, idx) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={idx}
                  className={`${kpi.span2 ? 'col-span-2 md:col-span-1' : ''} flex items-center gap-3 rounded-xl border px-3 py-2 ${
                    isLight
                      ? 'border-slate-200 bg-white shadow-2xs'
                      : 'border-slate-800/90 bg-[#0f1420]'
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${kpi.iconCls}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div
                      className={`truncate text-[10px] uppercase tracking-wider ${
                        isLight ? 'text-slate-500' : 'text-slate-400'
                      }`}
                    >
                      {kpi.label}
                    </div>
                    <div
                      className={`truncate font-mono text-sm font-bold ${
                        kpi.emeraldVal
                          ? isLight
                            ? 'text-emerald-600'
                            : 'text-emerald-300'
                          : isLight
                            ? 'text-slate-900'
                            : 'text-white'
                      }`}
                    >
                      {kpi.value}{' '}
                      {kpi.sub && (
                        <span
                          className={`text-[11px] font-normal ${
                            isLight ? 'text-sky-600' : 'text-cyan-300'
                          }`}
                        >
                          {kpi.sub}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </section>

          {/* View Tabs */}
          <div
            className={`flex shrink-0 items-center justify-between border-b px-4 ${
              isLight ? 'border-slate-200 bg-white' : 'border-slate-800/80 bg-[#0c1018]'
            }`}
          >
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
                      ? isLight
                        ? 'border-sky-600 text-sky-700'
                        : 'border-cyan-400 text-cyan-300'
                      : isLight
                        ? 'border-transparent text-slate-500 hover:text-slate-900'
                        : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </nav>

            {activeSession.prompts[0] && (
              <div
                className={`hidden max-w-md truncate font-mono text-[11px] lg:block ${
                  isLight ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                {t(locale, 'promptPrefix')}:{' '}
                <span className={isLight ? 'text-slate-800' : 'text-slate-200'}>
                  {activeSession.prompts[0].text}
                </span>
              </div>
            )}
          </div>

          {/* Workspace + Inspector */}
          <div className="theme-surface flex flex-1 overflow-hidden">
            <div className="flex-1 overflow-hidden">
              {activeTab === 'office' && (
                <Office3DScene
                  session={activeSession}
                  allSessions={sessions}
                  liveQuota={liveQuota}
                  now={now}
                  selected={selected}
                  onSelect={setSelected}
                  locale={locale}
                  settings={settings}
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

      {/* Office Customization Modal: Name, Boss, Country Flag, Dual-Color Banner (HEX), Theme */}
      {customizeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div
            className={`max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border p-5 shadow-2xl ${
              isLight
                ? 'border-slate-200 bg-white text-slate-900'
                : 'border-slate-800 bg-[#0d111a] text-slate-100'
            }`}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-amber-500" />
                <h2 className="text-sm font-semibold">{t(locale, 'customizeOffice')}</h2>
              </div>
              <button
                onClick={() => {
                  setSettings({ ...DEFAULT_OFFICE_SETTINGS });
                  setHexDraft1(DEFAULT_OFFICE_SETTINGS.bannerColor1);
                  setHexDraft2(DEFAULT_OFFICE_SETTINGS.bannerColor2);
                }}
                className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] transition cursor-pointer ${
                  isLight
                    ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                <RotateCcw className="h-3 w-3" />
                {t(locale, 'resetDefaults')}
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Office & Boss Names */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block font-medium opacity-80">
                    {t(locale, 'officeNameLabel')}
                  </label>
                  <input
                    type="text"
                    maxLength={28}
                    value={settings.officeName}
                    onChange={(e) => updateSetting('officeName', e.target.value)}
                    placeholder={DEFAULT_OFFICE_SETTINGS.officeName}
                    className={`w-full rounded-xl border px-3 py-2 font-mono text-xs focus:outline-none ${
                      isLight
                        ? 'border-slate-300 bg-slate-50 text-slate-900 focus:border-sky-500'
                        : 'border-slate-700 bg-slate-950 text-white focus:border-cyan-400'
                    }`}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block font-medium opacity-80">
                    {t(locale, 'bossNameLabel')}
                  </label>
                  <input
                    type="text"
                    maxLength={28}
                    value={settings.bossName}
                    onChange={(e) => updateSetting('bossName', e.target.value)}
                    placeholder={DEFAULT_OFFICE_SETTINGS.bossName}
                    className={`w-full rounded-xl border px-3 py-2 font-mono text-xs focus:outline-none ${
                      isLight
                        ? 'border-slate-300 bg-slate-50 text-slate-900 focus:border-sky-500'
                        : 'border-slate-700 bg-slate-950 text-white focus:border-cyan-400'
                    }`}
                  />
                </div>
              </div>

              {/* Country Wall Flag Selector */}
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 font-medium opacity-80">
                  <Flag className="h-3.5 w-3.5 text-rose-500" />
                  {t(locale, 'countryFlagLabel')}
                </label>
                <select
                  value={settings.countryFlag}
                  onChange={(e) =>
                    updateSetting('countryFlag', e.target.value as CountryFlagCode)
                  }
                  className={`w-full rounded-xl border px-3 py-2 text-xs focus:outline-none ${
                    isLight
                      ? 'border-slate-300 bg-slate-50 text-slate-900 focus:border-sky-500'
                      : 'border-slate-700 bg-slate-950 text-white focus:border-cyan-400'
                  }`}
                >
                  {COUNTRY_FLAG_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {locale === 'tr' ? opt.labelTr : opt.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              {/* Dual-Color Wall Flag with Color Picker & HEX Input */}
              <div
                className={`rounded-xl border p-3.5 ${
                  isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/70'
                }`}
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <label className="flex items-center gap-1.5 font-medium opacity-90">
                    <Palette className="h-3.5 w-3.5 text-amber-500" />
                    {t(locale, 'twoColorFlagLabel')}
                  </label>
                  {/* Live mini flag preview */}
                  <div
                    className="h-6 w-12 overflow-hidden rounded border border-slate-500/40 shadow-sm"
                    style={{
                      background: `linear-gradient(125deg, ${settings.bannerColor1} 0%, ${settings.bannerColor1} 50%, ${settings.bannerColor2} 50%, ${settings.bannerColor2} 100%)`,
                    }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="mb-1 block text-[11px] opacity-70">
                      {t(locale, 'color1Label')}
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.bannerColor1}
                        onChange={(e) => {
                          const v = e.target.value.toUpperCase();
                          setHexDraft1(v);
                          updateSetting('bannerColor1', v);
                        }}
                        className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border border-slate-400/40 bg-transparent p-0.5"
                      />
                      <input
                        type="text"
                        maxLength={7}
                        value={hexDraft1}
                        onChange={(e) => handleHexInput(1, e.target.value)}
                        placeholder="#FDB912"
                        className={`w-full rounded-lg border px-2.5 py-2 font-mono text-xs uppercase focus:outline-none ${
                          isLight
                            ? 'border-slate-300 bg-white text-slate-900 focus:border-sky-500'
                            : 'border-slate-700 bg-slate-900 text-white focus:border-cyan-400'
                        }`}
                      />
                    </div>
                  </div>

                  <div>
                    <span className="mb-1 block text-[11px] opacity-70">
                      {t(locale, 'color2Label')}
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.bannerColor2}
                        onChange={(e) => {
                          const v = e.target.value.toUpperCase();
                          setHexDraft2(v);
                          updateSetting('bannerColor2', v);
                        }}
                        className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border border-slate-400/40 bg-transparent p-0.5"
                      />
                      <input
                        type="text"
                        maxLength={7}
                        value={hexDraft2}
                        onChange={(e) => handleHexInput(2, e.target.value)}
                        placeholder="#A90432"
                        className={`w-full rounded-lg border px-2.5 py-2 font-mono text-xs uppercase focus:outline-none ${
                          isLight
                            ? 'border-slate-300 bg-white text-slate-900 focus:border-sky-500'
                            : 'border-slate-700 bg-slate-900 text-white focus:border-cyan-400'
                        }`}
                      />
                    </div>
                  </div>
                </div>

                {/* Quick 2-Color Presets */}
                <div className="mt-3">
                  <span className="mb-1.5 block text-[10px] uppercase tracking-wider opacity-60">
                    {t(locale, 'quickPresets')}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {BANNER_PRESETS.map((p) => (
                      <button
                        key={p.nameTr}
                        onClick={() => applyPreset(p.c1, p.c2)}
                        className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] transition cursor-pointer ${
                          isLight
                            ? 'border-slate-300 bg-white text-slate-700 hover:border-sky-400'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-400'
                        }`}
                      >
                        <span
                          className="h-3 w-5 rounded-xs border border-black/20"
                          style={{
                            background: `linear-gradient(125deg, ${p.c1} 50%, ${p.c2} 50%)`,
                          }}
                        />
                        {locale === 'tr' ? p.nameTr : p.nameEn}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Quota & Context Limits */}
              <div
                className={`rounded-xl border p-3.5 ${
                  isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/70'
                }`}
              >
                <div className="mb-2.5 flex items-center gap-1.5 font-medium opacity-90">
                  <Gauge className="h-3.5 w-3.5 text-cyan-500" />
                  {t(locale, 'quotaSettingsTitle')}
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[10px] opacity-70">
                      {t(locale, 'hourlyLimitLabel')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={settings.hourlyLimitUsd}
                      onChange={(e) =>
                        updateSetting('hourlyLimitUsd', Math.max(0.5, Number(e.target.value) || 5))
                      }
                      className={`w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs focus:outline-none ${
                        isLight
                          ? 'border-slate-300 bg-white text-slate-900 focus:border-sky-500'
                          : 'border-slate-700 bg-slate-900 text-white focus:border-cyan-400'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] opacity-70">
                      {t(locale, 'weeklyLimitLabel')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      step={5}
                      value={settings.weeklyLimitUsd}
                      onChange={(e) =>
                        updateSetting('weeklyLimitUsd', Math.max(1, Number(e.target.value) || 40))
                      }
                      className={`w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs focus:outline-none ${
                        isLight
                          ? 'border-slate-300 bg-white text-slate-900 focus:border-sky-500'
                          : 'border-slate-700 bg-slate-900 text-white focus:border-cyan-400'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] opacity-70">
                      {t(locale, 'contextLimitLabel')}
                    </label>
                    <select
                      value={settings.contextLimitTokens}
                      onChange={(e) =>
                        updateSetting('contextLimitTokens', Number(e.target.value))
                      }
                      className={`w-full rounded-lg border px-2 py-1.5 font-mono text-xs focus:outline-none ${
                        isLight
                          ? 'border-slate-300 bg-white text-slate-900 focus:border-sky-500'
                          : 'border-slate-700 bg-slate-900 text-white focus:border-cyan-400'
                      }`}
                    >
                      <option value={200000}>200K</option>
                      <option value={500000}>500K</option>
                      <option value={1000000}>1M</option>
                    </select>
                  </div>
                </div>
                </div>

                {/* Karakter & Rol Atama (Character & Role Assignment) */}
                <div
                className={`rounded-xl border p-3.5 ${
                  isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/70'
                }`}
                >
                <div className="mb-2.5 flex items-center gap-1.5 font-medium opacity-90">
                  <User className="h-3.5 w-3.5 text-cyan-500" />
                  {t(locale, 'charPanelTitle')}
                </div>
                <p className="mb-2 text-[10px] text-slate-400">{t(locale, 'charPanelDesc')}</p>

                {/* Existing assignments */}
                <div className="space-y-2 mb-3">
                  {charAssignments.map((ca, i) => (
                    <div
                      key={ca.agentId || i}
                      className="flex flex-wrap sm:flex-row sm:items-center gap-2 rounded-lg border border-slate-700/50 bg-slate-900/40 p-2"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full sm:w-auto">
                        <label className="text-[10px] font-medium text-slate-300 shrink-0">
                          {t(locale, 'assignToAgent')}
                        </label>
                        {editingAgentIndex === i ? (
                          <input
                            type="text"
                            maxLength={24}
                            value={nameDraft}
                            onChange={(e) => setNameDraft(e.target.value)}
                            onBlur={() => {
                              if (nameDraft.trim()) {
                                setCharAssignments((prev) => {
                                  const next = [...prev];
                                  next[i] = { ...next[i], agentId: nameDraft.trim() };
                                  return next;
                                });
                              }
                              setEditingAgentIndex(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                (e.target as HTMLInputElement).blur();
                              } else if (e.key === 'Escape') {
                                setEditingAgentIndex(null);
                              }
                            }}
                            autoFocus
                            className="w-full sm:w-28 rounded border px-2 py-1 font-mono text-xs text-white bg-slate-950 border-cyan-400 focus:border-cyan-400 focus:outline-none"
                          />
                        ) : (
                          <button
                            onClick={() => {
                              setNameDraft(ca.agentId);
                              setEditingAgentIndex(i);
                            }}
                            className="flex items-center gap-1 w-full sm:w-28 rounded border px-2 py-1 font-mono text-xs text-cyan-300 bg-slate-900 border-slate-600 hover:border-cyan-400 hover:bg-slate-800 transition cursor-pointer"
                            title="İsme tıklayarak düzenleyin"
                          >
                            <span className="truncate">{ca.agentId}</span>
                            <span className="text-[8px] opacity-50">✎</span>
                          </button>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full sm:w-auto mt-1 sm:mt-0">
                        <label className="text-[10px] font-medium text-slate-300 shrink-0">
                          {t(locale, 'customNameLabel')}
                        </label>
                        <input
                          type="text"
                          maxLength={24}
                          value={ca.customName ?? ''}
                          onChange={(e) => updateCharAssignment(i, 'customName', e.target.value)}
                          placeholder={t(locale, 'customNameLabel')}
                          className="w-full sm:w-40 rounded border px-2 py-1 font-mono text-xs text-white bg-slate-950 border-slate-600 focus:border-cyan-400 focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full sm:w-auto mt-1 sm:mt-0">
                        <label className="text-[10px] font-medium text-slate-300 shrink-0">
                          {t(locale, 'charLabel')}
                        </label>
                        <select
                          value={ca.characterType}
                          onChange={(e) => updateCharAssignment(i, 'characterType', e.target.value)}
                          className="w-full sm:w-24 rounded border px-2 py-1 font-mono text-xs text-white bg-slate-950 border-slate-600 focus:border-cyan-400 focus:outline-none"
                        >
                          <option value="male">{t(locale, 'charMale')}</option>
                          <option value="female">{t(locale, 'charFemale')}</option>
                          <option value="neutral">{t(locale, 'charNeutral')}</option>
                        </select>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full sm:w-auto mt-1 sm:mt-0">
                        <label className="text-[10px] font-medium text-slate-300 shrink-0">
                          {t(locale, 'roleLabel')}
                        </label>
                        <select
                          value={ca.roleTitle}
                          onChange={(e) => updateCharAssignment(i, 'roleTitle', e.target.value)}
                          className="w-full sm:w-28 rounded border px-2 py-1 font-mono text-xs text-white bg-slate-950 border-slate-600 focus:border-cyan-400 focus:outline-none"
                        >
                          <option value="director">{t(locale, 'roleDirector')}</option>
                          <option value="generalManager">{t(locale, 'roleGeneralManager')}</option>
                          <option value="manager">{t(locale, 'roleManager')}</option>
                          <option value="agent">{t(locale, 'roleAgent')}</option>
                          <option value="subagent">{t(locale, 'roleSubagent')}</option>
                        </select>
                      </div>

                      {/* Görev / Task alanı */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full sm:w-auto mt-1 sm:mt-0">
                        <label className="text-[10px] font-medium text-slate-300 shrink-0">
                          {t(locale, 'taskLabel')}
                        </label>
                        <input
                          type="text"
                          maxLength={48}
                          value={ca.task ?? ''}
                          onChange={(e) => updateCharAssignment(i, 'task', e.target.value)}
                          placeholder={t(locale, 'taskPlaceholder')}
                          className="w-full sm:w-44 rounded border px-2 py-1 font-mono text-xs text-white bg-slate-950 border-slate-600 focus:border-cyan-400 focus:outline-none"
                        />
                      </div>

                      <button
                        onClick={() => removeCharAssignment(i)}
                        className="mt-1.5 sm:mt-0 self-start sm:self-center rounded-lg border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-[10px] text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
                      >
                        🗑️
                      </button>
                    </div>
                  ))}
                </div>

                {/* Add new agent */}
                <div className="flex flex-col sm:flex-row gap-2 items-end">
                  <input
                    type="text"
                    maxLength={24}
                    value={draftChar.agentId}
                    onChange={(e) => setDraftChar({ ...draftChar, agentId: e.target.value })}
                    placeholder="yeni ajan kimliği (örn. claude-aws-2)"
                    className="flex-1 rounded border border-slate-600 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <button
                    onClick={addCharAssignment}
                    disabled={!draftChar.agentId.trim()}
                    className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-40 transition cursor-pointer"
                  >
                    Ajan Ekle
                  </button>
                </div>

                <button
                  onClick={resetCharAssignments}
                  className="mt-2 w-full rounded-lg border border-slate-600 bg-slate-900/50 px-3 py-1 text-[10px] font-medium text-slate-400 hover:bg-slate-800 transition cursor-pointer"
                >
                  {t(locale, 'resetChars')}
                </button>
                </div>

                {/* Theme Toggle inside modal too */}
              <div className="flex items-center justify-between pt-1">
                <span className="font-medium opacity-80">{t(locale, 'themeLabel')}</span>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => updateSetting('theme', 'light')}
                    className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                      isLight
                        ? 'border-sky-500 bg-sky-50 text-sky-700'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5" />
                    {t(locale, 'themeLight')}
                  </button>
                  <button
                    onClick={() => updateSetting('theme', 'dark')}
                    className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                      !isLight
                        ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                        : 'border-slate-300 bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5" />
                    {t(locale, 'themeDark')}
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setCustomizeOpen(false)}
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                  isLight
                    ? 'bg-sky-600 text-white hover:bg-sky-500'
                    : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                }`}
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
        detectedProcesses={detectedProcesses}
        onStatusChange={setHookStatus}
        onImportTranscripts={handleImportTranscripts}
        onScanProcesses={handleScanProcesses}
        locale={locale}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed right-4 bottom-4 z-50 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-2xl backdrop-blur ${
            isLight
              ? 'border-sky-300 bg-white/95 text-sky-800'
              : 'border-cyan-500/40 bg-slate-950/95 text-cyan-200'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
