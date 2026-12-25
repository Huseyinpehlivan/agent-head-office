import crypto from 'node:crypto';
import path from 'node:path';
import type {
  AgentNode,
  AgentProvider,
  HookEventName,
  IncomingTelemetryEvent,
  SessionMetrics,
  SessionState,
  TelemetryEvent,
  ToolExecutionNode,
  ToolStat,
} from '../shared/types.js';

const MAX_EVENTS_PER_SESSION = 300;
const MAX_SESSIONS = 30;
const MAX_PROMPTS_PER_SESSION = 100;
const MAX_TOOLS_PER_SESSION = 400;

/** Ağır alanları kırpar — oturum bellekte şişmesin (WS yayınları da küçük kalsın) */
function clampString(value: string | undefined, max: number): string | undefined {
  if (!value) return value;
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function compactToolInput(
  input: Record<string, unknown> | string | undefined
): Record<string, unknown> | string | undefined {
  if (input === undefined) return undefined;
  if (typeof input === 'string') return clampString(input, 1200);
  try {
    const serialized = JSON.stringify(input);
    if (serialized.length <= 1500) return input;
    const compact: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      if (typeof value === 'string') {
        compact[key] = clampString(value, 400);
      } else if (value === null || typeof value === 'number' || typeof value === 'boolean') {
        compact[key] = value;
      } else {
        compact[key] = clampString(JSON.stringify(value), 400);
      }
    }
    return compact;
  } catch {
    return undefined;
  }
}

function compactEvent(event: TelemetryEvent): TelemetryEvent {
  const copy: TelemetryEvent = { ...event };
  delete (copy as { raw?: unknown }).raw;
  copy.toolOutput = clampString(copy.toolOutput, 1200);
  copy.error = clampString(copy.error, 500);
  copy.prompt = clampString(copy.prompt, 600);
  copy.message = clampString(copy.message, 600);
  if (copy.toolInput !== undefined) {
    copy.toolInput = compactToolInput(copy.toolInput);
  }
  return copy;
}

export function summarizeToolInput(toolName: string, input: Record<string, unknown> | string | undefined): string {
  if (!input) return toolName;
  if (typeof input === 'string') return truncate(input, 72);

  const filePath =
    (typeof input.file_path === 'string' && input.file_path) ||
    (typeof input.path === 'string' && input.path) ||
    (typeof input.notebook_path === 'string' && input.notebook_path);
  if (filePath) {
    const normalized = filePath.replace(/\\/g, '/');
    const parts = normalized.split('/');
    return truncate(parts.slice(-2).join('/'), 64);
  }

  if (typeof input.command === 'string') {
    return truncate(input.command.trim(), 72);
  }
  if (typeof input.pattern === 'string') {
    return truncate(`/${input.pattern}/`, 64);
  }
  if (typeof input.query === 'string') {
    return truncate(input.query, 64);
  }
  if (typeof input.url === 'string') {
    return truncate(input.url, 64);
  }
  if (typeof input.description === 'string') {
    return truncate(input.description, 64);
  }
  if (typeof input.prompt === 'string') {
    return truncate(input.prompt, 64);
  }

  const keys = Object.keys(input);
  if (keys.length === 0) return toolName;
  const firstVal = input[keys[0]];
  return truncate(`${keys[0]}: ${typeof firstVal === 'string' ? firstVal : JSON.stringify(firstVal)}`, 64);
}

export function truncate(text: string, maxLen = 120): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

