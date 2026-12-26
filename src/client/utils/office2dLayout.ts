import type { AgentNode, SessionState, ToolExecutionNode } from '@shared/types';
import {
  getDeskName,
  LEAD_DESK_KEYS,
  managerDeskKey,
  teamDeskKey,
  type OfficeSettings,
  type TeamSection,
} from '../types/officeSettings';

export interface Office2DDeskSlot {
  deskKey: string;
  deskName: string;
  agent: AgentNode | null;
  latestTool: ToolExecutionNode | null;
}

export interface Office2DTeamPod {
  section: TeamSection;
  sectionIndex: number;
  desks: Office2DDeskSlot[];
  activeCount: number;
}

export interface Office2DServerRackStats {
  totalTools: number;
  runningTools: number;
  runningBashTools: number;
  failedTools: number;
  isHot: boolean;
}

export interface Office2DModel {
  boss: Office2DDeskSlot;
  managers: Office2DDeskSlot[];
  teamPods: Office2DTeamPod[];
  coffeeCorner: Array<{ agent: AgentNode; latestTool: ToolExecutionNode | null }>;
  serverRack: Office2DServerRackStats;
  counts: {
    totalAgents: number;
    activeAgents: number;
    seatedManagers: number;
    podWorkers: number;
    coffeeBreak: number;
  };
}

/**
 * Canonical seating invariant (shared with 3D Office):
 * Boss, Team Managers, and terminal-hosted agents ALWAYS stay seated at their desks.
 * Only on-demand task-spawned subagents move to the Coffee Corner when finished.
 */
export function staysSeated2D(agent: AgentNode): boolean {
  return (
    agent.role === 'main' ||
    agent.roleTitle === 'generalManager' ||
    agent.roleTitle === 'manager' ||
    agent.agentType === 'cmd-process' ||
    agent.sessionId.startsWith('proc-')
  );
}

export function isManagerAgent2D(agent: AgentNode): boolean {
  if (agent.role === 'main') return false;
  return staysSeated2D(agent);
}

export function isCoffeeBreakAgent2D(agent: AgentNode): boolean {
  if (staysSeated2D(agent)) return false;
  return agent.status === 'completed' || Boolean(agent.taskCompleted);
}

export function getLatestToolForAgent(
  agent: AgentNode,
  tools: Record<string, ToolExecutionNode>
): ToolExecutionNode | null {
  let runningLatest: ToolExecutionNode | null = null;
  let overallLatest: ToolExecutionNode | null = null;

  for (const id of agent.toolIds) {
    const tool = tools[id];
    if (!tool) continue;
    if (!overallLatest || tool.startedAt >= overallLatest.startedAt) {
      overallLatest = tool;
    }
    if (tool.status === 'running' && (!runningLatest || tool.startedAt >= runningLatest.startedAt)) {
      runningLatest = tool;
    }
  }

  return runningLatest ?? overallLatest;
}

