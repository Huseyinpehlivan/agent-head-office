import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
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
  Palette as PaletteIcon,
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
  LayoutGrid,
  Building2,
  Monitor,
  X,
  Wallet,
  ChevronDown,
} from 'lucide-react';
import type {
  AgentNode,
  DetectedAiProcess,
  HookStatusInfo,
  LiveQuotaSnapshot,
  ServerWsMessage,
  SessionState,
} from '@shared/types';
import type { SelectedItem } from './components/AgentFlowGraph';
import { EventStream } from './components/EventStream';
import { HistoryTab } from './components/HistoryTab';
import { InspectorPanel } from './components/InspectorPanel';
import { SetupModal } from './components/SetupModal';
import { UpdateBanner } from './components/UpdateBanner';

const Office3DScene = lazy(() =>
  import('./components/Office3DScene').then((m) => ({ default: m.Office3DScene }))
);
const Office2DScene = lazy(() =>
  import('./components/Office2DScene').then((m) => ({ default: m.Office2DScene }))
);
const AgentFlowGraph = lazy(() =>
  import('./components/AgentFlowGraph').then((m) => ({ default: m.AgentFlowGraph }))
);
const SwimlaneTimeline = lazy(() =>
  import('./components/SwimlaneTimeline').then((m) => ({ default: m.SwimlaneTimeline }))
);
const AnalyticsCharts = lazy(() =>
  import('./components/AnalyticsCharts').then((m) => ({ default: m.AnalyticsCharts }))
);
const TerminalTab = lazy(() =>
  import('./components/TerminalTab').then((m) => ({ default: m.TerminalTab }))
);
import { type Locale, t } from './i18n';
import {
  BANNER_PRESETS,
  COUNTRY_FLAG_OPTIONS,
  type CountryFlagCode,
  DEFAULT_CHARACTER_ASSIGNMENTS,
  DEFAULT_OFFICE_SETTINGS,
  type CharacterAssignment,
  type CharacterType,
  type CharacterStyle,
  type AgentRole,
  isValidHexColor,
  loadOfficeSettings,
  normalizeHex,
  type OfficeSettings,
  saveOfficeSettings,
  type TeamSection,
  getDefaultDeskName,
  LEAD_DESK_KEYS,
  SECTION_COLOR_PALETTE,
  teamDeskKey,
  hashString,
} from './types/officeSettings';
import { computeClientMetrics, formatDuration, formatTokens } from './utils/format';
import {
  findDetectedProcessForCommand,
  findSessionForProcess,
  isOfficeProcess,
} from './utils/processSessions';

type ActiveTab = 'office' | 'office2d' | 'graph' | 'timeline' | 'analytics' | 'events' | 'terminal' | 'history';

const ALL_SESSIONS_ID = '__ALL_LIVE__';

type CustomizeTab = 'genel' | 'bolumler' | 'karakterler' | 'gorunum';

function processTerminalName(process: DetectedAiProcess): string {
  const raw = process.terminal?.replace(/\.exe$/i, '').trim();
  const terminal = raw?.toLowerCase();
  if (terminal === 'cmd' || terminal === 'conhost') return 'CMD';
  if (terminal === 'powershell' || terminal === 'pwsh') return 'PowerShell';
  if (terminal === 'windowsterminal' || terminal === 'wt' || terminal === 'openconsole') {
    return 'Windows Terminal';
  }
  if (terminal === 'code') return 'CODE';
  if (terminal === 'cursor') return 'Cursor';
  if (terminal === 'windsurf') return 'Windsurf';
  if (terminal === 'antigravity') return 'Antigravity';
  if (terminal === 'chatgpt') return 'ChatGPT';
  if (terminal === 'copilot') return 'Copilot';
  if (terminal === 'lm studio') return 'LM Studio';
  return raw || 'Terminal';
}

function processHostTag(process: DetectedAiProcess): string {
  const host = processTerminalName(process);
  if (host.toLowerCase() === process.label.trim().toLowerCase()) {
    return 'APP';
  }
  return host;
}