export function normalizeHookPayload(
  raw: Record<string, unknown>,
  providerHint?: AgentProvider
): IncomingTelemetryEvent {
  // Detect Codex CLI `notify` payload shape (`thread-id`, `turn-id`, `last-assistant-message`)
  const isCodexNotify =
    typeof raw['thread-id'] === 'string' ||
    typeof raw['turn-id'] === 'string' ||
    raw.type === 'agent-turn-complete';

  const provider: AgentProvider =
    providerHint ??
    (typeof raw.provider === 'string'
      ? (raw.provider as AgentProvider)
      : isCodexNotify
        ? 'codex'
        : 'claude');

  if (isCodexNotify) {
    const threadId = String(raw['thread-id'] ?? raw.session_id ?? 'codex-session');
    const cwd = typeof raw.cwd === 'string' ? raw.cwd : undefined;
    const inputs = Array.isArray(raw['input-messages']) ? raw['input-messages'] : [];
    const lastMsg =
      typeof raw['last-assistant-message'] === 'string'
        ? raw['last-assistant-message']
        : undefined;
    return {
      timestamp: Date.now(),
      sessionId: `codex-${threadId}`,
      eventName: raw.type === 'agent-turn-complete' ? 'Stop' : 'Notification',
      source: 'hook',
      provider: 'codex',
      cwd,
      projectName: cwd ? path.basename(cwd) : 'codex-session',
      prompt: typeof inputs[inputs.length - 1] === 'string' ? String(inputs[inputs.length - 1]) : undefined,
      message: lastMsg,
      raw,
    };
  }

  const hookName = String(
    raw.hook_event_name ?? raw.eventName ?? raw.event ?? 'Notification'
  ) as HookEventName;

  const sessionId = String(raw.session_id ?? raw.sessionId ?? `${provider}-session`);
  const cwd = typeof raw.cwd === 'string' ? raw.cwd : undefined;
  const projectName =
    typeof raw.projectName === 'string'
      ? raw.projectName
      : cwd
        ? path.basename(cwd)
        : `${provider}-session`;

  const toolInput =
    (raw.tool_input as Record<string, unknown> | string | undefined) ??
    (raw.toolInput as Record<string, unknown> | string | undefined);

  const rawOutput = raw.tool_response ?? raw.toolOutput ?? raw.response;
  let toolOutput: string | undefined;
  if (typeof rawOutput === 'string') {
    toolOutput = rawOutput.slice(0, 4000);
  } else if (rawOutput && typeof rawOutput === 'object') {
    toolOutput = JSON.stringify(rawOutput, null, 2).slice(0, 4000);
  }

  const rawError = raw.error ?? raw.tool_error;
  const error = typeof rawError === 'string' ? rawError : rawError ? JSON.stringify(rawError) : undefined;

  return {
    id: typeof raw.id === 'string' ? raw.id : undefined,
    timestamp: typeof raw.timestamp === 'number' ? raw.timestamp : Date.now(),
    sessionId,
    eventName: hookName,
    source: (raw.source as IncomingTelemetryEvent['source']) ?? 'hook',
    provider,
    cwd,
    projectName,
    agentId:
      typeof raw.agent_id === 'string'
        ? raw.agent_id
        : typeof raw.agentId === 'string'
          ? raw.agentId
          : undefined,
    parentAgentId:
      typeof raw.parent_agent_id === 'string'
        ? raw.parent_agent_id
        : typeof raw.parentAgentId === 'string'
          ? raw.parentAgentId
          : undefined,
    agentType:
      typeof raw.agent_type === 'string'
        ? raw.agent_type
        : typeof raw.agentType === 'string'
          ? raw.agentType
          : typeof raw.subagent_type === 'string'
            ? raw.subagent_type
            : undefined,
    agentName:
      typeof raw.agent_name === 'string'
        ? raw.agent_name
        : typeof raw.agentName === 'string'
          ? raw.agentName
          : undefined,
    toolUseId:
      typeof raw.tool_use_id === 'string'
        ? raw.tool_use_id
        : typeof raw.toolUseId === 'string'
          ? raw.toolUseId
          : undefined,
    toolName:
      typeof raw.tool_name === 'string'
        ? raw.tool_name
        : typeof raw.toolName === 'string'
          ? raw.toolName
          : undefined,
    toolInput,
    toolOutput,
    error,
    prompt:
      typeof raw.prompt === 'string'
        ? raw.prompt
        : typeof raw.user_prompt === 'string'
          ? raw.user_prompt
          : undefined,
    message:
      typeof raw.message === 'string'
        ? raw.message
        : typeof raw.last_assistant_message === 'string'
          ? raw.last_assistant_message
          : undefined,
    model: typeof raw.model === 'string' ? raw.model : undefined,
    tokens: raw.tokens as IncomingTelemetryEvent['tokens'],
    durationMs: typeof raw.durationMs === 'number' ? raw.durationMs : undefined,
    raw,
  };
}

