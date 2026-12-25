import type { AgentNode } from '@shared/types';

export interface AgentHierarchy {
  children: Map<string, AgentNode[]>;
  parentById: Map<string, string>;
  unlinkedIds: Set<string>;
}

export function buildAgentHierarchy(agents: readonly AgentNode[], rootId: string): AgentHierarchy {
  const byId = new Map(agents.map((agent) => [agent.id, agent]));
  const parentById = new Map<string, string>();
  const unlinkedIds = new Set<string>();

  for (const agent of agents) {
    if (agent.id === rootId) continue;
    const parentId = agent.parentAgentId;
    const hasValidParent =
      typeof parentId === 'string' && parentId !== agent.id && byId.has(parentId);
    parentById.set(agent.id, hasValidParent && parentId ? parentId : rootId);
    if (parentId && !hasValidParent) unlinkedIds.add(agent.id);
  }

  const buildChildren = () => {
    const result = new Map<string, AgentNode[]>();
    for (const agent of agents) {
      if (agent.id === rootId) continue;
      const parentId = parentById.get(agent.id) ?? rootId;
      const siblings = result.get(parentId) ?? [];
      siblings.push(agent);
      result.set(parentId, siblings);
    }
    return result;
  };

  let children = buildChildren();
  const reachable = new Set<string>([rootId]);
  const pending = [rootId];
  while (pending.length > 0) {
    const parentId = pending.shift();
    if (parentId === undefined) break;
    for (const child of children.get(parentId) ?? []) {
      if (reachable.has(child.id)) continue;
      reachable.add(child.id);
      pending.push(child.id);
    }
  }

  for (const agent of agents) {
    if (agent.id === rootId || reachable.has(agent.id)) continue;
    parentById.set(agent.id, rootId);
    unlinkedIds.add(agent.id);
  }

  children = buildChildren();
  return { children, parentById, unlinkedIds };
}
