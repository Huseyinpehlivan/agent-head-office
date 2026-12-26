import { describe, expect, it } from 'vitest';
import type { AgentNode, SessionState, ToolExecutionNode } from '../src/shared/types';
import { DEFAULT_OFFICE_SETTINGS } from '../src/client/types/officeSettings';
import {
  buildOffice2DModel,
  isCoffeeBreakAgent2D,
  staysSeated2D,
} from '../src/client/utils/office2dLayout';

function makeAgent(overrides: Partial<AgentNode>): AgentNode {
  return {
    id: 'agent-1',
    sessionId: 'sess-1',
    parentAgentId: null,
    name: 'Agent',
    agentType: 'subagent',
    role: 'subagent',
    provider: 'claude',
    status: 'running',
    startedAt: 1000,
    toolIds: [],
    tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    ...overrides,
  };
}

function makeTool(overrides: Partial<ToolExecutionNode>): ToolExecutionNode {
  return {
    id: 'tool-1',
    sessionId: 'sess-1',
    agentId: 'agent-1',
    toolName: 'Read',
    status: 'completed',
    startedAt: 1000,
    summary: 'Read src/app.ts',
    ...overrides,
  };
}

describe('office2dLayout', () => {
  it('enforces the seating invariant for Boss, Team Managers, and terminal-hosted agents', () => {
    const boss = makeAgent({ id: 'boss', role: 'main', status: 'completed' });
    const manager = makeAgent({ id: 'mgr', roleTitle: 'manager', status: 'completed' });
    const gm = makeAgent({ id: 'gm', roleTitle: 'generalManager', status: 'completed' });
    const cmdProc = makeAgent({ id: 'cmd', agentType: 'cmd-process', status: 'completed' });
    const procSess = makeAgent({ id: 'proc', sessionId: 'proc-1234', status: 'completed' });
    const worker = makeAgent({ id: 'sub', status: 'completed' });

    expect(staysSeated2D(boss)).toBe(true);
    expect(staysSeated2D(manager)).toBe(true);
    expect(staysSeated2D(gm)).toBe(true);
    expect(staysSeated2D(cmdProc)).toBe(true);
    expect(staysSeated2D(procSess)).toBe(true);
    expect(staysSeated2D(worker)).toBe(false);

    expect(isCoffeeBreakAgent2D(boss)).toBe(false);
    expect(isCoffeeBreakAgent2D(manager)).toBe(false);
    expect(isCoffeeBreakAgent2D(cmdProc)).toBe(false);
    expect(isCoffeeBreakAgent2D(worker)).toBe(true);
  });

  it('places Boss, Managers, active pod workers, completed subagents, and server rack stats accurately', () => {
    const boss = makeAgent({ id: 'boss', role: 'main', name: 'Boss', status: 'completed' });
    const mgr = makeAgent({
      id: 'mgr-1',
      name: 'Codex Manager',
      provider: 'codex',
      roleTitle: 'manager',
      teamIndex: 1,
      status: 'completed',
    });
    const activeWorker = makeAgent({
      id: 'worker-eng',
      name: 'Builder Subagent',
      teamIndex: 1,
      status: 'running',
      toolIds: ['t-bash'],
    });
    const finishedWorker = makeAgent({
      id: 'worker-done',
      name: 'QA Subagent',
      teamIndex: 2,
      status: 'completed',
      toolIds: ['t-fail'],
    });

    const session: SessionState = {
      id: 'sess-1',
      projectName: 'agent-head-office',
      source: 'simulator',
      provider: 'claude',
      status: 'running',
      startedAt: 1000,
      updatedAt: 2000,
      contextTokens: 0,
      prompts: [],
      agents: {
        [boss.id]: boss,
        [mgr.id]: mgr,
        [activeWorker.id]: activeWorker,
        [finishedWorker.id]: finishedWorker,
      },
      tools: {
        't-bash': makeTool({ id: 't-bash', agentId: activeWorker.id, toolName: 'Bash', status: 'running' }),
        't-fail': makeTool({ id: 't-fail', agentId: finishedWorker.id, toolName: 'Edit', status: 'failed' }),
      },
      events: [],
    };

    const model = buildOffice2DModel(session, {
      teamSections: DEFAULT_OFFICE_SETTINGS.teamSections,
      deskNames: { 'desk-patron': 'Executive Boss Desk' },
    });

    expect(model.boss.agent?.id).toBe('boss');
    expect(model.boss.deskName).toBe('Executive Boss Desk');
    expect(model.managers.map((m) => m.agent?.id)).toEqual(['mgr-1']);
    expect(model.teamPods[1].desks[0].agent?.id).toBe('worker-eng');
    expect(model.teamPods[1].desks[0].latestTool?.toolName).toBe('Bash');
    expect(model.coffeeCorner.map((c) => c.agent.id)).toEqual(['worker-done']);

    expect(model.serverRack.totalTools).toBe(2);
    expect(model.serverRack.runningTools).toBe(1);
    expect(model.serverRack.runningBashTools).toBe(1);
    expect(model.serverRack.failedTools).toBe(1);
    expect(model.serverRack.isHot).toBe(true);
  });
});
