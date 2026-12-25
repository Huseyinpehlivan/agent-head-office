export type HookEventName =
  | 'SessionStart'
  | 'SessionEnd'
  | 'UserPromptSubmit'
  | 'PreToolUse'
  | 'PostToolUse'
  | 'PostToolUseFailure'
  | 'SubagentStart'
  | 'SubagentStop'
  | 'Notification'
  | 'Stop';

export type NodeStatus = 'running' | 'completed' | 'failed' | 'idle';

export type CharacterType = 'male' | 'female' | 'neutral';

/** Karakter görünüm stili: klasik LEGO minifig veya özel temalar */
export type CharacterStyle = 'classic' | 'matrix' | 'jedi' | 'trooper';

export type AgentRole =
  | 'generalManager'
  | 'manager'
  | 'agent'
  | 'subagent';

export type EventSource = 'hook' | 'transcript' | 'simulator' | 'process';

export type AgentProvider = 'claude' | 'codex' | 'hermes' | 'gemini' | 'custom';

export interface CustomAiExecutable {
  id: string;
  label: string;
  /** Full path (e.g. D:\AI\my-agent.exe) or executable filename (e.g. my-agent.exe, goose) */
  executablePath: string;
  provider: AgentProvider;
  addedAt: number;
  /** True when executablePath points to an existing file on disk (informational) */
  exists?: boolean;
}

export interface DetectedAiProcess {
  pid: number;
  name: string;
  provider: AgentProvider;
  label: string;
  commandLine: string;
  firstSeenAt: number;
  lastSeenAt: number;
  active: boolean;
  /** İşletim sistemine göre sürecin açıldığı an (açılış sırası = müdür numarası) */
  startedAt?: number;
  /**
   * Sürecin çalıştığı terminal penceresi (cmd, powershell, WindowsTerminal, Code...).
   * null = terminal penceresi yok (ör. masaüstü uygulamasının arka plan süreci); undefined = bilinmiyor.
   */
  terminal?: string | null;
}

export interface IncomingTelemetryEvent {
  id?: string;
  timestamp?: number;
  sessionId: string;
  eventName: HookEventName;
  source?: EventSource;
  provider?: AgentProvider;
  cwd?: string;
  projectName?: string;
  agentId?: string;
  parentAgentId?: string;
  agentType?: string;
  agentName?: string;
  toolUseId?: string;
  toolName?: string;
  toolInput?: Record<string, unknown> | string;
  toolOutput?: string;
  error?: string;
  prompt?: string;
  message?: string;
  messageId?: string;
  model?: string;
  contextTokens?: number;
  reportedCostUsd?: number;
  tokens?: {
    input?: number;
    output?: number;
    cacheRead?: number;
    cacheWrite?: number;
  };
  durationMs?: number;
  raw?: Record<string, unknown>;
}

export interface TelemetryEvent extends IncomingTelemetryEvent {
  id: string;
  timestamp: number;
  source: EventSource;
  provider: AgentProvider;
}

export interface ToolExecutionNode {
  id: string;
  sessionId: string;
  agentId: string;
  toolName: string;
  status: NodeStatus;
  startedAt: number;
  endedAt?: number;
  durationMs?: number;
  summary: string;
  input?: Record<string, unknown> | string;
  output?: string;
  error?: string;
}

export interface AgentNode {
  id: string;
  sessionId: string;
  parentAgentId: string | null;
  name: string;
  agentType: string;
  role: 'main' | 'subagent';
  provider: AgentProvider;
  status: NodeStatus;
  startedAt: number;
  endedAt?: number;
  durationMs?: number;
  prompt?: string;
  lastMessage?: string;
  model?: string;
  toolIds: string[];
  tokens: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
  };
  /** Karakter cinsiyeti: erkek/kadın/nötr — 3D model seçimi için */
  characterType?: CharacterType;
  /** Görünüm stili (klasik LEGO / Matrix ajanı / Jedi / Trooper) */
  characterStyle?: CharacterStyle;
  /** Yetki rolü: direktör, genel müdür, müdür, ajan, alt ajan */
  roleTitle?: AgentRole;
  /** Özel isim (boşsa varsayılan ad kullanılır) */
  customName?: string | null;
  /** Ajanın mevcut görevi / görevi (3D ofis balonu ve panelde gösterilir) */
  task?: string | null;
  /** Görev tamamlandı işareti (kullanıcı tarafından manuel işaretlenebilir) */
  taskCompleted?: boolean;
  /** Ofis ekip numarası (0 tabanlı): CMD ajanı = o ekibin müdürü, alt ajanları ekip üyesi */
  teamIndex?: number;
  /** Ekip adı ve rengi (ayarlardaki bölümden) */
  teamName?: string;
  teamColor?: string;
  /** Ekip üyeleri için: bağlı oldukları müdürün adı ve kimliği */
  managerName?: string;
  managerId?: string;
}