function getModelPricingPerMillion(model?: string): {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
} {
  const m = (model ?? '').toLowerCase();
  if (m.includes('opus')) {
    return { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 };
  }
  if (m.includes('haiku')) {
    return { input: 0.8, output: 4, cacheRead: 0.08, cacheWrite: 1.0 };
  }
  if (m.includes('codex') || m.includes('gpt-5') || m.includes('gpt-4')) {
    return { input: 2.5, output: 10, cacheRead: 0.25, cacheWrite: 2.5 };
  }
  if (m.includes('nemotron') || m.includes('hermes') || m.includes('llama')) {
    return { input: 0.4, output: 1.2, cacheRead: 0.1, cacheWrite: 0.4 };
  }
  // Default Claude Sonnet pricing
  return { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 };
}

export function computeSessionMetrics(session: SessionState): SessionMetrics {
  const agents = Object.values(session.agents);
  const tools = Object.values(session.tools);

  const activeAgents = agents.filter((a) => a.status === 'running').length;
  const runningTools = tools.filter((t) => t.status === 'running').length;
  const failedTools = tools.filter((t) => t.status === 'failed').length;
  const finishedTools = tools.filter((t) => t.status === 'completed' || t.status === 'failed');

  const durations = finishedTools
    .map((t) => t.durationMs ?? (t.endedAt ? Math.max(0, t.endedAt - t.startedAt) : 0))
    .filter((d) => d >= 0);

  const avgToolDurationMs =
    durations.length > 0 ? Math.round(durations.reduce((sum, d) => sum + d, 0) / durations.length) : 0;

  const successRate =
    finishedTools.length > 0
      ? Math.round(((finishedTools.length - failedTools) / finishedTools.length) * 1000) / 10
      : 100;

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCacheReadTokens = 0;
  let totalCacheWriteTokens = 0;
  let computedCostUsd = 0;

  for (const agent of agents) {
    totalInputTokens += agent.tokens.input;
    totalOutputTokens += agent.tokens.output;
    totalCacheReadTokens += agent.tokens.cacheRead;
    totalCacheWriteTokens += agent.tokens.cacheWrite;
    const price = getModelPricingPerMillion(agent.model ?? session.model);
    computedCostUsd +=
      (agent.tokens.input / 1_000_000) * price.input +
      (agent.tokens.output / 1_000_000) * price.output +
      (agent.tokens.cacheRead / 1_000_000) * price.cacheRead +
      (agent.tokens.cacheWrite / 1_000_000) * price.cacheWrite;
  }

  const estimatedCostUsd =
    typeof session.reportedCostUsd === 'number' && session.reportedCostUsd > 0
      ? session.reportedCostUsd
      : computedCostUsd;

  const statMap = new Map<string, ToolStat>();
  for (const tool of tools) {
    const existing = statMap.get(tool.toolName) ?? {
      toolName: tool.toolName,
      count: 0,
      failed: 0,
      running: 0,
      avgDurationMs: 0,
      totalDurationMs: 0,
    };
    existing.count += 1;
    if (tool.status === 'failed') existing.failed += 1;
    if (tool.status === 'running') existing.running += 1;
    const dur = tool.durationMs ?? (tool.endedAt ? Math.max(0, tool.endedAt - tool.startedAt) : 0);
    existing.totalDurationMs += dur;
    statMap.set(tool.toolName, existing);
  }

  const toolStats = Array.from(statMap.values())
    .map((s) => ({
      ...s,
      avgDurationMs: s.count > 0 ? Math.round(s.totalDurationMs / s.count) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    totalAgents: agents.length,
    activeAgents,
    totalTools: tools.length,
    runningTools,
    failedTools,
    successRate,
    avgToolDurationMs,
    totalInputTokens,
    totalOutputTokens,
    totalCacheReadTokens,
    totalCacheWriteTokens,
    contextTokens: session.contextTokens || totalInputTokens + totalOutputTokens,
    estimatedCostUsd: Math.round(estimatedCostUsd * 10000) / 10000,
    toolStats,
  };
}

export class TelemetryStore {
  private sessions = new Map<string, SessionState>();
  private seenMessageUsage = new Set<string>();
  private listeners = new Set<(session: SessionState, event: TelemetryEvent) => void>();

  onUpdate(listener: (session: SessionState, event: TelemetryEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSessions(): SessionState[] {
    return Array.from(this.sessions.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  getSession(sessionId: string): SessionState | undefined {
    return this.sessions.get(sessionId);
  }

  clear(): void {
    this.sessions.clear();
    this.seenMessageUsage.clear();
  }

  /**
   * Marks sessions that haven't had any live activity for `idleThresholdMs` as completed/idle
   * so finished transcript sessions never stay falsely pinned as "running".
   */
  reconcileStaleSessions(idleThresholdMs = 90_000, now = Date.now()): SessionState[] {
    const changed: SessionState[] = [];
    for (const session of this.sessions.values()) {
      if (session.status !== 'running' || session.source === 'simulator') continue;
      if (now - session.updatedAt > idleThresholdMs) {
        session.status = 'completed';
        session.endedAt = session.updatedAt;
        for (const agent of Object.values(session.agents)) {
          if (agent.status === 'running') {
            agent.status = 'completed';
            agent.endedAt = session.updatedAt;
            agent.durationMs = Math.max(0, session.updatedAt - agent.startedAt);
          }
        }
        for (const tool of Object.values(session.tools)) {
          if (tool.status === 'running') {
            tool.status = 'completed';
            tool.endedAt = session.updatedAt;
            tool.durationMs = Math.max(0, session.updatedAt - tool.startedAt);
          }
        }
        changed.push(session);
      }
    }
    return changed;
  }

  deleteSession(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  /**
   * Sets (or clears) an agent's task text and completion flag on a session.
   * Returns true if the agent was found and updated.
   */
  setAgentTask(sessionId: string, agentId: string, task: string | null, taskCompleted: boolean): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;
    const agent = session.agents[agentId];
    if (!agent) return false;
    agent.task = task;
    agent.taskCompleted = taskCompleted;
    session.updatedAt = Date.now();
    for (const listener of this.listeners) {
      listener(session, { id: crypto.randomUUID(), timestamp: session.updatedAt, sessionId, eventName: 'Notification', source: 'hook', provider: session.provider } as any);
    }
    return true;
  }

  ingest(input: IncomingTelemetryEvent): { session: SessionState; event: TelemetryEvent } {
    const now = input.timestamp ?? Date.now();
    const provider: AgentProvider = input.provider ?? 'claude';
    const event: TelemetryEvent = {
      ...input,
      id: input.id ?? crypto.randomUUID(),
      timestamp: now,
      source: input.source ?? 'hook',
      provider,
    };

    let session = this.sessions.get(event.sessionId);
    if (!session) {
      session = {
        id: event.sessionId,
        projectName: event.projectName ?? (event.cwd ? path.basename(event.cwd) : `${provider}-session`),
        cwd: event.cwd,
        source: event.source,
        provider,
        model: event.model,
        status: 'running',
        startedAt: now,
        updatedAt: now,
        contextTokens: 0,
        prompts: [],
        agents: {},
        tools: {},
        events: [],
      };
      this.sessions.set(session.id, session);
      this.pruneOldSessions();
    }

    session.updatedAt = Math.max(session.updatedAt, now);
    if (event.cwd && !session.cwd) session.cwd = event.cwd;
    if (event.model) session.model = event.model;
    if (typeof event.reportedCostUsd === 'number' && event.reportedCostUsd > 0) {
      session.reportedCostUsd = event.reportedCostUsd;
    }
    if (typeof event.contextTokens === 'number' && event.contextTokens > 0) {
      session.contextTokens = event.contextTokens;
    }
    if (event.projectName && session.projectName.endsWith('-session')) {
      session.projectName = event.projectName;
    }

    const mainAgentId = `${session.id}:main`;
    const mainAgent = this.ensureAgent(session, mainAgentId, {
      parentAgentId: null,
      name: !event.agentId && event.agentName ? event.agentName : 'Patron Hüseyin',
      agentType: 'orchestrator',
      role: 'main',
      provider: session.provider,
      startedAt: session.startedAt,
      model: event.model,
    });
    if (!event.agentId && event.agentName) {
      mainAgent.name = event.agentName;
    }

    const targetAgentId = event.agentId ? event.agentId : mainAgentId;
    const targetAgent =
      targetAgentId === mainAgentId
        ? mainAgent
        : this.ensureAgent(session, targetAgentId, {
            parentAgentId: event.parentAgentId ?? mainAgentId,
            name: event.agentName ?? event.agentType ?? `Subagent ${targetAgentId.slice(0, 6)}`,
            agentType: event.agentType ?? 'subagent',
            role: 'subagent',
            provider: event.provider,
            startedAt: now,
            model: event.model,
          });
    if (event.provider) {
      targetAgent.provider = event.provider;
    }

    if (event.model) targetAgent.model = event.model;
    if (event.tokens) {
      const usageKey = event.messageId ? `${session.id}:${event.messageId}` : null;
      const shouldAdd = !usageKey || !this.seenMessageUsage.has(usageKey);
      if (shouldAdd) {
        if (usageKey) this.seenMessageUsage.add(usageKey);
        targetAgent.tokens.input += event.tokens.input ?? 0;
        targetAgent.tokens.output += event.tokens.output ?? 0;
        targetAgent.tokens.cacheRead += event.tokens.cacheRead ?? 0;
        targetAgent.tokens.cacheWrite += event.tokens.cacheWrite ?? 0;
      }

      // Exact live context window = latest turn's (input + cacheRead + cacheWrite), NOT sum across turns!
      const turnContext =
        (event.tokens.input ?? 0) +
        (event.tokens.cacheRead ?? 0) +
        (event.tokens.cacheWrite ?? 0);
      if (turnContext > 0 && !event.contextTokens) {
        session.contextTokens = turnContext;
      }
    }

    switch (event.eventName) {
      case 'SessionStart': {
        session.status = 'running';
        mainAgent.status = 'running';
        break;
      }
      case 'UserPromptSubmit': {
        session.status = 'running';
        mainAgent.status = 'running';
        if (event.prompt) {
          session.prompts.push({ id: event.id, text: event.prompt.slice(0, 600), timestamp: now });
          if (session.prompts.length > MAX_PROMPTS_PER_SESSION) {
            session.prompts.splice(0, session.prompts.length - MAX_PROMPTS_PER_SESSION);
          }
          mainAgent.prompt = event.prompt;
        }
        break;
      }
      case 'SubagentStart': {
        targetAgent.status = 'running';
        targetAgent.startedAt = Math.min(targetAgent.startedAt, now);
        if (event.prompt) targetAgent.prompt = event.prompt;
        if (event.agentName) targetAgent.name = event.agentName;
        if (event.agentType) targetAgent.agentType = event.agentType;
        break;
      }
      case 'SubagentStop': {
        targetAgent.status = event.error ? 'failed' : 'completed';
        targetAgent.endedAt = now;
        targetAgent.durationMs = event.durationMs ?? Math.max(0, now - targetAgent.startedAt);
        if (event.message) targetAgent.lastMessage = event.message;
        // Close any dangling tools owned by this subagent
        for (const toolId of targetAgent.toolIds) {
          const tool = session.tools[toolId];
          if (tool && tool.status === 'running') {
            tool.status = 'completed';
            tool.endedAt = now;
            tool.durationMs = Math.max(0, now - tool.startedAt);
          }
        }
        break;
      }
      case 'PreToolUse': {
        session.status = 'running';
        targetAgent.status = 'running';
        const toolName = event.toolName ?? 'Tool';
        const toolId = event.toolUseId ?? `${targetAgent.id}:tool:${event.id}`;
        const existingTool = session.tools[toolId];
        if (!existingTool) {
          const toolNode: ToolExecutionNode = {
            id: toolId,
            sessionId: session.id,
            agentId: targetAgent.id,
            toolName,
            status: 'running',
            startedAt: now,
            summary: summarizeToolInput(toolName, event.toolInput),
            input: compactToolInput(event.toolInput),
          };
          session.tools[toolId] = toolNode;
          targetAgent.toolIds.push(toolId);
          if (Object.keys(session.tools).length > MAX_TOOLS_PER_SESSION) {
            this.pruneTools(session);
          }
        }
        break;
      }
      case 'PostToolUse':
      case 'PostToolUseFailure': {
        const failed = event.eventName === 'PostToolUseFailure' || Boolean(event.error);
        const toolName = event.toolName ?? 'Tool';
        const tool = this.findOrCreateTool(session, targetAgent, event, toolName, now);
        tool.status = failed ? 'failed' : 'completed';
        tool.endedAt = now;
        tool.durationMs = event.durationMs ?? Math.max(0, now - tool.startedAt);
        if (event.toolOutput) tool.output = clampString(event.toolOutput, 1200);
        if (event.error) tool.error = clampString(event.error, 500);
        break;
      }
      case 'Notification': {
        if (event.message) targetAgent.lastMessage = event.message;
        break;
      }
      case 'Stop':
      case 'SessionEnd': {
        targetAgent.status = event.error ? 'failed' : 'completed';
        targetAgent.endedAt = now;
        targetAgent.durationMs = Math.max(0, now - targetAgent.startedAt);
        if (event.message) targetAgent.lastMessage = event.message;
        if (targetAgent.id === mainAgentId) {
          session.status = 'completed';
          session.endedAt = now;
          // Mark any remaining running tools as completed
          for (const tool of Object.values(session.tools)) {
            if (tool.status === 'running') {
              tool.status = 'completed';
              tool.endedAt = now;
              tool.durationMs = Math.max(0, now - tool.startedAt);
            }
          }
          for (const agent of Object.values(session.agents)) {
            if (agent.status === 'running') {
              agent.status = 'completed';
              agent.endedAt = now;
              agent.durationMs = Math.max(0, now - agent.startedAt);
            }
          }
        }
        break;
      }
    }

    session.events.push(compactEvent(event));
    if (session.events.length > MAX_EVENTS_PER_SESSION) {
      session.events.splice(0, session.events.length - MAX_EVENTS_PER_SESSION);
    }

    for (const listener of this.listeners) {
      listener(session, event);
    }

    return { session, event };
  }

  private ensureAgent(
    session: SessionState,
    agentId: string,
    defaults: Omit<AgentNode, 'id' | 'sessionId' | 'status' | 'toolIds' | 'tokens'>
  ): AgentNode {
    const existing = session.agents[agentId];
    if (existing) return existing;
    const node: AgentNode = {
      id: agentId,
      sessionId: session.id,
      parentAgentId: defaults.parentAgentId,
      name: defaults.name,
      agentType: defaults.agentType,
      role: defaults.role,
      provider: defaults.provider,
      status: 'running',
      startedAt: defaults.startedAt,
      model: defaults.model,
      toolIds: [],
      tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    };
    session.agents[agentId] = node;
    return node;
  }

  private findOrCreateTool(
    session: SessionState,
    agent: AgentNode,
    event: TelemetryEvent,
    toolName: string,
    now: number
  ): ToolExecutionNode {
    if (event.toolUseId && session.tools[event.toolUseId]) {
      return session.tools[event.toolUseId];
    }

    // Match most recent running tool of the same name on this agent
    for (let i = agent.toolIds.length - 1; i >= 0; i--) {
      const candidate = session.tools[agent.toolIds[i]];
      if (candidate && candidate.status === 'running' && candidate.toolName === toolName) {
        return candidate;
      }
    }

    const toolId = event.toolUseId ?? `${agent.id}:tool:${event.id}`;
    const created: ToolExecutionNode = {
      id: toolId,
      sessionId: session.id,
      agentId: agent.id,
      toolName,
      status: 'running',
      startedAt: Math.max(agent.startedAt, now - (event.durationMs ?? 50)),
      summary: summarizeToolInput(toolName, event.toolInput),
      input: compactToolInput(event.toolInput),
    };
    session.tools[toolId] = created;
    agent.toolIds.push(toolId);
    return created;
  }

  /** En eski tamamlanmış araç kayıtlarını siler (bellek sınırı) */
  private pruneTools(session: SessionState): void {
    const completed = Object.values(session.tools)
      .filter((tool) => tool.status !== 'running')
      .sort((a, b) => a.startedAt - b.startedAt);
    const targetRemovals = Math.max(1, completed.length - Math.floor(MAX_TOOLS_PER_SESSION * 0.7));
    for (let i = 0; i < targetRemovals && i < completed.length; i++) {
      const toolId = completed[i].id;
      delete session.tools[toolId];
      for (const agent of Object.values(session.agents)) {
        const index = agent.toolIds.indexOf(toolId);
        if (index >= 0) agent.toolIds.splice(index, 1);
      }
    }
  }

  private pruneOldSessions(): void {
    if (this.sessions.size <= MAX_SESSIONS) return;
    const sorted = this.getSessions();
    for (let i = MAX_SESSIONS; i < sorted.length; i++) {
      this.sessions.delete(sorted[i].id);
    }
  }
}
