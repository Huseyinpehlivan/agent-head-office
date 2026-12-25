import React, { useEffect, useMemo, useRef, useState } from 'react';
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
} from 'lucide-react';
import type {
  AgentNode,
  DetectedAiProcess,
  HookStatusInfo,
  LiveQuotaSnapshot,
  ServerWsMessage,
  SessionState,
} from '@shared/types';
import { AgentFlowGraph, type SelectedItem } from './components/AgentFlowGraph';
import { AnalyticsCharts } from './components/AnalyticsCharts';
import { EventStream } from './components/EventStream';
import { TerminalTab } from './components/TerminalTab';
import { HistoryTab } from './components/HistoryTab';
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

type ActiveTab = 'office' | 'graph' | 'timeline' | 'analytics' | 'events' | 'terminal' | 'history';

const ALL_SESSIONS_ID = '__ALL_LIVE__';

type CustomizeTab = 'genel' | 'bolumler' | 'karakterler' | 'gorunum';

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
        list.push({ id: `team-extra-${k + 1}`, name: `Ajan Ekibi ${k + 1}`, color: SECTION_COLOR_PALETTE[k % SECTION_COLOR_PALETTE.length] });
      }
      list[idx].name = clean;
      return { ...prev, teamSections: list };
    });
  };
  /** Ekip müdürüne (CMD oturumu) ad ver; boş bırakılırsa oturum adı kullanılır.
   *  Aynı zamanda kalıcı slota yazılır → pencere kapanıp açılınca ad geri gelir. */
  const setManagerName = (sessionId: string, name: string) => {
    const clean = name.trim();
    const slot = managerKeys.indexOf(sessionId);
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
    const slot = managerKeys.indexOf(sessionId);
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
    const slot = managerKeys.indexOf(sessionId);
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
    const slot = managerKeys.indexOf(sessionId);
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
            customName: 'Hüseyin',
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
            name: locale === 'tr' ? `Ajan Ekibi: Yeni ${n + 1}` : `Agent Team: New ${n + 1}`,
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

  // Ofis hiyerarşisi: Patron → her CMD ajanı (Claude/Codex/Hermes oturumu) bir Ekip Müdürü → o oturumun alt ajanları ekip üyesi.
  // Tek oturum seçiliyken de aynı yapı kullanılır (1 ekip).
  const activeSession = useMemo(() => {
    if (sessions.length === 0) return null;
    const customBoss = settings.bossName.trim() || DEFAULT_OFFICE_SETTINGS.bossName;

    const unifiedView = activeSessionId === ALL_SESSIONS_ID;
    const picked = unifiedView ? null : sessions.find((s) => s.id === activeSessionId) ?? sessions[0];

    // ── Ekipler = açık CMD pencereleri ──
    // Her açık CMD ajanı (Hermes / Claude / Codex / Gemini süreci) bir Ekip Müdürü olur; önce açılan 1. müdür.
    // Süreç, aynı sağlayıcının en son güncellenen oturumuyla eşleşir; o oturumun API ile açtığı alt ajanlar ekip üyesidir.
    type Team = { sess?: SessionState; proc?: DetectedAiProcess };
    const STALE_MS = 6 * 60 * 60 * 1000;
    // Yalnızca gerçek bir terminal penceresinde (cmd, PowerShell, Windows Terminal, VS Code...) açık CLI'lar
    const isCmdProcess = (p: DetectedAiProcess) =>
      p.active &&
      p.provider !== 'custom' &&
      typeof p.terminal === 'string' &&
      !/--(output|input)-format\s+stream-json/i.test(p.commandLine);
    let teams: Team[];
    if (picked) {
      teams = [{ sess: picked }];
    } else {
      const procs = detectedProcesses.filter(isCmdProcess);
      if (procs.length > 0) {
        const used = new Set<string>();
        const nowTs = Date.now();
        teams = procs.map((proc) => {
          // Yalnızca bu pencere AÇILDIKTAN SONRA etkinlik gösteren oturum bu pencereye aittir (dünkü oturumlar bağlanmaz)
          const openedAt = proc.startedAt ?? proc.firstSeenAt;
          const sess = sessions
            .filter(
              (s) =>
                s.provider === proc.provider &&
                s.source !== 'simulator' &&
                !used.has(s.id) &&
                s.updatedAt >= openedAt - 60_000 &&
                nowTs - s.updatedAt < STALE_MS
            )
            .sort((x, y) => y.updatedAt - x.updatedAt)[0];
          if (sess) used.add(sess.id);
          return { sess, proc };
        });
        // Ofis simülasyonu çalışıyorsa onun da bir müdürü olur
        for (const s of sessions) {
          if (s.source === 'simulator' && s.status === 'running' && !used.has(s.id)) teams.push({ sess: s });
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
        provider: 'claude',
        status: anyRunning ? 'running' : 'completed',
        startedAt: earliest,
        endedAt: anyRunning ? undefined : latest,
        toolIds: [],
        tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      },
    };
    const tools: SessionState['tools'] = {};
    const prompts: SessionState['prompts'] = [];
    const events: SessionState['events'] = [];
    const sameProviderCount: Record<string, number> = {};

    teams.forEach(({ sess, proc }, teamIndex) => {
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
      const profile = picked ? undefined : settings.managerProfiles?.[teamIndex];
      const preferredSectionId = settings.managerTeams?.[key] ?? profile?.sectionId;
      const preferredIdx =
        preferredSectionId
          ? settings.teamSections.findIndex((s) => s.id === preferredSectionId)
          : -1;
      const section =
        preferredIdx >= 0 ? settings.teamSections[preferredIdx] : settings.teamSections[teamIndex];
      const teamName = section?.name ?? `${locale === 'tr' ? 'Ajan Ekibi' : 'Agent Team'} ${teamIndex + 1}`;
      const teamColor = section?.color ?? SECTION_COLOR_PALETTE[teamIndex % SECTION_COLOR_PALETTE.length];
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
        teamIndex,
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
    const base = picked ?? sourceList[0] ?? sessions[0];

    return {
      id: picked?.id ?? ALL_SESSIONS_ID,
      projectName: picked
        ? picked.projectName
        : locale === 'tr'
          ? 'Tüm Aktif AI Ofisi'
          : 'All Active AI Office',
      cwd: picked?.cwd,
      source: base.source,
      provider: base.provider,
      model: picked?.model,
      status: anyRunning ? 'running' : 'completed',
      startedAt: earliest,
      updatedAt: latest,
      endedAt: anyRunning ? undefined : latest,
      contextTokens: Math.max(0, ...sourceList.map((s) => s.contextTokens || 0)),
      reportedCostUsd: picked?.reportedCostUsd,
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
    detectedProcesses,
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

  const managerKeys = useMemo(() => managerList.map((m) => m.sessionId), [managerList]);

  // Yeni müdür penceresi açıldığında oturum kimliğine bağlı sabit bir ekip bölümü ata.
  // Bu sayfa müdür penceresi kapanıp yeniden açıldığında diğer müdürlerin rengi/numarası değişmez.
  useEffect(() => {
    let changed = false;
    const next = { ...settings.managerTeams };
    managerList.forEach((m, idx) => {
      if (!next[m.sessionId] && !processedManagerRef.current.has(m.sessionId)) {
        // Kalıcı slotta bölüm kuralı varsa onu kullan, yoksa kimliğe göre sabit seç
        const savedSection = settings.managerProfiles?.[idx]?.sectionId;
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
      <label className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">{props.label}</label>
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

  const activeCmdCount = detectedProcesses.filter((p) => p.active).length;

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
        className={`relative z-20 flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2 backdrop-blur-xl transition-colors ${
          isLight ? 'border-slate-200 bg-white/95' : 'border-slate-800/80 bg-[#0b0f18]/95'
        }`}
      >
        {/* Marka */}
        <div className="mr-1 flex items-center gap-2.5">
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
            </div>
            <p className={`hidden text-[10px] sm:block ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {settings.officeSubtitle.trim() || t(locale, 'brandSubtitle')}
            </p>
          </div>
        </div>

        {/* Oturum seçici */}
        <select
          value={activeSessionId}
          onChange={(e) => {
            setActiveSessionId(e.target.value);
            setSelected(null);
          }}
          className={`h-9 max-w-[230px] rounded-xl border px-2.5 font-mono text-[11px] focus:outline-none ${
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
                🏢 {locale === 'tr' ? `Tüm Ofis (${activeCmdCount} aktif CMD)` : `All Office (${activeCmdCount} active CMD)`}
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

        {/* Canlı limit özeti (Claude Code statusLine) — her sekmede görünür */}
        {liveQuota ? (
          <div
            className={`flex h-9 items-center gap-2.5 rounded-xl border px-2.5 ${
              isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/70'
            }`}
            title={locale === 'tr' ? 'Claude Code canlı limitleri' : 'Claude Code live limits'}
          >
            <Gauge className={`h-3.5 w-3.5 ${isLight ? 'text-sky-600' : 'text-cyan-400'}`} />
            {quotaChip(locale === 'tr' ? '5sa' : '5h', liveQuota.fiveHourPct, liveQuota.fiveHourResetsAt, 'bg-cyan-400')}
            {quotaChip(locale === 'tr' ? '7g' : '7d', liveQuota.sevenDayPct, liveQuota.sevenDayResetsAt, 'bg-indigo-400')}
            {typeof liveQuota.contextUsedPct === 'number' ? (
              <span className={`font-mono text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {locale === 'tr' ? 'bağlam' : 'ctx'}{' '}
                <span className={`font-bold ${isLight ? 'text-violet-700' : 'text-violet-300'}`}>
                  %{Math.round(liveQuota.contextUsedPct)}
                </span>
              </span>
            ) : null}
            {typeof liveQuota.sessionCostUsd === 'number' ? (
              <span
                className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                  isLight
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                    : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                }`}
              >
                ${liveQuota.sessionCostUsd.toFixed(2)}
              </span>
            ) : null}
          </div>
        ) : null}

        {/* Sağ araç çubuğu */}
        <div className="ml-auto flex items-center gap-1.5">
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
                  { id: 'graph', label: t(locale, 'tabGraph'), icon: GitBranch },
                  { id: 'timeline', label: t(locale, 'tabTimeline'), icon: GanttChartSquare },
                  { id: 'analytics', label: t(locale, 'tabAnalytics'), icon: BarChart3 },
                  { id: 'events', label: t(locale, 'tabEvents'), icon: ScrollText },
                  { id: 'terminal', label: 'Terminal', icon: Monitor },
                  { id: 'history', label: 'Geçmişler', icon: Clock },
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

            <div className="ml-auto hidden items-center gap-1.5 py-1 lg:flex">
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
                  onRenameDesk={setDeskName}
                  onRenameSection={setSectionName}
                />
              )}
              {activeTab === 'graph' && (
                <AgentFlowGraph
                  session={activeSession}
                  now={now}
                  selected={selected}
                  onSelect={setSelected}
                  locale={locale}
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

      {/* Office Customization Modal — Modernized */}
      {customizeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div
            className={`max-h-[92vh] w-full max-w-2xl flex flex-col rounded-3xl border shadow-2xl ${
              isLight ? 'border-slate-200 bg-white text-slate-900' : 'border-slate-800 bg-[#0d111a] text-slate-100'
            }`}
          >
            {/* Header */}
            <div className={isLight ? 'flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4 rounded-t-3xl' : 'flex items-center justify-between border-b border-slate-800 bg-slate-950/70 px-6 py-4 rounded-t-3xl'}>
              <div className="flex items-center gap-3">
                <div className={isLight ? 'flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600' : 'flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400'}>
                  <SlidersHorizontal className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold tracking-tight">{t(locale, 'customizeOffice')}</h2>
                  <p className="text-[10px] text-slate-500">Ofis düzeni, renkler ve ayarlarınızı yapılandırın.</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setSettings({ ...DEFAULT_OFFICE_SETTINGS });
                  setCharAssignments([...DEFAULT_CHARACTER_ASSIGNMENTS]);
                  setHexDraft1(DEFAULT_OFFICE_SETTINGS.bannerColor1);
                  setHexDraft2(DEFAULT_OFFICE_SETTINGS.bannerColor2);
                }}
                className={isLight ? 'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px] font-semibold transition cursor-pointer text-slate-500 hover:bg-slate-100 hover:text-slate-900' : 'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px] font-semibold transition cursor-pointer text-slate-400 hover:bg-slate-800 hover:text-slate-200'}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t(locale, 'resetDefaults')}
              </button>
            </div>

            {/* Tab Strip */}
            <div className={isLight ? 'flex gap-1 border-b border-slate-200 bg-white px-6 py-2' : 'flex gap-1 border-b border-slate-800 bg-slate-950/40 px-6 py-2'}>
              {[
                { id: 'genel' as CustomizeTab, label: 'Genel', icon: Building2 },
                { id: 'bolumler' as CustomizeTab, label: 'Bölümler', icon: LayoutGrid },
                { id: 'karakterler' as CustomizeTab, label: 'Karakterler', icon: User },
                { id: 'gorunum' as CustomizeTab, label: 'Görünüm', icon: Monitor },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setCustomizeTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 text-[10px] font-semibold transition-all ${
                    customizeTab === tab.id
                      ? isLight
                        ? 'bg-white border-b-2 border-sky-600 text-sky-700 shadow-sm'
                        : 'bg-cyan-500/10 border-b-2 border-cyan-400 text-cyan-300 shadow-sm'
                      : isLight
                        ? 'text-slate-500 hover:text-slate-700 hover:bg-slate-100'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                  }`}
                >
                  <tab.icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* TAB: Genel */}
              {customizeTab === 'genel' && (
                <div className="space-y-5">
                  <div className={isLight ? 'rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm' : 'rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-inner'}>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">Ofis & Patron</h3>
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
                      {inputField({
                        id: 'signboardSubtitle',
                        label: t(locale, 'signboardSubtitleLabel'),
                        value: settings.signboardSubtitle,
                        onChange: (e) => updateSetting('signboardSubtitle', e.target.value),
                        placeholder: t(locale, 'signboardSubtitlePlaceholder'),
                        maxLength: 48,
                      })}
                      <div className="space-y-1">
                        <label className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
                          {t(locale, 'bossCharLabel')} — {t(locale, 'genderLabel')}
                        </label>
                        <select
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
                        <label className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
                          {t(locale, 'bossCharLabel')} — {t(locale, 'charStyleLabel')}
                        </label>
                        <select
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
                    <p className="mt-2 text-[10px] text-slate-500">
                      {locale === 'tr'
                        ? 'Ofis adı hem üst menüde hem 3D duvar tabelasında görünür. Boş bırakılan alt başlıklar dile göre varsayılan metni kullanır.'
                        : 'The office name appears in the header and on the 3D wall sign. Empty subtitles fall back to the locale default.'}
                    </p>
                  </div>

                  <div className={isLight ? 'rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm' : 'rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-inner'}>
                    <div className="flex items-center gap-2 mb-3">
                      <Flag className="h-3.5 w-3.5 text-rose-500" />
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t(locale, 'countryFlagLabel')}</h3>
                    </div>
                    <select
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
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t(locale, 'twoColorFlagLabel')}</h3>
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
                        <span className="text-[10px] text-slate-500">{t(locale, 'color1Label')}</span>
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
                            className={`w-full rounded-lg border px-2.5 py-2 font-mono text-xs uppercase focus:outline-none transition-all ${
                              isLight
                                ? 'border-slate-300 bg-white text-slate-900 focus:border-sky-500'
                                : 'border-slate-700 bg-slate-900 text-white focus:border-cyan-400'
                            }`}
                          />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <span className="text-[10px] text-slate-500">{t(locale, 'color2Label')}</span>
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
                      <span className="mb-2 block text-[10px] uppercase tracking-wider opacity-60">{t(locale, 'quickPresets')}</span>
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
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t(locale, 'quotaSettingsTitle')}</h3>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <label className="mb-1 block text-[10px] opacity-70">{t(locale, 'hourlyLimitLabel')}</label>
                        <input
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
                        <label className="mb-1 block text-[10px] opacity-70">{t(locale, 'weeklyLimitLabel')}</label>
                        <input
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
                        <label className="mb-1 block text-[10px] opacity-70">{t(locale, 'contextLimitLabel')}</label>
                        <select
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
                    <p className="mb-4 text-[11px] text-slate-500">{t(locale, 'sectionsDesc')}</p>

                    {/* Yönetim + Direktörlük */}
                    <div className="grid grid-cols-1 gap-3">
                      {([
                        { key: 'mgmtSectionName' as const, label: t(locale, 'mgmtSectionLabel'), color: '#f59e0b', desks: [LEAD_DESK_KEYS.patron] },
                        { key: 'mgrSectionName' as const, label: t(locale, 'mgrSectionLabel'), color: '#94a3b8', desks: [] as string[] },
                      ]).map((sec) => (
                        <div
                          key={sec.key}
                          className={`rounded-xl border p-3 ${isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-950/60'}`}
                          style={{ borderLeft: `4px solid ${sec.color}` }}
                        >
                          <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-500">{sec.label}</label>
                          <input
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
                            style={{ borderLeft: `4px solid ${m.teamColor ?? '#34d399'}` }}
                          >
                            <span
                              className="shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold"
                              style={{ backgroundColor: `${m.teamColor ?? '#34d399'}26`, color: m.teamColor ?? '#34d399' }}
                            >
                              {(m.teamIndex ?? 0) + 1}. {t(locale, 'teamManagerLabel')}
                            </span>
                            <input
                              value={settings.managerNames[m.sessionId] ?? ''}
                              placeholder={sessions.find((s) => s.id === m.sessionId)?.projectName ?? m.name}
                              maxLength={32}
                              onChange={(e) => setManagerName(m.sessionId, e.target.value)}
                              className={`min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold focus:outline-none ${
                                isLight ? 'border-slate-300 bg-slate-50 text-slate-900 focus:border-sky-500' : 'border-slate-700 bg-slate-900 text-white focus:border-cyan-400'
                              }`}
                            />
                            <select
                              value={selectedSectionId}
                              onChange={(e) => setManagerTeam(m.sessionId, e.target.value)}
                              className="rounded-lg border border-slate-600 px-2 py-1 text-[10px] text-slate-300 focus:border-cyan-400 focus:outline-none bg-slate-900/50"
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
                              value={settings.managerProfiles?.[m.teamIndex ?? 0]?.gender ?? 'neutral'}
                              onChange={(e) => setManagerGender(m.sessionId, e.target.value as CharacterType)}
                              title={t(locale, 'genderLabel')}
                              className="rounded-lg border border-slate-600 px-2 py-1 text-[10px] text-slate-300 focus:border-cyan-400 focus:outline-none bg-slate-900/50"
                            >
                              <option value="neutral">{t(locale, 'charNeutral')}</option>
                              <option value="male">{t(locale, 'charMale')}</option>
                              <option value="female">{t(locale, 'charFemale')}</option>
                            </select>
                            {/* Müdür karakter stili: klasik / Matrix / Jedi / Trooper */}
                            <select
                              value={settings.managerProfiles?.[m.teamIndex ?? 0]?.style ?? 'classic'}
                              onChange={(e) => setManagerStyle(m.sessionId, e.target.value as CharacterStyle)}
                              title={t(locale, 'charStyleLabel')}
                              className="rounded-lg border border-slate-600 px-2 py-1 text-[10px] text-slate-300 focus:border-cyan-400 focus:outline-none bg-slate-900/50"
                            >
                              <option value="classic">{t(locale, 'styleClassic')}</option>
                              <option value="matrix">{t(locale, 'styleMatrix')}</option>
                              <option value="jedi">{t(locale, 'styleJedi')}</option>
                              <option value="trooper">{t(locale, 'styleTrooper')}</option>
                            </select>
                            <span className="shrink-0 text-[10px] text-slate-500">{m.teamName}</span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Ajan ekipleri */}
                    <div className="mt-5 mb-2 flex items-center justify-between">
                      <span className={`text-[11px] font-semibold ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>{t(locale, 'teamSectionsLabel')}</span>
                      <button
                        onClick={addTeamSection}
                        className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-400 hover:bg-cyan-500/20 cursor-pointer"
                      >
                        + {t(locale, 'addSection')}
                      </button>
                    </div>
                    <div className="space-y-3">
                      {settings.teamSections.map((sec, idx) => (
                        <div
                          key={sec.id}
                          className={`rounded-xl border p-3 ${isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-950/60'}`}
                          style={{ borderLeft: `4px solid ${sec.color}` }}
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
                              value={sec.color}
                              onChange={(e) => updateTeamSection(idx, { color: e.target.value })}
                              className="h-7 w-9 shrink-0 cursor-pointer rounded border border-slate-500/40 bg-transparent p-0.5"
                            />
                            <input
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
                              className="rounded-md border border-slate-600 px-2 py-1 text-xs text-slate-400 hover:border-cyan-400 hover:text-cyan-300 disabled:opacity-30 cursor-pointer"
                            >
                              ↑
                            </button>
                            <button
                              onClick={() => moveTeamSection(idx, 1)}
                              disabled={idx === settings.teamSections.length - 1}
                              title={t(locale, 'moveDown')}
                              className="rounded-md border border-slate-600 px-2 py-1 text-xs text-slate-400 hover:border-cyan-400 hover:text-cyan-300 disabled:opacity-30 cursor-pointer"
                            >
                              ↓
                            </button>
                            <button
                              onClick={() => removeTeamSection(idx)}
                              disabled={settings.teamSections.length <= 1}
                              title={t(locale, 'removeSection')}
                              className="rounded-md border border-rose-500/40 px-2 py-1 text-xs text-rose-400 hover:bg-rose-500/10 disabled:opacity-30 cursor-pointer"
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
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">{t(locale, 'charPanelTitle')}</h3>
                    <p className="mb-4 text-[10px] text-slate-400">{t(locale, 'charPanelDesc')}</p>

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
                            <label className="text-[10px] font-medium text-slate-400 shrink-0">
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
                                autoFocus
                                className="w-full sm:w-32 rounded border border-cyan-400 bg-slate-950 px-2 py-1 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none ring-1 ring-cyan-500"
                              />
                            ) : (
                              <button
                                onClick={() => {
                                  setNameDraft(ca.agentId);
                                  setEditingAgentIndex(i);
                                }}
                                className="flex items-center gap-1.5 w-full sm:w-auto rounded border border-slate-600 px-2.5 py-1.5 font-mono text-xs font-semibold text-cyan-300 bg-slate-900/60 hover:border-cyan-400 hover:bg-slate-800 transition-all"
                                title="İsme tıklayarak düzenleyin"
                              >
                                <span className="truncate">{ca.agentId}</span>
                                <span className="text-[9px] opacity-50">✎</span>
                              </button>
                            )}
                          </div>

                          {/* Custom Name */}
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 w-full sm:w-auto mt-1 sm:mt-0">
                            <label className="text-[10px] font-medium text-slate-400 shrink-0">
                              {t(locale, 'customNameLabel')}
                            </label>
                            <input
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
                            <label className="text-[10px] font-medium text-slate-400 shrink-0">
                              {t(locale, 'charLabel')}
                            </label>
                            <select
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
                            <label className="text-[10px] font-medium text-slate-400 shrink-0">
                              {t(locale, 'charStyleLabel')}
                            </label>
                            <select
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
                            <label className="text-[10px] font-medium text-slate-400 shrink-0">
                              {t(locale, 'roleLabel')}
                            </label>
                            <select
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
                            <label className="text-[10px] font-medium text-slate-400 shrink-0">
                              {t(locale, 'taskLabel')}
                            </label>
                            <input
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
                            <label className="text-[10px] font-medium text-slate-400 shrink-0">
                              {t(locale, 'taskCompletedLabel')}
                            </label>
                            <button
                              onClick={() =>
                                updateCharAssignment(i, 'taskCompleted', String(!ca.taskCompleted))
                              }
                              className={`rounded-lg border px-2 py-1 text-[10px] font-semibold transition cursor-pointer ${
                                ca.taskCompleted
                                  ? 'border-emerald-500 bg-emerald-500/10 text-emerald-400'
                                  : 'border-slate-600 bg-slate-900 text-slate-400 hover:border-emerald-500 hover:text-emerald-300'
                              }`}
                              title={t(locale, 'taskCompletedHint')}
                            >
                              {ca.taskCompleted ? '✅' : '⬜'}
                            </button>
                          </div>

                          {/* Remove */}
                          <button onClick={() => removeCharAssignment(i)} className="mt-1 sm:mt-0 self-start sm:self-center rounded border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-[10px] text-rose-300 hover:bg-rose-500/20 hover:border-rose-400 transition-all">
                            🗑️
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* Add new agent */}
                    <div className="flex flex-col sm:flex-row gap-2 items-end mt-2">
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
                        className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-40 transition-all cursor-pointer"
                      >
                        Ajan Ekle
                      </button>
                    </div>

                    <button
                      onClick={resetCharAssignments}
                      className="mt-2 w-full rounded border border-slate-600 bg-slate-900/50 px-3 py-1 text-[10px] font-medium text-slate-400 hover:bg-slate-800 hover:border-slate-400 transition-all cursor-pointer"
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
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">Tema</h3>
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

                  <div className={isLight ? 'rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm' : 'rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-inner'}>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">Dil</h3>
                    <div className="flex gap-2">
                      <button
                        onClick={() => updateSetting('locale', 'tr')}
                        className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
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
                        className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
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

                  <div className={isLight ? 'rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm' : 'rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-inner'}>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">Pencere Görünümü</h3>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-500">Camdan İstanbul Boğacı</span>
                        <span className="text-[10px] font-mono text-slate-400">Aktif (sol &amp; sağ kıyı, köprüler, Galata Kulesi)</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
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