export default function App() {
  const [sessions, setSessions] = useState<SessionState[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>(ALL_SESSIONS_ID);
  const [hookStatus, setHookStatus] = useState<HookStatusInfo | null>(null);
  const [detectedProcesses, setDetectedProcesses] = useState<DetectedAiProcess[]>([]);
  const [liveQuota, setLiveQuota] = useState<LiveQuotaSnapshot | null>(null);
  const [processDetailsPid, setProcessDetailsPid] = useState<number | null>(null);
  const [connected, setConnected] = useState(false);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('office');
  const [selected, setSelected] = useState<SelectedItem>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [customizeTab, setCustomizeTab] = useState<CustomizeTab>('genel');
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
const processedManagerRef = useRef<Set<string>>(new Set());
  const [now, setNow] = useState(() => Date.now());
  const [toast, setToast] = useState<string | null>(null);
  const [terminals, setTerminals] = useState<{ id: string; shell: 'cmd' | 'powershell'; label: string }[]>([]);
  const [activeTerminalId, setActiveTerminalId] = useState<string | null>(null);
  const hasUserSelectedScopeRef = useRef(false);
  const didAutoSelectProcessRef = useRef(false);

  const officeProcesses = useMemo(
    () =>
      detectedProcesses
        .filter(isOfficeProcess)
        .sort((a, b) => b.lastSeenAt - a.lastSeenAt),
    [detectedProcesses]
  );
  const selectedProcess =
    officeProcesses.find((process) => activeSessionId === `proc-${process.pid}`) ?? null;

  useEffect(() => {
    if (
      hasUserSelectedScopeRef.current ||
      didAutoSelectProcessRef.current ||
      activeSessionId !== ALL_SESSIONS_ID ||
      officeProcesses.length === 0
    ) {
      return;
    }
    didAutoSelectProcessRef.current = true;
    if (officeProcesses.length === 1) {
      setActiveSessionId(`proc-${officeProcesses[0].pid}`);
    }
  }, [activeSessionId, officeProcesses]);

  useEffect(() => {
    if (
      hasUserSelectedScopeRef.current ||
      !didAutoSelectProcessRef.current ||
      officeProcesses.length < 2 ||
      !activeSessionId.startsWith('proc-')
    ) {
      return;
    }
    setActiveSessionId(ALL_SESSIONS_ID);
    setProcessDetailsPid(null);
  }, [activeSessionId, officeProcesses.length]);

  useEffect(() => {
    if (activeSessionId.startsWith('proc-') && !selectedProcess) {
      setActiveSessionId(ALL_SESSIONS_ID);
    }
  }, [activeSessionId, selectedProcess]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/quota')
      .then(async (response) => {
        if (!response.ok) throw new Error(`Quota request failed: ${response.status}`);
        return (await response.json()) as { liveQuota: LiveQuotaSnapshot | null };
      })
      .then(({ liveQuota: quota }) => {
        if (cancelled || !quota) return;
        setLiveQuota((current) => {
          if (!current || quota.updatedAt >= current.updatedAt) return quota;
          if (current.bedrockRemainingUsd == null && typeof quota.bedrockRemainingUsd === 'number') {
            return {
              ...current,
              bedrockTotalCreditUsd: quota.bedrockTotalCreditUsd,
              bedrockSpentUsd: quota.bedrockSpentUsd,
              bedrockRemainingUsd: quota.bedrockRemainingUsd,
            };
          }
          return current;
        });
      })
      .catch((error: unknown) => {
        if (!cancelled) console.error('Unable to load the live quota snapshot', error);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sayfa yenilendiğinde sunucudaki açık terminalleri geri yükle
  useEffect(() => {
    let cancelled = false;
    fetch('/api/terminals')
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const list = (data.terminals ?? []) as Array<{ id: string; shell: 'cmd' | 'powershell' }>;
        if (list.length === 0) return;
        const counters: Record<string, number> = {};
        const restored = list.map((item) => {
          const shell: 'cmd' | 'powershell' = item.shell === 'powershell' ? 'powershell' : 'cmd';
          counters[shell] = (counters[shell] ?? 0) + 1;
          const baseName = shell === 'powershell' ? 'PowerShell' : 'Komut İstemi';
          return { id: item.id, shell, label: `${baseName} ${counters[shell]}` };
        });
        setTerminals(restored);
        setActiveTerminalId((current) => current ?? restored[0].id);
      })
      .catch(() => {
        // sunucu kapalı olabilir
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const isLight = settings.theme === 'light';

  // Sync HTML theme class & localStorage (include character assignments)
  useEffect(() => {
    saveOfficeSettings({ ...settings, characterAssignments: charAssignments });
    document.documentElement.classList.toggle('light-theme', settings.theme === 'light');
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings, charAssignments]);

  // Sekme başlığını ofis adı + alt başlıkla eşitle
  useEffect(() => {
    const name = settings.officeName.trim() || DEFAULT_OFFICE_SETTINGS.officeName;
    const subtitle = settings.officeSubtitle.trim() || t(settings.locale, 'brandSubtitle');
    document.title = `${name} — ${subtitle}`;
  }, [settings.officeName, settings.officeSubtitle, settings.locale]);

  const updateSetting = <K extends keyof OfficeSettings>(key: K, value: OfficeSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  /* Karakter & Rol Atama (Character & Role Assignment) */
  const updateCharAssignment = (index: number, field: keyof CharacterAssignment, value: string | boolean) => {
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

  /* Ofis bölümleri & masa adları */
  const setDeskName = (key: string, name: string) => {
    setSettings((prev) => {
      const next = { ...prev.deskNames };
      if (name.trim()) next[key] = name;
      else delete next[key];
      return { ...prev, deskNames: next };
    });
  };
  /** 3D ofiste bölüm etiketine tıklanınca: 'patron' | 'mgr' | 'team:<n>' */
  const setSectionName = (key: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setSettings((prev) => {
      if (key === 'patron') return { ...prev, mgmtSectionName: clean };
      if (key === 'mgr') return { ...prev, mgrSectionName: clean };
      const idx = Number(key.split(':')[1]);
      if (!Number.isInteger(idx) || idx < 0) return prev;
      const list = prev.teamSections.map((s) => ({ ...s }));
      while (list.length <= idx) {
        const k = list.length;
        list.push({ id: `team-extra-${k + 1}`, name: `Agent Team ${k + 1}`, color: SECTION_COLOR_PALETTE[k % SECTION_COLOR_PALETTE.length] });
      }
      list[idx].name = clean;
      return { ...prev, teamSections: list };
    });
  };
  /** Ekip müdürüne (CMD oturumu) ad ver; boş bırakılırsa oturum adı kullanılır.
   *  Aynı zamanda kalıcı slota yazılır → pencere kapanıp açılınca ad geri gelir. */
  const setManagerName = (sessionId: string, name: string) => {
    const clean = name.trim();
    const slot = managerList.find((manager) => manager.sessionId === sessionId)?.teamIndex ?? -1;
    setSettings((prev) => {
      const next = { ...prev.managerNames };
      if (clean) next[sessionId] = clean;
      else delete next[sessionId];
      const profiles = [...(prev.managerProfiles ?? [])];
      if (slot >= 0) {
        while (profiles.length <= slot) profiles.push({ name: '' });
        profiles[slot] = { ...profiles[slot], name: clean };
      } else if (clean && !profiles.some((p) => p.name === clean)) {
        profiles.push({ name: clean });
      }
      return { ...prev, managerNames: next, managerProfiles: profiles };
    });
  };
  /** Müdürü bölüme bağla; eşleme kalıcı slota da yazılır (kural korunur) */
  const setManagerTeam = (sessionId: string, sectionId: string) => {
    const slot = managerList.find((manager) => manager.sessionId === sessionId)?.teamIndex ?? -1;
    setSettings((prev) => {
      const next = { ...prev.managerTeams };
      if (sectionId) next[sessionId] = sectionId;
      else delete next[sessionId];
      const profiles = [...(prev.managerProfiles ?? [])];
      if (slot >= 0) {
        while (profiles.length <= slot) profiles.push({ name: '' });
        const updated = { ...profiles[slot] };
        if (sectionId) updated.sectionId = sectionId;
        else delete updated.sectionId;
        profiles[slot] = updated;
      }
      return { ...prev, managerTeams: next, managerProfiles: profiles };
    });
  };
  /** Müdürün karakter cinsiyeti (kalıcı slotta saklanır) */
  const setManagerGender = (sessionId: string, gender: CharacterType) => {
    const slot = managerList.find((manager) => manager.sessionId === sessionId)?.teamIndex ?? -1;
    setSettings((prev) => {
      const profiles = [...(prev.managerProfiles ?? [])];
      if (slot < 0) return prev;
      while (profiles.length <= slot) profiles.push({ name: '' });
      profiles[slot] = { ...profiles[slot], gender };
      return { ...prev, managerProfiles: profiles };
    });
  };
  /** Müdürün karakter stili (klasik LEGO / Matrix / Jedi / Trooper) */
  const setManagerStyle = (sessionId: string, style: CharacterStyle) => {
    const slot = managerList.find((manager) => manager.sessionId === sessionId)?.teamIndex ?? -1;
    setSettings((prev) => {
      const profiles = [...(prev.managerProfiles ?? [])];
      if (slot < 0) return prev;
      while (profiles.length <= slot) profiles.push({ name: '' });
      profiles[slot] = { ...profiles[slot], style };
      return { ...prev, managerProfiles: profiles };
    });
  };
  /** Patron karakteri: cinsiyet ve stil — characterAssignments['unified:main'] üzerinden */
  const updateBossChar = (field: 'characterType' | 'characterStyle', value: string) => {
    setCharAssignments((prev) => {
      const idx = prev.findIndex((a) => a.agentId === 'unified:main');
      if (idx === -1) {
        return [
          ...prev,
          {
            agentId: 'unified:main',
            characterType: field === 'characterType' ? (value as CharacterType) : 'male',
            roleTitle: 'generalManager',
            customName: 'Boss',
            ...(field === 'characterStyle' ? { characterStyle: value as CharacterStyle } : {}),
          },
        ];
      }
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value } as CharacterAssignment;
      return next;
    });
  };
  const updateTeamSection = (idx: number, patch: Partial<TeamSection>) => {
    setSettings((prev) => ({
      ...prev,
      teamSections: prev.teamSections.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    }));
  };
  const moveTeamSection = (idx: number, dir: -1 | 1) => {
    setSettings((prev) => {
      const list = [...prev.teamSections];
      const j = idx + dir;
      if (j < 0 || j >= list.length) return prev;
      [list[idx], list[j]] = [list[j], list[idx]];
      return { ...prev, teamSections: list };
    });
  };
  const addTeamSection = () => {
    setSettings((prev) => {
      const n = prev.teamSections.length;
      return {
        ...prev,
        teamSections: [
          ...prev.teamSections,
          {
            id: `team-${Date.now().toString(36)}`,
            name: `Agent Team: New ${n + 1}`,
            color: SECTION_COLOR_PALETTE[n % SECTION_COLOR_PALETTE.length],
          },
        ],
      };
    });
  };
  const removeTeamSection = (idx: number) => {
    setSettings((prev) =>
      prev.teamSections.length <= 1
        ? prev
        : { ...prev, teamSections: prev.teamSections.filter((_, i) => i !== idx) }
    );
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
        ...(assignment?.characterStyle ? { characterStyle: assignment.characterStyle } : {}),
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

  /** Ana ajanın ismini bossName ile değiştir, diğerlerini olduğu gibi tut */
  const applyBossName = (agents: SessionState['agents'], bossName: string): SessionState['agents'] => {
    const next: SessionState['agents'] = {};
    for (const [id, agent] of Object.entries(agents)) {
      next[id] = agent.role === 'main' ? { ...agent, name: bossName } : agent;
    }
    return next;
  };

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
            if (msg.serverInfo?.version) setAppVersion(msg.serverInfo.version);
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

  // Ofis hiyerarşisi: Patron → her CMD ajanı bir Ekip Müdürü → o oturumun alt ajanları ekip üyesi.
  // Tek oturum seçiliyken de aynı yapı kullanılır (1 ekip).
  const activeSession = useMemo(() => {
    if (sessions.length === 0 && officeProcesses.length === 0) return null;
    const customBoss = settings.bossName.trim() || DEFAULT_OFFICE_SETTINGS.bossName;
    const bossChar = charAssignments.find((a) => a.agentId === 'unified:main');

    const unifiedView = activeSessionId === ALL_SESSIONS_ID || Boolean(selectedProcess);
    const picked = unifiedView ? null : sessions.find((s) => s.id === activeSessionId) ?? sessions[0];
    const processTeamOrder = officeProcesses
      .slice()
      .sort(
        (a, b) =>
          (a.startedAt ?? a.firstSeenAt) - (b.startedAt ?? b.firstSeenAt) ||
          a.pid - b.pid
      );

    // ── Ekipler = açık CMD pencereleri ──
    // Her açık CMD ajanı (Hermes / Claude / Codex / Gemini süreci) bir Ekip Müdürü olur; önce açılan 1. müdür.
    // Süreç, aynı sağlayıcının en son güncellenen oturumuyla eşleşir; o oturumun API ile açtığı alt ajanlar ekip üyesidir.
    type Team = { sess?: SessionState; proc?: DetectedAiProcess };
    let teams: Team[];
    if (picked) {
      teams = [{ sess: picked }];
    } else {
      const procs = processTeamOrder.filter(
        (process) => !selectedProcess || process.pid === selectedProcess.pid
      );
      if (procs.length > 0) {
        const used = new Set<string>();
        const nowTs = Date.now();
        teams = procs.map((proc) => {
          const sess = findSessionForProcess(proc, sessions, nowTs, used);
          if (sess) used.add(sess.id);
          return { sess, proc };
        });
        // Ofis simülasyonu çalışıyorsa onun da bir müdürü olur
        if (!selectedProcess) {
          for (const s of sessions) {
            if (s.source === 'simulator' && s.status === 'running' && !used.has(s.id)) {
              teams.push({ sess: s });
            }
          }
        }
        teams.sort(
          (x, y) =>
            (x.proc ? x.proc.startedAt ?? x.proc.firstSeenAt : Number.MAX_SAFE_INTEGER) -
              (y.proc ? y.proc.startedAt ?? y.proc.firstSeenAt : Number.MAX_SAFE_INTEGER) ||
            (x.sess?.startedAt ?? 0) - (y.sess?.startedAt ?? 0)
        );
      } else {
        const running = sessions.filter((s) => s.status === 'running');
        teams = (running.length > 0 ? running : sessions.slice(0, 4))
          .slice()
          .sort((x, y) => x.startedAt - y.startedAt)
          .map((sess) => ({ sess }));
      }
    }
    const sourceList = teams.map((tm) => tm.sess).filter((x): x is SessionState => Boolean(x));

    const bossId = 'unified:main';
    const times = teams.map((tm) => tm.sess?.startedAt ?? tm.proc?.firstSeenAt ?? Date.now());
    const earliest = Math.min(...times);
    const latest = Math.max(...teams.map((tm) => tm.sess?.updatedAt ?? tm.proc?.lastSeenAt ?? Date.now()));
    const anyRunning = teams.some((tm) => tm.proc?.active || tm.sess?.status === 'running');

    const agents: SessionState['agents'] = {
      [bossId]: {
        id: bossId,
        sessionId: picked?.id ?? ALL_SESSIONS_ID,
        parentAgentId: null,
        name: customBoss,
        agentType: 'orchestrator',
        role: 'main',
        provider:
          selectedProcess?.provider ??
          picked?.provider ??
          (teams.length === 1 ? teams[0].proc?.provider ?? teams[0].sess?.provider ?? 'claude' : 'custom'),
        status: anyRunning ? 'running' : 'completed',
        startedAt: earliest,
        endedAt: anyRunning ? undefined : latest,
        toolIds: [],
        tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        ...(bossChar?.characterType ? { characterType: bossChar.characterType } : {}),
        ...(bossChar?.characterStyle ? { characterStyle: bossChar.characterStyle } : {}),
      },
    };
    const tools: SessionState['tools'] = {};
    const prompts: SessionState['prompts'] = [];
    const events: SessionState['events'] = [];
    const sameProviderCount: Record<string, number> = {};

    teams.forEach(({ sess, proc }, teamIndex) => {
      const teamSlot = proc
        ? Math.max(0, processTeamOrder.findIndex((process) => process.pid === proc.pid))
        : teamIndex;
      const key = sess?.id ?? `proc-${proc!.pid}`;
      const mgrId = `${key}:mgr`;
      const provider = proc?.provider ?? sess!.provider;
      sameProviderCount[provider] = (sameProviderCount[provider] ?? 0) + 1;
      const procLabel = proc
        ? `${proc.label}${sameProviderCount[provider] > 1 ? ` #${sameProviderCount[provider]}` : ''}`
        : undefined;

      const list = sess ? Object.values(sess.agents) : [];
      const main = list.find((ag) => ag.role === 'main') ?? list[0];
      if (sess) {
        prompts.push(...sess.prompts);
        events.push(...sess.events);
        Object.assign(tools, sess.tools);
      }
      if (main) {
        const boss = agents[bossId];
        boss.tokens.input += main.tokens.input;
        boss.tokens.output += main.tokens.output;
        boss.tokens.cacheRead += main.tokens.cacheRead;
        boss.tokens.cacheWrite += main.tokens.cacheWrite;
      }

      // Kalıcı müdür slotu: pencere kapansa da atanan ad + bölüm kuralı korunur
      const profile = picked ? undefined : settings.managerProfiles?.[teamSlot];
      const preferredSectionId = settings.managerTeams?.[key] ?? profile?.sectionId;
      const preferredIdx =
        preferredSectionId
          ? settings.teamSections.findIndex((s) => s.id === preferredSectionId)
          : -1;
      const section =
        preferredIdx >= 0 ? settings.teamSections[preferredIdx]         : settings.teamSections[teamSlot];
      const teamName = section?.name ?? `Agent Team ${teamSlot + 1}`;
      const teamColor = section?.color ?? SECTION_COLOR_PALETTE[teamSlot % SECTION_COLOR_PALETTE.length];
      const custom = settings.managerNames[key]?.trim() || profile?.name?.trim();
      const managerName = custom || procLabel || sess?.projectName || main?.name || 'CMD';

      // CMD açık ama şu an komut çalıştırmıyorsa müdür "beklemede" (koltuğunda oturur)
      const baseStatus = main?.status ?? 'idle';
      const status: AgentNode['status'] = proc
        ? sess?.status === 'running' && baseStatus === 'running'
          ? 'running'
          : baseStatus === 'failed'
            ? 'failed'
            : 'idle'
        : baseStatus;

      agents[mgrId] = {
        ...(main ?? {
          sessionId: key,
          agentType: 'cli',
          provider,
          startedAt: proc!.startedAt ?? proc!.firstSeenAt,
          toolIds: [],
          tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        }),
        id: mgrId,
        sessionId: key,
        provider,
        agentType: sess?.projectName ?? proc?.label ?? 'cli',
        role: 'subagent',
        parentAgentId: bossId,
        roleTitle: 'manager',
        status,
        endedAt: status === 'running' || status === 'idle' ? undefined : main?.endedAt,
        name: managerName,
        customName: custom || null,
        ...(profile?.gender ? { characterType: profile.gender } : {}),
        ...(profile?.style ? { characterStyle: profile.style } : {}),
        teamIndex: teamSlot,
        teamName,
        teamColor,
      } as AgentNode;

      // Oturumun API ile açtığı alt ajanlar → o müdürün ekibi (masalarda çalışır)
      for (const ag of list) {
        if (ag.id === main?.id) continue;
        const parent = !ag.parentAgentId || ag.parentAgentId === main?.id ? mgrId : ag.parentAgentId;
        agents[ag.id] = {
          ...ag,
          parentAgentId: parent,
          teamIndex,
          teamName,
          teamColor,
          managerName,
          managerId: mgrId,
        };
      }
    });

    events.sort((x, y) => x.timestamp - y.timestamp);
    const processOnlyBase: SessionState | undefined = selectedProcess
      ? {
          id: `proc-${selectedProcess.pid}`,
          projectName: selectedProcess.label,
          source: 'process',
          provider: selectedProcess.provider,
          status: selectedProcess.active ? 'running' : 'idle',
          startedAt: selectedProcess.startedAt ?? selectedProcess.firstSeenAt,
          updatedAt: selectedProcess.lastSeenAt,
          contextTokens: 0,
          prompts: [],
          agents: {},
          tools: {},
          events: [],
        }
      : undefined;
    const base = picked ?? sourceList[0] ?? processOnlyBase ?? sessions[0];
    if (!base) return null;
    const sessionModel =
      sourceList[0]?.model ??
      [...events].reverse().find((event) => Boolean(event.model))?.model;

    return {
      id: picked?.id ?? (selectedProcess ? `proc-${selectedProcess.pid}` : ALL_SESSIONS_ID),
      projectName: picked
        ? picked.projectName
        : selectedProcess
          ? sourceList[0]?.projectName ?? selectedProcess.label
          : locale === 'tr'
            ? 'Tüm Aktif AI Ofisi'
            : 'All Active AI Office',
      cwd: picked?.cwd ?? sourceList[0]?.cwd,
      source: base.source,
      provider: selectedProcess?.provider ?? base.provider,
      model: picked?.model ?? (selectedProcess ? sessionModel : undefined),
      status: anyRunning ? 'running' : 'completed',
      startedAt: earliest,
      updatedAt: latest,
      endedAt: anyRunning ? undefined : latest,
      contextTokens: Math.max(0, ...sourceList.map((s) => s.contextTokens || 0)),
      reportedCostUsd: picked?.reportedCostUsd ?? (selectedProcess ? sourceList[0]?.reportedCostUsd : undefined),
      prompts,
      agents: applyCharAssignments(agents),
      tools,
      events: events.slice(-1200),
    } satisfies SessionState;
  }, [
    sessions,
    activeSessionId,
    settings.bossName,
    settings.teamSections,
    settings.managerNames,
    settings.managerTeams,
    settings.managerProfiles,
    detectedProcesses,
    officeProcesses,
    selectedProcess,
    locale,
    charAssignments,
  ]);

  // Açık CMD ajanları = ekip müdürleri (ayarlarda adlandırma için)
  const managerList = useMemo(
    () =>
      Object.values(activeSession?.agents ?? {})
        .filter((a) => a.roleTitle === 'manager' && typeof a.teamIndex === 'number')
        .sort((a, b) => (a.teamIndex ?? 0) - (b.teamIndex ?? 0)),
    [activeSession]
  );

  // Yeni müdür penceresi açıldığında oturum kimliğine bağlı sabit bir ekip bölümü ata.
  // Bu sayfa müdür penceresi kapanıp yeniden açıldığında diğer müdürlerin rengi/numarası değişmez.
  useEffect(() => {
    let changed = false;
    const next = { ...settings.managerTeams };
    managerList.forEach((m, idx) => {
      if (!next[m.sessionId] && !processedManagerRef.current.has(m.sessionId)) {
        // Kalıcı slotta bölüm kuralı varsa onu kullan, yoksa kimliğe göre sabit seç
        const savedSection = settings.managerProfiles?.[m.teamIndex ?? idx]?.sectionId;
        const savedValid = savedSection && settings.teamSections.some((s) => s.id === savedSection);
        const stableIdx = hashString(m.sessionId) % settings.teamSections.length;
        next[m.sessionId] = savedValid ? savedSection! : settings.teamSections[stableIdx].id;
        processedManagerRef.current.add(m.sessionId);
        changed = true;
      }
    });
    if (changed) {
      setSettings((prev) => ({ ...prev, managerTeams: next }));
    }
  }, [managerList, settings.teamSections, settings.managerProfiles]);

  const metrics = useMemo(
    () => (activeSession ? computeClientMetrics(activeSession) : null),
    [activeSession]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const selectOfficeProcess = (process: DetectedAiProcess) => {
    hasUserSelectedScopeRef.current = true;
    setActiveSessionId(`proc-${process.pid}`);
    setSelected(null);
    setProcessDetailsPid(process.pid);
  };

  const handleDetectedProcessShortcut = (command: string): string | null => {
    const process = findDetectedProcessForCommand(command, officeProcesses);
    if (!process) return null;
    selectOfficeProcess(process);
    setActiveTab('office');
    const message = locale === 'tr'
      ? `${process.label} (PID ${process.pid}) ofiste seçildi. Bu yalnızca mevcut süreç telemetrisini açar; dış terminale komut aktarmaz.`
      : `${process.label} (PID ${process.pid}) selected in the office. This opens existing process telemetry; it does not send input to the external terminal.`;
    showToast(message);
    return message;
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

  const handleCreateTerminal = async (
    requestedShell: 'cmd' | 'powershell' = 'cmd'
  ): Promise<string | null> => {
    try {
      const res = await fetch('/api/terminals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shell: requestedShell }),
      });
      const data = await res.json();
      if (data.id) {
        const shell: 'cmd' | 'powershell' =
          data.shell === 'powershell' ? 'powershell' : 'cmd';
        setTerminals((prev) => {
          const sameShellCount = prev.filter((item) => item.shell === shell).length;
          const baseName = shell === 'powershell' ? 'PowerShell' : 'Komut İstemi';
          const next = [
            ...prev,
            { id: data.id, shell, label: `${baseName} ${sameShellCount + 1}` },
          ];
          return next;
        });
        setActiveTerminalId(data.id);
        showToast(
          locale === 'tr'
            ? `Yeni terminal açıldı (${data.id})`
            : `New terminal opened (${data.id})`
        );
        return data.id;
      } else {
        showToast(locale === 'tr' ? 'Terminal açılamadı' : 'Failed to open terminal');
        return null;
      }
    } catch {
      showToast(locale === 'tr' ? 'Terminal bağlantı hatası' : 'Terminal connection error');
      return null;
    }
  };

  const handleCloseTerminal = (id: string) => {
    fetch(`/api/terminals/${id}`, { method: 'DELETE' }).then(() => {
      setTerminals((prev) => prev.filter((t) => t.id !== id));
      if (activeTerminalId === id) {
        const remaining = terminals.filter((t) => t.id !== id);
        setActiveTerminalId(remaining.length > 0 ? remaining[0].id : null);
      }
      showToast(
        locale === 'tr'
          ? 'Terminal kapatıldı'
          : 'Terminal closed'
      );
    });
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
      showToast(locale === 'tr' ? 'Tarama başarısız' : 'Scan failed');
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

  const controlBtn = (icon: React.ReactElement, label: React.ReactNode, active: boolean, onClick: () => void, extra?: string) => (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer shadow-sm ${
        active
          ? isLight
            ? 'bg-sky-600 text-white border-sky-600 hover:bg-sky-500'
            : 'bg-cyan-500 text-slate-950 border-cyan-400 hover:bg-cyan-400'
          : isLight
            ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-400'
            : 'border-slate-700/80 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:border-slate-600'
      } ${extra ?? ''}`}
    >
      {icon}
      {label}
    </button>
  );

  const inputField = (props: {
    id: string;
    label: string;
    value: string;
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    placeholder?: string;
    type?: string;
    maxLength?: number;
    className?: string;
  }) => (
    <div className="space-y-1">
      <label
        htmlFor={props.id}
        className={`text-[10px] font-medium uppercase tracking-wider ${isLight ? 'text-slate-600' : 'text-slate-400'}`}
      >
        {props.label}
      </label>
      <input
        id={props.id}
        type={props.type ?? 'text'}
        maxLength={props.maxLength}
        value={props.value}
        onChange={props.onChange}
        placeholder={props.placeholder}
        className={`w-full rounded-xl border px-3 py-2 font-mono text-xs focus:outline-none transition-all ${
          isLight
            ? 'border-slate-300 bg-slate-50 text-slate-900 focus:border-sky-500 focus:ring-1 focus:ring-sky-500'
            : 'border-slate-700 bg-slate-950 text-white focus:border-cyan-400 focus:ring-1 focus:ring-cyan-500/50'
        } ${props.className ?? ''}`}
      />
    </div>
  );

  const activeCmdCount = officeProcesses.length;
  const selectedSourceSession = selectedProcess
    ? findSessionForProcess(selectedProcess, sessions, Date.now())
    : sessions.find((session) => session.id === activeSessionId);
  const activeSessionQuota =
    liveQuota?.source === 'claude-statusline' &&
    liveQuota.sessionId &&
    selectedSourceSession?.provider === 'claude' &&
    selectedSourceSession.id === liveQuota.sessionId
      ? liveQuota
      : null;
  const processDetails = officeProcesses.find((process) => process.pid === processDetailsPid) ?? null;
  const processDetailsSession = processDetails
    ? findSessionForProcess(processDetails, sessions, Date.now())
    : undefined;
  const processDetailsQuota =
    liveQuota?.source === 'claude-statusline' &&
    processDetailsSession?.provider === 'claude' &&
    processDetailsSession.id === liveQuota?.sessionId
      ? liveQuota
      : null;
  const processDetailsModel =
    processDetailsQuota?.modelName ??
    processDetailsSession?.model ??
    [...(processDetailsSession?.events ?? [])].reverse().find((event) => Boolean(event.model))?.model;
  const processDetailsManager = processDetails
    ? Object.values(activeSession?.agents ?? {}).find(
        (agent) =>
          agent.roleTitle === 'manager' &&
          agent.sessionId === (processDetailsSession?.id ?? `proc-${processDetails.pid}`)
      )
    : undefined;
  const bedrockTotalUsd = liveQuota?.bedrockTotalCreditUsd;
  const bedrockSpentUsd = liveQuota?.bedrockSpentUsd;
  const bedrockRemainingUsd =
    liveQuota?.bedrockRemainingUsd ??
    (typeof bedrockTotalUsd === 'number' && typeof bedrockSpentUsd === 'number'
      ? bedrockTotalUsd - bedrockSpentUsd
      : undefined);
  const bedrockRemainingPct =
    typeof bedrockRemainingUsd === 'number' &&
    typeof bedrockTotalUsd === 'number' &&
    bedrockTotalUsd > 0
      ? Math.max(0, Math.min(100, (bedrockRemainingUsd / bedrockTotalUsd) * 100))
      : null;

  // Üst menü yardımcıları
  const fmtReset = (ts?: number) => {
    if (!ts) return '';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString(locale === 'tr' ? 'tr-TR' : 'en-US', {
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const quotaChip = (label: string, pct: number | undefined, reset: number | undefined, accent: string) => {
    if (typeof pct !== 'number') return null;
    const tone =
      pct >= 80
        ? isLight
          ? 'text-rose-600'
          : 'text-rose-400'
        : pct >= 55
          ? isLight
            ? 'text-amber-600'
            : 'text-amber-300'
          : isLight
            ? 'text-sky-700'
            : 'text-cyan-300';
    const barTone = pct >= 80 ? 'bg-rose-500' : pct >= 55 ? 'bg-amber-400' : accent;
    return (
      <div className="flex items-center gap-1.5" title={fmtReset(reset)}>
        <span className={`font-mono text-[10px] font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
          {label}
        </span>
        <div className={`h-1.5 w-10 overflow-hidden rounded-full ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
          <div
            className={`h-full rounded-full ${barTone}`}
            style={{ width: `${Math.max(4, Math.min(100, pct))}%` }}
          />
        </div>
        <span className={`font-mono text-[11px] font-bold ${tone}`}>{Math.round(pct)}%</span>
      </div>
    );
  };

  const actionBtnCls = (tone: 'default' | 'accent' | 'danger') => {
    if (tone === 'accent') {
      return `flex h-7 items-center gap-1.5 rounded-lg px-2 text-[11px] font-semibold transition cursor-pointer ${
        isLight ? 'bg-sky-600 text-white hover:bg-sky-500' : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
      }`;
    }
    if (tone === 'danger') {
      return `flex h-7 items-center gap-1.5 rounded-lg px-1.5 text-[11px] transition cursor-pointer ${
        isLight ? 'text-slate-500 hover:bg-rose-50 hover:text-rose-600' : 'text-slate-400 hover:bg-rose-500/15 hover:text-rose-300'
      }`;
    }
    return `flex h-7 items-center gap-1.5 rounded-lg px-2 text-[11px] font-medium transition cursor-pointer ${
      isLight ? 'text-slate-600 hover:bg-white hover:text-slate-900' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
    }`;
  };

  const pillBtnCls = (active: boolean) =>
    `flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-medium transition cursor-pointer ${
      active
        ? isLight
          ? 'border-sky-600 bg-sky-600 text-white hover:bg-sky-500'
          : 'border-cyan-400 bg-cyan-500 text-slate-950 hover:bg-cyan-400'
        : isLight
          ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          : 'border-slate-800 bg-slate-950/70 text-slate-200 hover:bg-slate-800'
    }`;

  return (
    <div
      className={`theme-shell flex h-screen w-screen flex-col overflow-hidden transition-colors ${
        isLight ? 'bg-slate-100 text-slate-900' : 'bg-[#090b10] text-slate-100'
      }`}
    >
      {/* Üst Menü — marka, oturum, canlı limitler ve eylemler */}
      <header
        className={`relative z-20 flex shrink-0 flex-wrap items-center gap-x-2 gap-y-2 border-b px-3 py-2 backdrop-blur-xl transition-colors ${
          isLight ? 'border-slate-200 bg-white/95' : 'border-slate-800/80 bg-[#0b0f18]/95'
        }`}
      >
        {/* Marka */}
        <div className="order-1 mr-auto flex items-center gap-2.5">
          <div
            className={`relative flex h-9 w-9 items-center justify-center rounded-2xl border shadow-lg ${
              isLight
                ? 'border-sky-200 bg-gradient-to-br from-sky-100 to-indigo-100'
                : 'border-cyan-500/40 bg-gradient-to-br from-cyan-400/25 to-indigo-500/25'
            }`}
          >
            <Activity className={`h-[18px] w-[18px] ${isLight ? 'text-sky-600' : 'text-cyan-300'}`} />
            <span
              className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 ${
                connected ? 'bg-emerald-400' : 'bg-rose-500'
              } ${isLight ? 'border-white' : 'border-[#0b0f18]'}`}
            />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <h1 className={`text-[13px] font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                {settings.officeName.trim() || DEFAULT_OFFICE_SETTINGS.officeName}
              </h1>
              <span
                className={`hidden items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold sm:inline-flex ${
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
              {appVersion && (
                <span
                  className={`hidden items-center rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold sm:inline-flex ${
                    isLight
                      ? 'border-slate-300 bg-slate-100 text-slate-600'
                      : 'border-slate-700/80 bg-slate-800/80 text-slate-300'
                  }`}
                  title={`Agent Head Office v${appVersion}`}
                >
                  v{appVersion}
                </span>
              )}
            </div>
            <p className={`hidden text-[10px] sm:block ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {settings.officeSubtitle.trim() || t(locale, 'brandSubtitle')}
            </p>
          </div>
        </div>

        {/* Oturum seçici */}
        <div
          className={`order-3 flex w-full min-w-0 flex-wrap items-center gap-2 border-t pt-2 ${
            isLight ? 'border-slate-100' : 'border-slate-800/70'
          }`}
        >
        <select
          value={activeSessionId}
          onChange={(e) => {
            const value = e.target.value;
            hasUserSelectedScopeRef.current = true;
            setActiveSessionId(value);
            setSelected(null);
            setProcessDetailsPid(value.startsWith('proc-') ? Number(value.slice(5)) : null);
          }}
          aria-label={locale === 'tr' ? 'Terminal veya oturum seç' : 'Choose terminal or session'}
          className={`h-9 max-w-[230px] rounded-xl border px-2.5 font-mono text-[11px] focus:outline-none ${
            isLight
              ? 'border-slate-300 bg-slate-50 text-slate-800 focus:border-sky-500'
              : 'border-slate-800 bg-slate-950 text-slate-200 focus:border-cyan-500'
          }`}
        >
          {sessions.length === 0 && officeProcesses.length === 0 ? (
            <option value={ALL_SESSIONS_ID}>{t(locale, 'noSession')}</option>
          ) : (
            <>
              <option value={ALL_SESSIONS_ID}>
                {locale === 'tr'
                  ? `Tüm Ofis · ${activeCmdCount} açık terminal`
                  : `All Office · ${activeCmdCount} open terminal${activeCmdCount === 1 ? '' : 's'}`}
              </option>
              {officeProcesses.length > 0 && (
                <optgroup label={locale === 'tr' ? 'Açık AI terminalleri' : 'Open AI terminals'}>
                  {officeProcesses.map((process) => {
                    const owner = findSessionForProcess(process, sessions, Date.now());
                    const label = [
                      processTerminalName(process),
                      process.label,
                      owner?.projectName,
                      `PID ${process.pid}`,
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    return (
                      <option key={process.pid} value={`proc-${process.pid}`}>
                        ● {label}
                      </option>
                    );
                  })}
                </optgroup>
              )}
              {sessions.length > 0 && (
                <optgroup label={locale === 'tr' ? 'Oturumlar' : 'Sessions'}>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.status === 'running' ? '● ' : '○ '}
                      [{s.provider.toUpperCase()}] {s.projectName} ({s.id.slice(0, 8)})
                    </option>
                  ))}
                </optgroup>
              )}
            </>
          )}
        </select>

        {officeProcesses.length > 0 && (
          <div className="relative min-w-0 max-w-[calc(100vw-24px)] sm:max-w-[min(42vw,620px)]">
            <div
              aria-label={locale === 'tr' ? 'Açık AI terminalleri' : 'Open AI terminals'}
              className="flex min-w-0 items-center gap-1.5 overflow-x-auto py-0.5"
            >
              {officeProcesses.map((process) => {
                const isSelected = activeSessionId === `proc-${process.pid}`;
                const hostTag = processHostTag(process);
                return (
                  <button
                    key={process.pid}
                    type="button"
                    onClick={() => selectOfficeProcess(process)}
                    aria-pressed={isSelected}
                    aria-label={`${hostTag} · ${process.label} · PID ${process.pid}`}
                    className={`flex h-11 shrink-0 items-center gap-1.5 rounded-lg border px-2 transition-colors sm:h-8 ${
                      isSelected
                        ? isLight
                          ? 'border-sky-400 bg-sky-50 text-sky-900'
                          : 'border-cyan-400/60 bg-cyan-400/10 text-cyan-100'
                        : isLight
                          ? 'border-slate-200 bg-white text-slate-700 hover:border-sky-300'
                          : 'border-slate-700 bg-slate-900/80 text-slate-300 hover:border-cyan-500/50'
                    }`}
                  >
                    <Monitor className={`h-3 w-3 shrink-0 ${isSelected ? 'text-cyan-400' : 'text-slate-400'}`} />
                    <span className="font-mono text-[9px] font-semibold">{hostTag}</span>
                    <span className="max-w-[96px] truncate text-[10px]">{process.label}</span>
                    <span className={`font-mono text-[9px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {process.pid}
                    </span>
                  </button>
                );
              })}
            </div>
            {processDetails && (
              <section
                aria-label={t(locale, 'processDetailsTitle')}
                className={`absolute left-0 top-full z-50 mt-2 w-[min(92vw,400px)] rounded-2xl border p-3 shadow-2xl ${
                  isLight
                    ? 'border-slate-200 bg-white text-slate-900 shadow-slate-900/20'
                    : 'border-slate-700 bg-[#0d1524] text-slate-100 shadow-black/50'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className={`text-[9px] font-bold uppercase tracking-[0.16em] ${isLight ? 'text-sky-700' : 'text-cyan-300'}`}>
                      {t(locale, 'processDetailsTitle')}
                    </p>
                    <h2 className="mt-1 truncate text-sm font-semibold">
                      {processHostTag(processDetails)} · {processDetails.label}
                    </h2>
                    <p className={`mt-0.5 font-mono text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      {processDetails.provider.toUpperCase()} · PID {processDetails.pid}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={locale === 'tr' ? 'Ayrıntıları kapat' : 'Close details'}
                    onClick={() => setProcessDetailsPid(null)}
                    className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg sm:min-h-0 sm:min-w-0 sm:p-1.5 ${isLight ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-300 hover:bg-slate-800'}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className={`mt-3 grid grid-cols-2 gap-2 border-t pt-3 text-[10px] ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                  <div>
                    <p className={isLight ? 'text-slate-500' : 'text-slate-400'}>{t(locale, 'model')}</p>
                    <p className="mt-0.5 truncate font-mono font-semibold">
                      {processDetailsModel ?? t(locale, 'notAvailable')}
                    </p>
                  </div>
                  <div>
                    <p className={isLight ? 'text-slate-500' : 'text-slate-400'}>
                      {locale === 'tr' ? 'Ofis karakteri' : 'Office character'}
                    </p>
                    <p className="mt-0.5 truncate font-semibold">
                      {processDetailsManager?.name ?? t(locale, 'notAvailable')}
                    </p>
                    {processDetailsManager?.characterType && (
                      <p className={isLight ? 'text-slate-500' : 'text-slate-400'}>
                        {processDetailsManager.characterType === 'female'
                          ? t(locale, 'charFemale')
                          : processDetailsManager.characterType === 'male'
                            ? t(locale, 'charMale')
                            : t(locale, 'charNeutral')}
                      </p>
                    )}
                  </div>
                </div>
                {processDetailsQuota ? (
                  <div className={`mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t pt-3 ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                    {quotaChip(locale === 'tr' ? '5 saat' : '5h', processDetailsQuota.fiveHourPct, processDetailsQuota.fiveHourResetsAt, 'bg-cyan-400')}
                    {quotaChip(locale === 'tr' ? '7 gün' : '7d', processDetailsQuota.sevenDayPct, processDetailsQuota.sevenDayResetsAt, 'bg-indigo-400')}
                    {typeof processDetailsQuota.contextUsedPct === 'number' && (
                      <span className="font-mono text-[10px] text-violet-400">
                        {locale === 'tr' ? 'Bağlam' : 'Context'} %{Math.round(processDetailsQuota.contextUsedPct)}
                      </span>
                    )}
                  </div>
                ) : (
                  <p className={`mt-3 border-t pt-3 text-[10px] leading-relaxed ${isLight ? 'border-slate-200 text-slate-600' : 'border-slate-800 text-slate-400'}`}>
                    {t(locale, processDetailsSession ? 'processQuotaUnavailable' : 'processSessionUnavailable')}
                  </p>
                )}
              </section>
            )}
          </div>
        )}

        {/* Claude limits are scoped to the selected transcript session only. */}
        {activeSessionQuota ? (
          <div
            className={`flex h-9 items-center gap-2.5 rounded-xl border px-2.5 ${
              isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/70'
            }`}
            title={locale === 'tr' ? 'Seçili Claude Code oturumunun canlı limitleri' : 'Live limits for the selected Claude Code session'}
          >
            <Gauge className={`h-3.5 w-3.5 ${isLight ? 'text-sky-600' : 'text-cyan-400'}`} />
            {quotaChip(locale === 'tr' ? '5sa' : '5h', activeSessionQuota.fiveHourPct, activeSessionQuota.fiveHourResetsAt, 'bg-cyan-400')}
            {quotaChip(locale === 'tr' ? '7g' : '7d', activeSessionQuota.sevenDayPct, activeSessionQuota.sevenDayResetsAt, 'bg-indigo-400')}
            {typeof activeSessionQuota.contextUsedPct === 'number' ? (
              <span className={`font-mono text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {locale === 'tr' ? 'bağlam' : 'ctx'}{' '}
                <span className={`font-bold ${isLight ? 'text-violet-700' : 'text-violet-300'}`}>
                  %{Math.round(activeSessionQuota.contextUsedPct)}
                </span>
              </span>
            ) : null}
            {typeof activeSessionQuota.sessionCostUsd === 'number' ? (
              <span
                className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                  isLight
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                    : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                }`}
              >
                ${activeSessionQuota.sessionCostUsd.toFixed(2)}
              </span>
            ) : null}
          </div>
        ) : null}

        {typeof bedrockRemainingUsd === 'number' && (
          <details className="group relative">
            <summary
              aria-label={t(locale, 'bedrockAccountBalance')}
              title={locale === 'tr' ? 'Hesap genelindeki Bedrock bakiyesi · ayrıntılar için açın' : 'Account-wide Bedrock balance · expand for details'}
              className={`flex h-11 cursor-pointer list-none items-center gap-1.5 rounded-xl border px-2 transition-colors sm:h-8 [&::-webkit-details-marker]:hidden ${
                isLight
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:border-emerald-300'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200 hover:border-emerald-400/50'
              }`}
            >
              <Wallet className="h-3 w-3 shrink-0" />
              <span className="font-mono text-[10px] font-bold">${bedrockRemainingUsd.toFixed(2)}</span>
              {bedrockRemainingPct !== null && (
                <span className={`h-1.5 w-12 overflow-hidden rounded-full ${isLight ? 'bg-emerald-200' : 'bg-emerald-950'}`}>
                  <span
                    className="block h-full rounded-full bg-emerald-500"
                    style={{ width: `${bedrockRemainingPct}%` }}
                  />
                </span>
              )}
              <ChevronDown className="h-3 w-3 opacity-70 transition-transform group-open:rotate-180" />
            </summary>
            <div className={`absolute right-0 top-full z-50 mt-2 w-56 rounded-2xl border p-3 shadow-2xl ${
              isLight ? 'border-slate-200 bg-white text-slate-900 shadow-slate-900/20' : 'border-slate-700 bg-[#0d1524] text-slate-100 shadow-black/50'
            }`}>
              <p className={`text-[9px] font-bold uppercase tracking-[0.16em] ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
                {t(locale, 'bedrockAccountBalance')}
              </p>
              <p className={`mt-1 text-[9px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {locale === 'tr' ? 'Terminale değil, hesaba aittir' : 'Account-wide, not terminal-specific'}
              </p>
              <div className="mt-3 space-y-2 text-[11px]">
                <div className="flex justify-between gap-3">
                  <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>{locale === 'tr' ? 'Kalan' : 'Remaining'}</span>
                  <b className="font-mono">${bedrockRemainingUsd.toFixed(2)}</b>
                </div>
                {typeof bedrockSpentUsd === 'number' && (
                  <div className="flex justify-between gap-3">
                    <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>{locale === 'tr' ? 'Harcanan' : 'Spent'}</span>
                    <b className="font-mono">${bedrockSpentUsd.toFixed(2)}</b>
                  </div>
                )}
                {typeof bedrockTotalUsd === 'number' && (
                  <div className="flex justify-between gap-3">
                    <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>{locale === 'tr' ? 'Toplam kredi' : 'Total credit'}</span>
                    <b className="font-mono">${bedrockTotalUsd.toFixed(2)}</b>
                  </div>
                )}
                {liveQuota?.updatedAt && (
                  <div className={`border-t pt-2 text-[9px] ${isLight ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'}`}>
                    {locale === 'tr' ? 'Güncellendi' : 'Updated'} ·{' '}
                    {new Date(liveQuota.updatedAt).toLocaleTimeString(locale === 'tr' ? 'tr-TR' : 'en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                )}
              </div>
            </div>
          </details>
        )}
        </div>

        {/* Sağ araç çubuğu */}
        <div className="order-2 ml-auto flex items-center gap-1.5">
          <div
            className={`flex items-center gap-0.5 rounded-xl border p-1 ${
              isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/70'
            }`}
          >
            <button onClick={handleSimulate} title={t(locale, 'simulateRun')} className={actionBtnCls('accent')}>
              <Play className="h-3.5 w-3.5 fill-current" />
              <span className="hidden xl:inline">{t(locale, 'simulateRun')}</span>
            </button>
            <button
              onClick={handleScanProcesses}
              title={locale === 'tr' ? 'CMD AI Tara' : 'Scan CMD AI'}
              className={actionBtnCls('default')}
            >
              <Radar
                className={`h-3.5 w-3.5 ${
                  activeCmdCount > 0 ? 'animate-spin text-emerald-400' : isLight ? 'text-sky-600' : 'text-cyan-400'
                }`}
              />
              <span className="hidden xl:inline">{locale === 'tr' ? 'Tara' : 'Scan'}</span>
              {activeCmdCount > 0 ? (
                <span
                  className={`rounded-full px-1 font-mono text-[9px] font-bold ${
                    isLight ? 'bg-emerald-100 text-emerald-700' : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {activeCmdCount}
                </span>
              ) : null}
            </button>
            <button onClick={handleImportTranscripts} title={t(locale, 'importLogs')} className={actionBtnCls('default')}>
              <FolderDown className={`h-3.5 w-3.5 ${isLight ? 'text-indigo-500' : 'text-indigo-400'}`} />
              <span className="hidden xl:inline">{t(locale, 'importLogs')}</span>
            </button>
            <button
              onClick={handleDownloadSessions}
              title={locale === 'tr' ? 'Oturumları İndir' : 'Export Sessions'}
              className={actionBtnCls('default')}
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            {sessions.length > 0 ? (
              <button onClick={handleClear} title={t(locale, 'clear')} className={actionBtnCls('danger')}>
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <button onClick={() => setCustomizeOpen((v) => !v)} className={pillBtnCls(customizeOpen)}>
            <SlidersHorizontal className="h-3.5 w-3.5 text-amber-500" />
            <span className="hidden lg:inline">{t(locale, 'customizeOffice')}</span>
          </button>

          <button onClick={() => setSetupOpen(true)} className={pillBtnCls(Boolean(hookStatus?.installed))}>
            <Plug className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">{t(locale, 'setupHooks')}</span>
          </button>

          <div className={`mx-0.5 h-5 w-px ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`} />

          <button
            onClick={() => updateSetting('theme', isLight ? 'dark' : 'light')}
            title={isLight ? t(locale, 'themeDark') : t(locale, 'themeLight')}
            className={`flex h-8 w-8 items-center justify-center rounded-xl border transition cursor-pointer ${
              isLight
                ? 'border-slate-200 bg-white text-amber-600 hover:bg-slate-50'
                : 'border-slate-800 bg-slate-950/70 text-cyan-300 hover:border-slate-600'
            }`}
          >
            {isLight ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <div
            className={`flex items-center rounded-xl border p-0.5 ${
              isLight ? 'border-slate-200 bg-slate-100' : 'border-slate-800 bg-slate-950/70'
            }`}
            title="Dil Modu / Language Mode (TR / EN)"
          >
            <button
              onClick={() => updateSetting('locale', 'tr')}
              className={`flex items-center gap-1 rounded-lg px-1.5 py-1 font-mono text-[10px] font-bold transition cursor-pointer ${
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
              className={`flex items-center gap-1 rounded-lg px-1.5 py-1 font-mono text-[10px] font-bold transition cursor-pointer ${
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
          className={`flex flex-1 flex-col items-center justify-center p-6 text-center ${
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
          {/* Görünüm sekmeleri + kompakt KPI şeridi */}
          <div
            className={`flex shrink-0 items-center gap-2 border-b px-3 ${
              isLight ? 'border-slate-200 bg-white' : 'border-slate-800/80 bg-[#0c1018]'
            }`}
          >
            <nav className="flex items-center gap-1 overflow-x-auto">
              {(
                [
                  { id: 'office', label: t(locale, 'tabOffice'), icon: Box },
                  { id: 'office2d', label: t(locale, 'tabOffice2D'), icon: LayoutGrid },
                  { id: 'graph', label: t(locale, 'tabGraph'), icon: GitBranch },
                  { id: 'timeline', label: t(locale, 'tabTimeline'), icon: GanttChartSquare },
                  { id: 'analytics', label: t(locale, 'tabAnalytics'), icon: BarChart3 },
                  { id: 'events', label: t(locale, 'tabEvents'), icon: ScrollText },
                  { id: 'terminal', label: 'Terminal', icon: Monitor },
                  { id: 'history', label: locale === 'tr' ? 'Geçmiş' : 'History', icon: Clock },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-medium transition cursor-pointer ${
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

            <div className="ml-auto hidden items-center gap-1.5 py-1 2xl:flex">
              {[
                {
                  icon: Bot,
                  iconCls: isLight ? 'bg-emerald-100 text-emerald-700' : 'bg-emerald-500/15 text-emerald-300',
                  label: t(locale, 'activeAgents'),
                  value: `${metrics.totalAgents}`,
                  sub: `${metrics.activeAgents} ${t(locale, 'activeSuffix')}`,
                },
                {
                  icon: Wrench,
                  iconCls: isLight ? 'bg-sky-100 text-sky-700' : 'bg-cyan-500/15 text-cyan-300',
                  label: t(locale, 'toolCalls'),
                  value: `${metrics.totalTools}`,
                  sub: metrics.runningTools > 0 ? `${metrics.runningTools} ${t(locale, 'runningSuffix')}` : '',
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
                  iconCls: isLight ? 'bg-indigo-100 text-indigo-700' : 'bg-indigo-500/15 text-indigo-300',
                  label: t(locale, 'successRate'),
                  value: `${metrics.successRate}%`,
                  sub: '',
                  emeraldVal: true,
                },
                {
                  icon: Coins,
                  iconCls: isLight ? 'bg-violet-100 text-violet-700' : 'bg-violet-500/15 text-violet-300',
                  label: t(locale, 'tokensCost'),
                  value: formatTokens(metrics.totalInputTokens + metrics.totalOutputTokens),
                  sub: `~$${metrics.estimatedCostUsd.toFixed(3)}`,
                },
              ].map((kpi, idx) => {
                const Icon = kpi.icon;
                return (
                  <div
                    key={idx}
                    title={kpi.label}
                    className={`flex items-center gap-2 rounded-xl border px-2 py-1 ${
                      isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800/90 bg-[#0f1420]'
                    }`}
                  >
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${kpi.iconCls}`}>
                      <Icon className="h-3 w-3" />
                    </span>
                    <span className="whitespace-nowrap font-mono text-[11px] font-bold">
                      <span className={isLight ? 'text-slate-900' : 'text-white'}>{kpi.value}</span>
                      {kpi.sub ? (
                        <span className={`ml-1 text-[10px] font-normal ${isLight ? 'text-sky-600' : 'text-cyan-300'}`}>
                          {kpi.sub}
                        </span>
                      ) : null}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Workspace + Inspector */}
          <div className="theme-surface flex flex-1 overflow-hidden">
            <div className="flex-1 overflow-hidden">
              <Suspense
                fallback={
                  <div className="flex h-full w-full items-center justify-center text-sm opacity-75">
                    {locale === 'tr' ? 'Görünüm yükleniyor…' : 'Loading view…'}
                  </div>
                }
              >
              {activeTab === 'office' && (
                <Office3DScene
                  session={activeSession}
                  now={now}
                  selected={selected}
                  onSelect={setSelected}
                  locale={locale}
                  settings={settings}
                  onRenameDesk={setDeskName}
                  onRenameSection={setSectionName}
                  detectedProcesses={detectedProcesses}
                />
              )}
              {activeTab === 'office2d' && (
                <Office2DScene
                  session={activeSession}
                  now={now}
                  selected={selected}
                  onSelect={setSelected}
                  locale={locale}
                  settings={settings}
                  onRenameDesk={setDeskName}
                  detectedProcesses={detectedProcesses}
                />
              )}
              {activeTab === 'graph' && (
                <AgentFlowGraph
                  session={activeSession}
                  now={now}
                  selected={selected}
                  onSelect={setSelected}
                  locale={locale}
                  terminal={selectedProcess ?? undefined}
                  onRenameManager={setManagerName}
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
                  isLight={isLight}
                />
              )}
              {activeTab === 'events' && (
                <EventStream session={activeSession} locale={locale} />
              )}
              {activeTab === 'terminal' && (
                <TerminalTab
                  locale={locale}
                  onCreateTerminal={handleCreateTerminal}
                  onCloseTerminal={handleCloseTerminal}
                  activeTerminalId={activeTerminalId}
                  setActiveTerminalId={setActiveTerminalId}
                  terminals={terminals}
                  onSelectDetectedProcess={handleDetectedProcessShortcut}
                  wsUrl={`${
                    window.location.protocol === 'https:' ? 'wss:' : 'ws:'
                  }//${window.location.host}/ws`}
                />
              )}
              {activeTab === 'history' && (
                <HistoryTab
                  locale={locale}
                  activeSession={activeSession}
                  allSessions={sessions}
                />
              )}
              </Suspense>
            </div>

            {(activeTab === 'office' || activeTab === 'office2d' || activeTab === 'graph' || activeTab === 'timeline') && (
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

      {/* Office settings workspace */}
      {customizeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-2 backdrop-blur-sm sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCustomizeOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="customize-title"
            className={`grid h-[min(900px,calc(100dvh-16px))] w-full max-w-6xl grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden rounded-[26px] border shadow-[0_28px_90px_rgba(0,0,0,0.55)] ${
              isLight
                ? 'border-slate-200 bg-white text-slate-900'
                : 'border-slate-700/80 bg-[#0d1118] text-slate-100'
            }`}
          >
            <div
              className={`flex min-w-0 items-center justify-between gap-4 border-b px-4 py-3.5 sm:px-6 ${
                isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-[#101722]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    isLight ? 'bg-amber-100 text-amber-800' : 'bg-amber-400/15 text-amber-300'
                  }`}
                >
                  <SlidersHorizontal className="h-[18px] w-[18px]" />
                </div>
                <div className="min-w-0">
                  <h2 id="customize-title" className="text-base font-bold tracking-tight sm:text-lg">
                    {t(locale, 'customizeOffice')}
                  </h2>
                  <p className={`mt-0.5 truncate text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    {t(locale, 'settingsDescription')}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span
                  className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold sm:inline-flex ${
                    connected
                      ? isLight
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-emerald-400/10 text-emerald-300'
                      : isLight
                        ? 'bg-slate-100 text-slate-600'
                        : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-500' : 'bg-slate-500'}`} />
                  {connected ? t(locale, 'connected') : t(locale, 'disconnected')}
                </span>
                <button
                  onClick={() => {
                    setSettings({ ...DEFAULT_OFFICE_SETTINGS });
                    setCharAssignments([...DEFAULT_CHARACTER_ASSIGNMENTS]);
                    setHexDraft1(DEFAULT_OFFICE_SETTINGS.bannerColor1);
                    setHexDraft2(DEFAULT_OFFICE_SETTINGS.bannerColor2);
                  }}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
                    isLight
                      ? 'text-slate-600 hover:bg-slate-100 focus-visible:outline-sky-600'
                      : 'text-slate-300 hover:bg-slate-800 focus-visible:outline-cyan-300'
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t(locale, 'resetDefaults')}</span>
                </button>
                <button
                  onClick={() => setCustomizeOpen(false)}
                  aria-label={t(locale, 'close')}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
                    isLight
                      ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-sky-600'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-white focus-visible:outline-cyan-300'
                  }`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid min-h-0 grid-cols-1 md:grid-cols-[220px_minmax(0,1fr)]">
              <nav
                role="tablist"
                aria-label={t(locale, 'customizeOffice')}
                className={`flex gap-1 overflow-x-auto border-b p-2 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:p-4 ${
                  isLight ? 'border-slate-200 bg-slate-50/80' : 'border-slate-800 bg-[#0b111a]'
                }`}
              >
              {[
                { id: 'genel' as CustomizeTab, label: t(locale, 'settingsGeneral'), icon: Building2 },
                { id: 'bolumler' as CustomizeTab, label: t(locale, 'settingsSections'), icon: LayoutGrid },
                { id: 'karakterler' as CustomizeTab, label: t(locale, 'settingsCharacters'), icon: User },
                { id: 'gorunum' as CustomizeTab, label: t(locale, 'settingsAppearance'), icon: Monitor },
              ].map((tab) => (
                <button
                  key={tab.id}
                  id={`customize-tab-${tab.id}`}
                  role="tab"
                  aria-selected={customizeTab === tab.id}
                  aria-controls="customize-tabpanel"
                  onClick={() => setCustomizeTab(tab.id)}
                  className={`flex min-h-10 shrink-0 items-center gap-2.5 rounded-lg px-3 text-left text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 md:w-full ${
                    customizeTab === tab.id
                      ? isLight
                        ? 'border border-sky-700/40 bg-white text-sky-800 shadow-sm focus-visible:outline-sky-600'
                        : 'bg-cyan-300/10 text-cyan-200 focus-visible:outline-cyan-300'
                      : isLight
                        ? 'text-slate-600 hover:bg-white/70 hover:text-slate-900 focus-visible:outline-sky-600'
                        : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100 focus-visible:outline-cyan-300'
                  }`}
                >
                  <tab.icon className="h-4 w-4 shrink-0" />
                  {tab.label}
                </button>
              ))}
              </nav>

            <div
              id="customize-tabpanel"
              role="tabpanel"
              aria-labelledby={`customize-tab-${customizeTab}`}
              className={`min-h-0 overflow-y-auto p-4 sm:p-6 ${
                isLight ? 'bg-white' : 'bg-[#0d1118]'
              }`}
            >
              {/* TAB: Genel */}
              {customizeTab === 'genel' && (
                <div className="space-y-5">
                  <div className={isLight ? 'rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm' : 'rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-inner'}>
                    <h3 className={`mb-3 text-sm font-semibold ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
                      {t(locale, 'officeIdentityTitle')}
                    </h3>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {inputField({
                        id: 'officeName',
                        label: t(locale, 'officeNameLabel'),
                        value: settings.officeName,
                        onChange: (e) => updateSetting('officeName', e.target.value),
                        placeholder: DEFAULT_OFFICE_SETTINGS.officeName,
                      })}
                      {inputField({
                        id: 'bossName',
                        label: t(locale, 'bossNameLabel'),
                        value: settings.bossName,
                        onChange: (e) => updateSetting('bossName', e.target.value),
                        placeholder: DEFAULT_OFFICE_SETTINGS.bossName,
                      })}
                      {inputField({
                        id: 'officeSubtitle',
                        label: t(locale, 'officeSubtitleLabel'),
                        value: settings.officeSubtitle,
                        onChange: (e) => updateSetting('officeSubtitle', e.target.value),
                        placeholder: t(locale, 'brandSubtitlePlaceholder'),
                        maxLength: 90,
                      })}
                      <div className="space-y-1">
                        <label htmlFor="bossCharacterGender" className={`text-[10px] font-medium uppercase tracking-wider ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                          {t(locale, 'bossCharLabel')} — {t(locale, 'genderLabel')}
                        </label>
                        <select
                          id="bossCharacterGender"
                          aria-label={`${t(locale, 'bossCharLabel')} ${t(locale, 'genderLabel')}`}
                          value={charAssignments.find((a) => a.agentId === 'unified:main')?.characterType ?? 'male'}
                          onChange={(e) => updateBossChar('characterType', e.target.value)}
                          className={`w-full rounded-xl border px-3 py-2 font-mono text-xs focus:outline-none ${
                            isLight
                              ? 'border-slate-300 bg-slate-50 text-slate-900 focus:border-sky-500'
                              : 'border-slate-700 bg-slate-950 text-white focus:border-cyan-400'
                          }`}
                        >
                          <option value="male">{t(locale, 'charMale')}</option>
                          <option value="female">{t(locale, 'charFemale')}</option>
                          <option value="neutral">{t(locale, 'charNeutral')}</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="bossCharacterStyle" className={`text-[10px] font-medium uppercase tracking-wider ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                          {t(locale, 'bossCharLabel')} — {t(locale, 'charStyleLabel')}
                        </label>
                        <select
                          id="bossCharacterStyle"
                          aria-label={`${t(locale, 'bossCharLabel')} ${t(locale, 'charStyleLabel')}`}
                          value={charAssignments.find((a) => a.agentId === 'unified:main')?.characterStyle ?? 'classic'}
                          onChange={(e) => updateBossChar('characterStyle', e.target.value)}
                          className={`w-full rounded-xl border px-3 py-2 font-mono text-xs focus:outline-none ${
                            isLight
                              ? 'border-slate-300 bg-slate-50 text-slate-900 focus:border-sky-500'
                              : 'border-slate-700 bg-slate-950 text-white focus:border-cyan-400'
                          }`}
                        >
                          <option value="classic">{t(locale, 'styleClassic')}</option>
                          <option value="matrix">{t(locale, 'styleMatrix')}</option>
                          <option value="jedi">{t(locale, 'styleJedi')}</option>
                          <option value="trooper">{t(locale, 'styleTrooper')}</option>
                        </select>
                      </div>
                    </div>
                    <p className={`mt-2 text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      {t(locale, 'officeIdentityHint')}
                    </p>
                  </div>

                  <div className={isLight ? 'rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm' : 'rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-inner'}>
                    <div className="flex items-center gap-2 mb-3">
                      <Flag className="h-3.5 w-3.5 text-rose-500" />
                      <h3 className={`text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>{t(locale, 'countryFlagLabel')}</h3>
                    </div>
                    <select
                      aria-label={t(locale, 'countryFlagLabel')}
                      value={settings.countryFlag}
                      onChange={(e) => updateSetting('countryFlag', e.target.value as CountryFlagCode)}
                      className={`w-full rounded-xl border px-3 py-2 text-xs focus:outline-none transition-all ${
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

                  <div className={isLight ? 'rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm' : 'rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-inner'}>
                    <div className="flex items-center gap-2 mb-3">
                      <PaletteIcon className="h-3.5 w-3.5 text-amber-500" />
                      <h3 className={`text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>{t(locale, 'twoColorFlagLabel')}</h3>
                    </div>
                    {/* Live mini flag preview */}
                    <div
                      className={isLight ? 'h-10 w-24 overflow-hidden rounded-xl border border-slate-200/40 shadow-sm mb-4' : 'h-10 w-24 overflow-hidden rounded-xl border shadow-sm mb-4 border-slate-700/40'}
                      style={{
                        background: `linear-gradient(125deg, ${settings.bannerColor1} 0%, ${settings.bannerColor1} 50%, ${settings.bannerColor2} 50%, ${settings.bannerColor2} 100%)`,
                      }}
                    />
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <span className={`text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{t(locale, 'color1Label')}</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label={`${t(locale, 'color1Label')} ${t(locale, 'colorPicker')}`}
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
                            aria-label={`${t(locale, 'color1Label')} HEX`}
                            maxLength={7}
                            value={hexDraft1}
                            onChange={(e) => handleHexInput(1, e.target.value)}
                            placeholder="#FDB912"
                            className={`w-full rounded-lg border px-2.5 py-2 font-mono text-xs uppercase focus:outline-none transition-all ${
                              isLight
                                ? 'border-slate-300 bg-white text-slate-900 focus:border-sky-500'
                                : 'border-slate-700 bg-slate-900 text-white focus:border-cyan-400'
                            }`}
                          />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <span className={`text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{t(locale, 'color2Label')}</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label={`${t(locale, 'color2Label')} ${t(locale, 'colorPicker')}`}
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
                            aria-label={`${t(locale, 'color2Label')} HEX`}
                            maxLength={7}
                            value={hexDraft2}
                            onChange={(e) => handleHexInput(2, e.target.value)}
                            placeholder="#A90432"
                            className={`w-full rounded-lg border px-2.5 py-2 font-mono text-xs uppercase focus:outline-none transition-all ${
                              isLight
                                ? 'border-slate-300 bg-white text-slate-900 focus:border-sky-500'
                                : 'border-slate-700 bg-slate-900 text-white focus:border-cyan-400'
                            }`}
                          />
                        </div>
                      </div>
                    </div>
                    <div className="mt-3">
                      <span className={`mb-2 block text-[10px] uppercase tracking-wider ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{t(locale, 'quickPresets')}</span>
                      <div className="flex flex-wrap gap-1.5">
                        {BANNER_PRESETS.map((p) => (
                          <button
                            key={p.nameTr}
                            onClick={() => applyPreset(p.c1, p.c2)}
                            className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] transition cursor-pointer ${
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

                  <div className={isLight ? 'rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm' : 'rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-inner'}>
                    <div className="flex items-center gap-2 mb-3">
                      <Gauge className="h-3.5 w-3.5 text-cyan-500" />
                      <h3 className={`text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>{t(locale, 'quotaSettingsTitle')}</h3>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <label htmlFor="hourlyLimitUsd" className={`mb-1 block text-[10px] ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>{t(locale, 'hourlyLimitLabel')}</label>
                        <input
                          id="hourlyLimitUsd"
                          type="number"
                          min={1}
                          step={1}
                          value={settings.hourlyLimitUsd}
                          onChange={(e) =>
                            updateSetting('hourlyLimitUsd', Math.max(0.5, Number(e.target.value) || 5))
                          }
                          className={`w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs focus:outline-none transition-all ${
                            isLight
                              ? 'border-slate-300 bg-white text-slate-900 focus:border-sky-500'
                              : 'border-slate-700 bg-slate-900 text-white focus:border-cyan-400'
                          }`}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="weeklyLimitUsd" className={`mb-1 block text-[10px] ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>{t(locale, 'weeklyLimitLabel')}</label>
                        <input
                          id="weeklyLimitUsd"
                          type="number"
                          min={1}
                          step={5}
                          value={settings.weeklyLimitUsd}
                          onChange={(e) =>
                            updateSetting('weeklyLimitUsd', Math.max(1, Number(e.target.value) || 40))
                          }
                          className={`w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs focus:outline-none transition-all ${
                            isLight
                              ? 'border-slate-300 bg-white text-slate-900 focus:border-sky-500'
                              : 'border-slate-700 bg-slate-900 text-white focus:border-cyan-400'
                          }`}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="contextLimitTokens" className={`mb-1 block text-[10px] ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>{t(locale, 'contextLimitLabel')}</label>
                        <select
                          id="contextLimitTokens"
                          value={settings.contextLimitTokens}
                          onChange={(e) =>
                            updateSetting('contextLimitTokens', Number(e.target.value))
                          }
                          className={`w-full rounded-lg border px-2 py-1.5 font-mono text-xs focus:outline-none transition-all ${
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
                </div>
              )}

              {/* TAB: Bölümler */}
              {customizeTab === 'bolumler' && (
                <div className="space-y-5">
                  <div className={isLight ? 'rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm' : 'rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-inner'}>
                    <h3 className={`mb-1 text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                      {t(locale, 'sectionsTitle')}
                    </h3>
                    <p className={`mb-4 text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{t(locale, 'sectionsDesc')}</p>

                    {/* Yönetim + Direktörlük */}
                    <div className="grid grid-cols-1 gap-3">
                      {([
                        { key: 'mgmtSectionName' as const, label: t(locale, 'mgmtSectionLabel'), color: '#f59e0b', desks: [LEAD_DESK_KEYS.patron] },
                        { key: 'mgrSectionName' as const, label: t(locale, 'mgrSectionLabel'), color: '#94a3b8', desks: [] as string[] },
                      ]).map((sec) => (
                        <div
                          key={sec.key}
                          className={`rounded-xl border p-3 ${isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-950/60'}`}
                        >
                          <label htmlFor={`section-name-${sec.key}`} className={`mb-1 block text-[10px] font-medium uppercase tracking-wider ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{sec.label}</label>
                          <input
                            id={`section-name-${sec.key}`}
                            value={settings[sec.key]}
                            maxLength={32}
                            onChange={(e) => updateSetting(sec.key, e.target.value)}
                            className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-semibold focus:outline-none ${
                              isLight ? 'border-slate-300 bg-slate-50 text-slate-900 focus:border-sky-500' : 'border-slate-700 bg-slate-900 text-white focus:border-cyan-400'
                            }`}
                          />
                          <div className="mt-2 space-y-1.5">
                            {sec.desks.map((dk) => (
                              <div key={dk} className="flex items-center gap-2">
                                <span className="w-16 shrink-0 text-[10px] text-slate-500">{t(locale, 'deskNamesLabel')}</span>
                                <input
                                  aria-label={`${sec.label} ${t(locale, 'deskNamesLabel')}`}
                                  value={settings.deskNames[dk] ?? ''}
                                  placeholder={getDefaultDeskName(dk)}
                                  maxLength={28}
                                  onChange={(e) => setDeskName(dk, e.target.value)}
                                  className={`w-full rounded-md border px-2 py-1 text-[11px] focus:outline-none ${
                                    isLight ? 'border-slate-300 bg-white text-slate-900 focus:border-sky-500' : 'border-slate-700 bg-slate-900 text-slate-100 focus:border-cyan-400'
                                  }`}
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Ekip müdürleri: açık CMD ajanları — ad verilebilir */}
                    <div className="mt-5 mb-2 text-[11px] font-semibold">
                      <span className={isLight ? 'text-slate-700' : 'text-slate-200'}>{t(locale, 'managersLabel')}</span>
                    </div>
                    <div className="space-y-2">
                      {managerList.length === 0 && (
                        <p className="text-[11px] italic text-slate-500">{t(locale, 'managersEmpty')}</p>
                      )}
                      {managerList.map((m) => {
                        const selectedSectionId = settings.managerTeams[m.sessionId] ?? '';
                        return (
                          <div
                            key={m.id}
                            className={`flex flex-wrap items-center gap-2 rounded-xl border p-2 ${isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-950/60'}`}
                          >
                            <span
                              className="shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold"
                              style={{ backgroundColor: `${m.teamColor ?? '#34d399'}26`, color: m.teamColor ?? '#34d399' }}
                            >
                              {(m.teamIndex ?? 0) + 1}. {t(locale, 'teamManagerLabel')}
                            </span>
                            <input
                              aria-label={`${t(locale, 'teamManagerLabel')} ${(m.teamIndex ?? 0) + 1} ${t(locale, 'customNameLabel')}`}
                              value={settings.managerNames[m.sessionId] ?? ''}
                              placeholder={sessions.find((s) => s.id === m.sessionId)?.projectName ?? m.name}
                              maxLength={32}
                              onChange={(e) => setManagerName(m.sessionId, e.target.value)}
                              className={`min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold focus:outline-none ${
                                isLight ? 'border-slate-300 bg-slate-50 text-slate-900 focus:border-sky-500' : 'border-slate-700 bg-slate-900 text-white focus:border-cyan-400'
                              }`}
                            />
                            <select
                              aria-label={`${t(locale, 'teamManagerLabel')} ${(m.teamIndex ?? 0) + 1} ${t(locale, 'teamSectionsLabel')}`}
                              value={selectedSectionId}
                              onChange={(e) => setManagerTeam(m.sessionId, e.target.value)}
                              className={`rounded-lg border px-2 py-1 text-[10px] focus:outline-none ${isLight ? 'border-slate-300 bg-white text-slate-800 focus:border-sky-500' : 'border-slate-600 bg-slate-900/50 text-slate-300 focus:border-cyan-400'}`}
                            >
                              <option value="">{t(locale, 'leaveInQueue')}</option>
                              {settings.teamSections.map((sec) => (
                                <option key={sec.id} value={sec.id}>
                                  {sec.name}
                                </option>
                              ))}
                            </select>
                            {/* Müdür cinsiyeti: erkek / kadın / nötr */}
                            <select
                              aria-label={`${t(locale, 'teamManagerLabel')} ${(m.teamIndex ?? 0) + 1} ${t(locale, 'genderLabel')}`}
                              value={settings.managerProfiles?.[m.teamIndex ?? 0]?.gender ?? 'neutral'}
                              onChange={(e) => setManagerGender(m.sessionId, e.target.value as CharacterType)}
                              title={t(locale, 'genderLabel')}
                              className={`rounded-lg border px-2 py-1 text-[10px] focus:outline-none ${isLight ? 'border-slate-300 bg-white text-slate-800 focus:border-sky-500' : 'border-slate-600 bg-slate-900/50 text-slate-300 focus:border-cyan-400'}`}
                            >
                              <option value="neutral">{t(locale, 'charNeutral')}</option>
                              <option value="male">{t(locale, 'charMale')}</option>
                              <option value="female">{t(locale, 'charFemale')}</option>
                            </select>
                            {/* Müdür karakter stili: klasik / Matrix / Jedi / Trooper */}
                            <select
                              aria-label={`${t(locale, 'teamManagerLabel')} ${(m.teamIndex ?? 0) + 1} ${t(locale, 'charStyleLabel')}`}
                              value={settings.managerProfiles?.[m.teamIndex ?? 0]?.style ?? 'classic'}
                              onChange={(e) => setManagerStyle(m.sessionId, e.target.value as CharacterStyle)}
                              title={t(locale, 'charStyleLabel')}
                              className={`rounded-lg border px-2 py-1 text-[10px] focus:outline-none ${isLight ? 'border-slate-300 bg-white text-slate-800 focus:border-sky-500' : 'border-slate-600 bg-slate-900/50 text-slate-300 focus:border-cyan-400'}`}
                            >
                              <option value="classic">{t(locale, 'styleClassic')}</option>
                              <option value="matrix">{t(locale, 'styleMatrix')}</option>
                              <option value="jedi">{t(locale, 'styleJedi')}</option>
                              <option value="trooper">{t(locale, 'styleTrooper')}</option>
                            </select>
                            <span className={`shrink-0 text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{m.teamName}</span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Ajan ekipleri */}
                    <div className="mt-5 mb-2 flex items-center justify-between">
                      <span className={`text-[11px] font-semibold ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>{t(locale, 'teamSectionsLabel')}</span>
                      <button
                        onClick={addTeamSection}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${isLight ? 'border-sky-600/40 bg-sky-600/10 text-sky-800 hover:bg-sky-600/20' : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20'}`}
                      >
                        + {t(locale, 'addSection')}
                      </button>
                    </div>
                    <div className="space-y-3">
                      {settings.teamSections.map((sec, idx) => (
                        <div
                          key={sec.id}
                          className={`rounded-xl border p-3 ${isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-950/60'}`}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold"
                              style={{ backgroundColor: `${sec.color}26`, color: sec.color }}
                              title={t(locale, 'slotLabel')}
                            >
                              {t(locale, 'slotLabel')} {idx + 1}
                            </span>
                            <input
                              type="color"
                              aria-label={`${t(locale, 'slotLabel')} ${idx + 1} ${t(locale, 'colorPicker')}`}
                              value={sec.color}
                              onChange={(e) => updateTeamSection(idx, { color: e.target.value })}
                              className="h-7 w-9 shrink-0 cursor-pointer rounded border border-slate-500/40 bg-transparent p-0.5"
                            />
                            <input
                              aria-label={`${t(locale, 'teamSectionsLabel')} ${idx + 1}`}
                              value={sec.name}
                              maxLength={36}
                              onChange={(e) => updateTeamSection(idx, { name: e.target.value })}
                              className={`min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold focus:outline-none ${
                                isLight ? 'border-slate-300 bg-slate-50 text-slate-900 focus:border-sky-500' : 'border-slate-700 bg-slate-900 text-white focus:border-cyan-400'
                              }`}
                            />
                            <button
                              onClick={() => moveTeamSection(idx, -1)}
                              disabled={idx === 0}
                              title={t(locale, 'moveUp')}
                              aria-label={`${t(locale, 'moveUp')}: ${sec.name}`}
                              className={`rounded-md border px-2 py-1 text-xs disabled:opacity-30 ${isLight ? 'border-slate-300 text-slate-700 hover:border-sky-500 hover:text-sky-700' : 'border-slate-600 text-slate-400 hover:border-cyan-400 hover:text-cyan-300'}`}
                            >
                              ↑
                            </button>
                            <button
                              onClick={() => moveTeamSection(idx, 1)}
                              disabled={idx === settings.teamSections.length - 1}
                              title={t(locale, 'moveDown')}
                              aria-label={`${t(locale, 'moveDown')}: ${sec.name}`}
                              className={`rounded-md border px-2 py-1 text-xs disabled:opacity-30 ${isLight ? 'border-slate-300 text-slate-700 hover:border-sky-500 hover:text-sky-700' : 'border-slate-600 text-slate-400 hover:border-cyan-400 hover:text-cyan-300'}`}
                            >
                              ↓
                            </button>
                            <button
                              onClick={() => removeTeamSection(idx)}
                              disabled={settings.teamSections.length <= 1}
                              title={t(locale, 'removeSection')}
                              aria-label={`${t(locale, 'removeSection')}: ${sec.name}`}
                              className={`rounded-md border px-2 py-1 text-xs disabled:opacity-30 ${isLight ? 'border-rose-400 text-rose-700 hover:bg-rose-50' : 'border-rose-500/40 text-rose-400 hover:bg-rose-500/10'}`}
                            >
                              🗑
                            </button>
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                            {[1, 2, 3, 4].map((n) => {
                              const dk = teamDeskKey(sec.id, n);
                              return (
                                <input
                                  key={dk}
                                  aria-label={`${sec.name} ${t(locale, 'deskNamesLabel')} ${n}`}
                                  value={settings.deskNames[dk] ?? ''}
                                  placeholder={getDefaultDeskName(dk, idx)}
                                  maxLength={28}
                                  onChange={(e) => setDeskName(dk, e.target.value)}
                                  className={`rounded-md border px-2 py-1 text-[11px] focus:outline-none ${
                                    isLight ? 'border-slate-300 bg-slate-50 text-slate-900 focus:border-sky-500' : 'border-slate-700 bg-slate-900 text-slate-100 focus:border-cyan-400'
                                  }`}
                                />
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="mt-3 text-[11px] italic text-slate-500">{t(locale, 'deskClickHint')}</p>
                  </div>
                </div>
              )}

              {/* TAB: Karakterler */}
              {customizeTab === 'karakterler' && (
                <div className="space-y-5">
                  <div className={isLight ? 'rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm' : 'rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-inner'}>
                    <h3 className={`mb-3 text-sm font-semibold ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>{t(locale, 'charPanelTitle')}</h3>
                    <p className={`mb-4 text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{t(locale, 'charPanelDesc')}</p>

                    {/* Existing assignments */}
                    <div className="space-y-2 mb-4">
                      {charAssignments.map((ca, i) => (
                        <div
                          key={ca.agentId || i}
                          className={`flex flex-wrap sm:flex-row sm:items-center gap-2 rounded-xl border p-2.5 ${
                            isLight ? 'border-slate-200 bg-white/50 hover:border-cyan-400' : 'border-slate-700/50 bg-slate-900/50 hover:border-cyan-500/30'
                          } transition-colors`}
                        >
                          {/* Agent Name (click to edit) */}
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 w-full sm:w-auto min-w-[140px]">
                            <label className={`shrink-0 text-[10px] font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                              {t(locale, 'assignToAgent')}
                            </label>
                            {editingAgentIndex === i ? (
                              <input
                                key={"edit-" + i}
                                type="text"
                                maxLength={24}
                                value={nameDraft}
                                defaultValue={ca.agentId}
                                onChange={(e) => setNameDraft(e.target.value)}
                                onFocus={(e) => (e.target as HTMLInputElement).select()}
                                onBlur={() => {
                                  setCharAssignments((prev) => {
                                    const next = [...prev];
                                    next[i] = { ...next[i], agentId: nameDraft.trim() || ca.agentId };
                                    return next;
                                  });
                                  setEditingAgentIndex(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    (e.target as HTMLInputElement).blur();
                                  } else if (e.key === 'Escape') {
                                    setNameDraft(ca.agentId);
                                    setEditingAgentIndex(null);
                                  }
                                }}
                                aria-label={`${t(locale, 'editAgentName')}: ${ca.agentId}`}
                                autoFocus
                                className="w-full sm:w-32 rounded border border-cyan-400 bg-slate-950 px-2 py-1 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none ring-1 ring-cyan-500"
                              />
                            ) : (
                              <button
                                onClick={() => {
                                  setNameDraft(ca.agentId);
                                  setEditingAgentIndex(i);
                                }}
                                className={`flex w-full items-center gap-1.5 rounded border px-2.5 py-1.5 font-mono text-xs font-semibold transition-all sm:w-auto ${isLight ? 'border-slate-300 bg-white text-sky-700 hover:border-sky-400 hover:bg-sky-50' : 'border-slate-600 bg-slate-900/60 text-cyan-300 hover:border-cyan-400 hover:bg-slate-800'}`}
                                title={t(locale, 'editAgentName')}
                                aria-label={`${t(locale, 'editAgentName')}: ${ca.agentId}`}
                              >
                                <span className="truncate">{ca.agentId}</span>
                                <span className="text-[9px] opacity-50">✎</span>
                              </button>
                            )}
                          </div>

                          {/* Custom Name */}
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 w-full sm:w-auto mt-1 sm:mt-0">
                            <label htmlFor={`character-custom-name-${i}`} className={`shrink-0 text-[10px] font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                              {t(locale, 'customNameLabel')}
                            </label>
                            <input
                              id={`character-custom-name-${i}`}
                              type="text"
                              maxLength={24}
                              value={ca.customName ?? ''}
                              onChange={(e) => updateCharAssignment(i, 'customName', e.target.value)}
                              placeholder={t(locale, 'customNameLabel')}
                              className={isLight ? 'w-full sm:w-44 rounded border px-2 py-1 font-mono text-xs text-slate-900 bg-white border-slate-300 focus:border-cyan-400 focus:outline-none' : 'w-full sm:w-44 rounded border px-2 py-1 font-mono text-xs text-white bg-slate-950 border-slate-600 focus:border-cyan-400 focus:outline-none'}
                            />
                          </div>

                          {/* Character Gender */}
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 w-full sm:w-auto mt-1 sm:mt-0">
                            <label htmlFor={`character-gender-${i}`} className={`shrink-0 text-[10px] font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                              {t(locale, 'charLabel')}
                            </label>
                            <select
                              id={`character-gender-${i}`}
                              value={ca.characterType}
                              onChange={(e) => updateCharAssignment(i, 'characterType', e.target.value)}
                              className={isLight ? 'w-full sm:w-24 rounded border px-2 py-1 font-mono text-xs text-slate-900 bg-white border-slate-300 focus:border-cyan-400 focus:outline-none' : 'w-full sm:w-24 rounded border px-2 py-1 font-mono text-xs text-white bg-slate-950 border-slate-600 focus:border-cyan-400 focus:outline-none'}
                            >
                              <option value="male">{t(locale, 'charMale')}</option>
                              <option value="female">{t(locale, 'charFemale')}</option>
                              <option value="neutral">{t(locale, 'charNeutral')}</option>
                            </select>
                          </div>

                          {/* Görünüm stili: klasik LEGO / Matrix / Jedi / Trooper */}
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 w-full sm:w-auto mt-1 sm:mt-0">
                            <label htmlFor={`character-style-${i}`} className={`shrink-0 text-[10px] font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                              {t(locale, 'charStyleLabel')}
                            </label>
                            <select
                              id={`character-style-${i}`}
                              value={ca.characterStyle ?? 'classic'}
                              onChange={(e) => updateCharAssignment(i, 'characterStyle', e.target.value)}
                              className={isLight ? 'w-full sm:w-32 rounded border px-2 py-1 font-mono text-xs text-slate-900 bg-white border-slate-300 focus:border-cyan-400 focus:outline-none' : 'w-full sm:w-32 rounded border px-2 py-1 font-mono text-xs text-white bg-slate-950 border-slate-600 focus:border-cyan-400 focus:outline-none'}
                            >
                              <option value="classic">{t(locale, 'styleClassic')}</option>
                              <option value="matrix">{t(locale, 'styleMatrix')}</option>
                              <option value="jedi">{t(locale, 'styleJedi')}</option>
                              <option value="trooper">{t(locale, 'styleTrooper')}</option>
                            </select>
                          </div>

                          {/* Role (Yetki) - color coded */}
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 w-full sm:w-auto mt-1 sm:mt-0">
                            <label htmlFor={`character-role-${i}`} className={`shrink-0 text-[10px] font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                              {t(locale, 'roleLabel')}
                            </label>
                            <select
                              id={`character-role-${i}`}
                              value={ca.roleTitle}
                              onChange={(e) => updateCharAssignment(i, 'roleTitle', e.target.value)}
                              className={isLight ? 'w-full sm:w-32 rounded border px-2 py-1 font-mono text-xs font-bold text-slate-900 bg-white border-slate-300 focus:border-cyan-400 focus:outline-none' : 'w-full sm:w-32 rounded border px-2 py-1 font-mono text-xs font-bold text-white bg-slate-950 border-slate-600 focus:border-cyan-400 focus:outline-none'}
                            >
                              <option value="generalManager" className={ca.roleTitle === 'generalManager' ? 'text-cyan-400' : ''}>
                                {t(locale, 'roleGeneralManager')}
                              </option>
                              <option value="manager" className={ca.roleTitle === 'manager' ? 'text-emerald-400' : ''}>
                                {t(locale, 'roleManager')}
                              </option>
                              <option value="agent">{t(locale, 'roleAgent')}</option>
                              <option value="subagent">{t(locale, 'roleSubagent')}</option>
                            </select>
                          </div>

                          {/* Task */}
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 w-full sm:w-auto mt-1 sm:mt-0">
                            <label htmlFor={`character-task-${i}`} className={`shrink-0 text-[10px] font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                              {t(locale, 'taskLabel')}
                            </label>
                            <input
                              id={`character-task-${i}`}
                              type="text"
                              maxLength={48}
                              value={ca.task ?? ''}
                              onChange={(e) => updateCharAssignment(i, 'task', e.target.value)}
                              placeholder={t(locale, 'taskPlaceholder')}
                              className={isLight ? 'w-full sm:w-48 rounded border px-2 py-1 font-mono text-xs text-slate-900 bg-white border-slate-300 focus:border-cyan-400 focus:outline-none' : 'w-full sm:w-48 rounded border px-2 py-1 font-mono text-xs text-white bg-slate-950 border-slate-600 focus:border-cyan-400 focus:outline-none'}
                            />
                          </div>

                          {/* Task Completed toggle */}
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 w-full sm:w-auto mt-1 sm:mt-0">
                            <label className={`shrink-0 text-[10px] font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                              {t(locale, 'taskCompletedLabel')}
                            </label>
                            <button
                              aria-label={`${t(locale, 'taskCompletedLabel')}: ${ca.agentId}`}
                              aria-pressed={Boolean(ca.taskCompleted)}
                              onClick={() =>
                                updateCharAssignment(i, 'taskCompleted', String(!ca.taskCompleted))
                              }
                              className={`rounded-lg border px-2 py-1 text-[10px] font-semibold transition cursor-pointer ${
                                ca.taskCompleted
                                  ? 'border-emerald-500 bg-emerald-500/10 text-emerald-400'
                                  : isLight
                                    ? 'border-slate-300 bg-white text-slate-600 hover:border-emerald-500 hover:text-emerald-700'
                                    : 'border-slate-600 bg-slate-900 text-slate-400 hover:border-emerald-500 hover:text-emerald-300'
                              }`}
                              title={t(locale, 'taskCompletedHint')}
                            >
                              {ca.taskCompleted ? '✅' : '⬜'}
                            </button>
                          </div>

                          {/* Remove */}
                          <button onClick={() => removeCharAssignment(i)} aria-label={`${t(locale, 'removeCharacter')}: ${ca.agentId}`} className={`mt-1 self-start rounded border px-2 py-1 text-[10px] transition-all sm:mt-0 sm:self-center ${isLight ? 'border-rose-400 bg-rose-50 text-rose-700 hover:border-rose-500 hover:bg-rose-100' : 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:border-rose-400 hover:bg-rose-500/20'}`}>
                            🗑️
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* Add new agent */}
                    <div className="flex flex-col sm:flex-row gap-2 items-end mt-2">
                      <input
                        type="text"
                        aria-label={t(locale, 'newAgentPlaceholder')}
                        maxLength={24}
                        value={draftChar.agentId}
                        onChange={(e) => setDraftChar({ ...draftChar, agentId: e.target.value })}
                        placeholder={t(locale, 'newAgentPlaceholder')}
                        className={`flex-1 rounded border px-2.5 py-1.5 font-mono text-xs focus:border-cyan-400 focus:outline-none ${isLight ? 'border-slate-300 bg-white text-slate-900' : 'border-slate-600 bg-slate-950 text-white'}`}
                      />
                      <button
                        onClick={addCharAssignment}
                        disabled={!draftChar.agentId.trim()}
                        className={`rounded-lg border px-3 py-1.5 text-[10px] font-semibold transition-all disabled:opacity-40 ${isLight ? 'border-sky-600/40 bg-sky-600/10 text-sky-800 hover:bg-sky-600/20' : 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'}`}
                      >
                        {t(locale, 'addAgent')}
                      </button>
                    </div>

                    <button
                      onClick={resetCharAssignments}
                      className={`mt-2 w-full rounded border px-3 py-1 text-[10px] font-medium transition-all ${isLight ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:border-slate-400' : 'border-slate-600 bg-slate-900/50 text-slate-400 hover:bg-slate-800 hover:border-slate-400'}`}
                    >
                      {t(locale, 'resetChars')}
                    </button>
                  </div>
                </div>
              )}

              {/* TAB: Görünüm */}
              {customizeTab === 'gorunum' && (
                <div className="space-y-5">
                  <div className={isLight ? 'rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm' : 'rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-inner'}>
                    <h3 className={`mb-3 text-sm font-semibold ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>{t(locale, 'themeLabel')}</h3>
                    <div className="flex items-center justify-between pt-1">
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

                  <div className={isLight ? 'rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm' : 'rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-inner'}>
                    <h3 className={`mb-3 text-sm font-semibold ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
                      {t(locale, 'interfaceLanguage')}
                    </h3>
                    <div className="flex gap-2">
                      <button
                        onClick={() => updateSetting('locale', 'tr')}
                        className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                          locale === 'tr'
                            ? isLight
                              ? 'bg-white text-slate-900 shadow-xs ring-1 ring-sky-700/40'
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
                        className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                          locale === 'en'
                            ? isLight
                              ? 'bg-white text-slate-900 shadow-xs ring-1 ring-sky-700/40'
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

                  <div className={isLight ? 'rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm' : 'rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-inner'}>
                    <h3 className={`mb-3 text-sm font-semibold ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>{t(locale, 'windowViewTitle')}</h3>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex flex-col">
                          <span className={`text-xs ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>{t(locale, 'windowViewStatus')}</span>
                          <span className={`text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{t(locale, 'windowViewDetails')}</span>
                        </div>
                        <span className={`text-[10px] font-mono ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
                          {t(locale, 'enabledLabel')}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
            </div>

            {/* Footer */}
            <div className={isLight ? 'border-t border-slate-200 px-6 py-4 flex justify-end gap-2' : 'border-t border-slate-800 px-6 py-4 flex justify-end gap-2'}>
              <button
                onClick={() => setCustomizeOpen(false)}
                className={isLight ? 'rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer bg-sky-600 text-white hover:bg-sky-500' : 'rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer bg-cyan-500 text-slate-950 hover:bg-cyan-400'}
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

      {/* Corner Update Notification Banner (when a newer GitHub Release exists) */}
      <UpdateBanner locale={locale} isLight={isLight} />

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