export interface SessionState {
  id: string;
  projectName: string;
  cwd?: string;
  source: EventSource;
  provider: AgentProvider;
  model?: string;
  status: NodeStatus;
  startedAt: number;
  updatedAt: number;
  endedAt?: number;
  contextTokens: number;
  reportedCostUsd?: number;
  prompts: Array<{ id: string; text: string; timestamp: number }>;
  agents: Record<string, AgentNode>;
  tools: Record<string, ToolExecutionNode>;
  events: TelemetryEvent[];
}

export interface ToolStat {
  toolName: string;
  count: number;
  failed: number;
  running: number;
  avgDurationMs: number;
  totalDurationMs: number;
}

export interface SessionMetrics {
  totalAgents: number;
  activeAgents: number;
  totalTools: number;
  runningTools: number;
  failedTools: number;
  successRate: number;
  avgToolDurationMs: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCacheReadTokens: number;
  totalCacheWriteTokens: number;
  contextTokens: number;
  estimatedCostUsd: number;
  toolStats: ToolStat[];
}

export interface ProviderDetectionInfo {
  provider: AgentProvider;
  installed: boolean;
  dirPath: string;
  dirExists: boolean;
  discoveredFiles: number;
  hookConfigured: boolean;
  configPath?: string;
}

export interface HookStatusInfo {
  settingsPath: string;
  relayScriptPath: string;
  installed: boolean;
  configuredEvents: string[];
  claudeProjectsDir: string;
  claudeProjectsExists: boolean;
  discoveredTranscripts: number;
  providers: {
    claude: ProviderDetectionInfo;
    codex: ProviderDetectionInfo;
    hermes: ProviderDetectionInfo;
  };
}

export interface LiveQuotaSnapshot {
  source: 'claude-statusline' | 'bedrock-ledger';
  updatedAt: number;
  sessionId?: string;
  modelName?: string;
  fiveHourPct?: number;
  fiveHourResetsAt?: number;
  sevenDayPct?: number;
  sevenDayResetsAt?: number;
  contextUsedPct?: number;
  contextWindowSize?: number;
  contextUsedTokens?: number;
  sessionCostUsd?: number;
  bedrockTotalCreditUsd?: number;
  bedrockSpentUsd?: number;
  bedrockRemainingUsd?: number;
}

export interface UpdateCheckInfo {
  currentVersion: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  releaseUrl: string;
  releaseName?: string;
  publishedAt?: string;
  checkedAt: number;
  canSelfUpdate: boolean;
  updating?: boolean;
}

export interface ServerSnapshotMessage {
  type: 'snapshot';
  sessions: SessionState[];
  hookStatus: HookStatusInfo;
  detectedProcesses: DetectedAiProcess[];
  liveQuota: LiveQuotaSnapshot | null;
  serverInfo: {
    port: number;
    version: string;
    startedAt: number;
  };
}

export interface ServerQuotaUpdateMessage {
  type: 'quota_update';
  liveQuota: LiveQuotaSnapshot;
}

export interface ServerProcessesUpdateMessage {
  type: 'processes_update';
  detectedProcesses: DetectedAiProcess[];
}

export interface ServerSessionUpdateMessage {
  type: 'session_update';
  session: SessionState;
  latestEvent?: TelemetryEvent;
}

export interface ServerClearMessage {
  type: 'cleared';
}

export type ServerWsMessage =
  | ServerSnapshotMessage
  | ServerQuotaUpdateMessage
  | ServerProcessesUpdateMessage
  | ServerSessionUpdateMessage
  | ServerClearMessage;
