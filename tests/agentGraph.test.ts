import { describe, expect, it } from 'vitest';
import type { AgentNode } from '../src/shared/types';
import { buildAgentHierarchy } from '../src/client/utils/agentGraph';

const agent = (id: string, parentAgentId: string | null, role: AgentNode['role'] = 'subagent'): AgentNode => ({
  id,
  sessionId: 'session',
  parentAgentId,
  name: id,
  agentType: 'agent',
  role,
  provider: 'hermes',
  status: 'running',
  startedAt: 1,
  toolIds: [],
  tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
});

describe('agent graph hierarchy', () => {
  it('preserves valid parentage and exposes disconnected cycles at the root', () => {
    const agents = [
      agent('root', null, 'main'),
      agent('manager', 'root'),
      agent('member', 'manager'),
      agent('orphan', 'missing'),
      agent('cycle-a', 'cycle-b'),
      agent('cycle-b', 'cycle-a'),
    ];

    const hierarchy = buildAgentHierarchy(agents, 'root');

    expect(hierarchy.parentById.get('manager')).toBe('root');
    expect(hierarchy.parentById.get('member')).toBe('manager');
    expect(hierarchy.parentById.get('orphan')).toBe('root');
    expect(hierarchy.parentById.get('cycle-a')).toBe('root');
    expect(hierarchy.parentById.get('cycle-b')).toBe('root');
    expect(hierarchy.children.get('manager')?.map(({ id }) => id)).toEqual(['member']);
    expect([...hierarchy.unlinkedIds].sort()).toEqual(['cycle-a', 'cycle-b', 'orphan']);
  });
});