export function buildOffice2DModel(
  session: SessionState,
  settings: Pick<OfficeSettings, 'teamSections' | 'deskNames'>
): Office2DModel {
  const agents = Object.values(session.agents);
  const tools = session.tools;
  const allTools = Object.values(tools);

  const bossAgent =
    agents.find((a) => a.role === 'main') ??
    null;

  const managerAgents = agents
    .filter((a) => a.id !== bossAgent?.id && isManagerAgent2D(a))
    .sort((a, b) => {
      const aIdx = typeof a.teamIndex === 'number' ? a.teamIndex : Number.MAX_SAFE_INTEGER;
      const bIdx = typeof b.teamIndex === 'number' ? b.teamIndex : Number.MAX_SAFE_INTEGER;
      if (aIdx !== bIdx) return aIdx - bIdx;
      return a.startedAt - b.startedAt;
    });

  const taskSubagents = agents
    .filter((a) => a.id !== bossAgent?.id && !isManagerAgent2D(a))
    .sort((a, b) => a.startedAt - b.startedAt);

  const coffeeCorner: Array<{ agent: AgentNode; latestTool: ToolExecutionNode | null }> = [];
  const activePodWorkers: AgentNode[] = [];

  for (const sub of taskSubagents) {
    if (isCoffeeBreakAgent2D(sub)) {
      coffeeCorner.push({ agent: sub, latestTool: getLatestToolForAgent(sub, tools) });
    } else {
      activePodWorkers.push(sub);
    }
  }

  const managerTeamById = new Map<string, number>();
  for (const mgr of managerAgents) {
    if (typeof mgr.teamIndex === 'number' && mgr.teamIndex >= 0) {
      managerTeamById.set(mgr.id, mgr.teamIndex);
    }
  }

  const sections = settings.teamSections.length > 0 ? settings.teamSections : [];
  const podBuckets: AgentNode[][] = sections.map(() => []);
  let fallbackCursor = 0;

  for (const worker of activePodWorkers) {
    if (sections.length === 0) break;
    const managerTeam =
      worker.managerId && managerTeamById.has(worker.managerId)
        ? managerTeamById.get(worker.managerId)
        : worker.parentAgentId && managerTeamById.has(worker.parentAgentId)
          ? managerTeamById.get(worker.parentAgentId)
          : undefined;
    const resolvedIdx =
      typeof managerTeam === 'number'
        ? managerTeam
        : typeof worker.teamIndex === 'number'
          ? worker.teamIndex
          : undefined;

    let targetIdx: number;
    if (typeof resolvedIdx === 'number' && resolvedIdx >= 0 && resolvedIdx < sections.length) {
      targetIdx = resolvedIdx;
    } else {
      targetIdx = fallbackCursor % sections.length;
      fallbackCursor++;
    }
    podBuckets[targetIdx].push(worker);
  }

  const teamPods: Office2DTeamPod[] = sections.map((section, sectionIndex) => {
    const assigned = podBuckets[sectionIndex] ?? [];
    const deskCount = Math.max(4, assigned.length);
    const desks: Office2DDeskSlot[] = [];

    for (let i = 0; i < deskCount; i++) {
      const deskNo = i + 1;
      const deskKey = teamDeskKey(section.id, deskNo);
      const agent = assigned[i] ?? null;
      desks.push({
        deskKey,
        deskName: getDeskName(settings, deskKey, i),
        agent,
        latestTool: agent ? getLatestToolForAgent(agent, tools) : null,
      });
    }

    return {
      section,
      sectionIndex,
      desks,
      activeCount: assigned.length,
    };
  });

  const managers: Office2DDeskSlot[] = managerAgents.map((agent, idx) => {
    const slotIndex =
      typeof agent.teamIndex === 'number' && agent.teamIndex >= 0 ? agent.teamIndex : idx;
    const deskKey = managerDeskKey(slotIndex);
    return {
      deskKey,
      deskName: getDeskName(settings, deskKey, slotIndex),
      agent,
      latestTool: getLatestToolForAgent(agent, tools),
    };
  });

  let runningTools = 0;
  let runningBashTools = 0;
  let failedTools = 0;
  for (const tool of allTools) {
    if (tool.status === 'running') {
      runningTools++;
      if (/bash|shell|terminal|exec|powershell|cmd/i.test(tool.toolName)) {
        runningBashTools++;
      }
    } else if (tool.status === 'failed') {
      failedTools++;
    }
  }

  const activeAgents = agents.filter(
    (a) => a.status === 'running' || getLatestToolForAgent(a, tools)?.status === 'running'
  ).length;

  return {
    boss: {
      deskKey: LEAD_DESK_KEYS.patron,
      deskName: getDeskName(settings, LEAD_DESK_KEYS.patron, 0),
      agent: bossAgent,
      latestTool: bossAgent ? getLatestToolForAgent(bossAgent, tools) : null,
    },
    managers,
    teamPods,
    coffeeCorner,
    serverRack: {
      totalTools: allTools.length,
      runningTools,
      runningBashTools,
      failedTools,
      isHot: runningBashTools > 0 || runningTools > 0,
    },
    counts: {
      totalAgents: agents.length,
      activeAgents,
      seatedManagers: managers.length,
      podWorkers: activePodWorkers.length,
      coffeeBreak: coffeeCorner.length,
    },
  };
}
