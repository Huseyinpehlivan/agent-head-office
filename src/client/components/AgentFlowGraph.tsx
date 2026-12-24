import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Cpu,
  Eye,
  EyeOff,
  Maximize2,
  Minus,
  Plus,
  Terminal,
  Wrench,
  AlertTriangle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import type { AgentNode, SessionState, ToolExecutionNode } from '@shared/types';
import { formatDuration, getProviderMeta, getStatusColor, getToolAccent } from '../utils/format';
import { type Locale, t } from '../i18n';

export type SelectedItem =
  | { kind: 'agent'; id: string }
  | { kind: 'tool'; id: string }
  | null;

interface Props {
  session: SessionState;
  now: number;
  selected: SelectedItem;
  onSelect: (item: SelectedItem) => void;
  locale: Locale;
}

interface PositionedNode {
  id: string;
  kind: 'agent' | 'tool';
  x: number;
  y: number;
  width: number;
  height: number;
  agent?: AgentNode;
  tool?: ToolExecutionNode;
}

interface GraphEdge {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  active: boolean;
  failed: boolean;
  color: string;
}

const AGENT_W = 248;
const AGENT_H = 84;
const TOOL_W = 210;
const TOOL_H = 56;
const AGENT_COL_GAP = 100;
const TOOL_STEP_X = 236;
const LANE_GAP = 26;

export const AgentFlowGraph: React.FC<Props> = ({
  session,
  now,
  selected,
  onSelect,
  locale,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [showTools, setShowTools] = useState(true);
  const [transform, setTransform] = useState({ x: 40, y: 40, scale: 0.95 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, tx: 0, ty: 0 });
  const hasAutoFitted = useRef<string | null>(null);

  const layout = useMemo(() => {
    const agents = Object.values(session.agents).sort((a, b) => a.startedAt - b.startedAt);
    const mainAgent = agents.find((a) => a.role === 'main') ?? agents[0];
    const subagents = agents.filter((a) => a.id !== mainAgent?.id);

    const nodes: PositionedNode[] = [];
    const edges: GraphEdge[] = [];

    if (!mainAgent) {
      return { nodes, edges, width: 800, height: 400 };
    }

    const mainTools = showTools
      ? mainAgent.toolIds.map((id) => session.tools[id]).filter(Boolean)
      : [];

    // Calculate subagent rows on the right side
    const subStartX = AGENT_W + AGENT_COL_GAP;
    let currentY = 36;

    // Place Main Agent tools along top row if main has direct tools
    const mainRowY = currentY;
    const mainNode: PositionedNode = {
      id: mainAgent.id,
      kind: 'agent',
      x: 24,
      y: mainRowY,
      width: AGENT_W,
      height: AGENT_H,
      agent: mainAgent,
    };
    nodes.push(mainNode);

    if (mainTools.length > 0) {
      let prevX = mainNode.x + mainNode.width;
      let prevY = mainNode.y + mainNode.height / 2;
      mainTools.forEach((tool, idx) => {
        const tx = subStartX + idx * TOOL_STEP_X;
        const ty = mainRowY + (AGENT_H - TOOL_H) / 2;
        nodes.push({
          id: tool.id,
          kind: 'tool',
          x: tx,
          y: ty,
          width: TOOL_W,
          height: TOOL_H,
          tool,
        });
        const accent = getToolAccent(tool.toolName);
        edges.push({
          id: `e-main-tool-${tool.id}`,
          fromX: prevX,
          fromY: prevY,
          toX: tx,
          toY: ty + TOOL_H / 2,
          active: tool.status === 'running',
          failed: tool.status === 'failed',
          color: tool.status === 'failed' ? '#fb7185' : accent.hex,
        });
        prevX = tx + TOOL_W;
        prevY = ty + TOOL_H / 2;
      });
      currentY += AGENT_H + LANE_GAP + 18;
    } else if (subagents.length > 0) {
      // Vertically center main agent relative to subagents later
      currentY = 36;
    }

    const subRowsTop = currentY;
    subagents.forEach((sub) => {
      const sy = currentY;
      const subNode: PositionedNode = {
        id: sub.id,
        kind: 'agent',
        x: subStartX,
        y: sy,
        width: AGENT_W,
        height: AGENT_H,
        agent: sub,
      };
      nodes.push(subNode);

      // Edge from parent agent to subagent
      const parentNode = nodes.find((n) => n.id === sub.parentAgentId) ?? mainNode;
      edges.push({
        id: `e-agent-${parentNode.id}-${sub.id}`,
        fromX: parentNode.x + parentNode.width,
        fromY: parentNode.y + parentNode.height / 2,
        toX: subNode.x,
        toY: subNode.y + subNode.height / 2,
        active: sub.status === 'running',
        failed: sub.status === 'failed',
        color:
          sub.status === 'failed'
            ? '#fb7185'
            : sub.status === 'running'
              ? '#22d3ee'
              : '#34d399',
      });

      const subTools = showTools
        ? sub.toolIds.map((id) => session.tools[id]).filter(Boolean)
        : [];

      let prevX = subNode.x + subNode.width;
      let prevY = subNode.y + subNode.height / 2;
      const toolBaseX = subStartX + AGENT_W + 64;

      subTools.forEach((tool, idx) => {
        const tx = toolBaseX + idx * TOOL_STEP_X;
        const ty = sy + (AGENT_H - TOOL_H) / 2;
        nodes.push({
          id: tool.id,
          kind: 'tool',
          x: tx,
          y: ty,
          width: TOOL_W,
          height: TOOL_H,
          tool,
        });
        const accent = getToolAccent(tool.toolName);
        edges.push({
          id: `e-sub-tool-${tool.id}`,
          fromX: prevX,
          fromY: prevY,
          toX: tx,
          toY: ty + TOOL_H / 2,
          active: tool.status === 'running',
          failed: tool.status === 'failed',
          color: tool.status === 'failed' ? '#fb7185' : accent.hex,
        });
        prevX = tx + TOOL_W;
        prevY = ty + TOOL_H / 2;
      });

      currentY += AGENT_H + LANE_GAP;
    });

    // Re-center main node vertically if it has no direct tools and multiple subagents
    if (mainTools.length === 0 && subagents.length > 1) {
      const subRowsBottom = currentY - LANE_GAP;
      const midY = (subRowsTop + subRowsBottom) / 2 - AGENT_H / 2;
      mainNode.y = Math.max(36, midY);
      for (const edge of edges) {
        if (edge.id.startsWith(`e-agent-${mainNode.id}-`)) {
          edge.fromY = mainNode.y + mainNode.height / 2;
        }
      }
    }

    const maxX = Math.max(760, ...nodes.map((n) => n.x + n.width + 64));
    const maxY = Math.max(420, ...nodes.map((n) => n.y + n.height + 64));

    return { nodes, edges, width: maxX, height: maxY };
  }, [session, showTools]);

  const fitToView = () => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const scaleX = (rect.width - 48) / layout.width;
    const scaleY = (rect.height - 48) / layout.height;
    const nextScale = Math.max(0.45, Math.min(1.05, Math.min(scaleX, scaleY)));
    const x = Math.max(20, (rect.width - layout.width * nextScale) / 2);
    const y = Math.max(20, (rect.height - layout.height * nextScale) / 2);
    setTransform({ x, y, scale: nextScale });
  };

  useEffect(() => {
    if (hasAutoFitted.current !== session.id) {
      hasAutoFitted.current = session.id;
      fitToView();
    }
  }, [session.id, layout.width, layout.height]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 1.1 : 0.91;
    setTransform((prev) => ({
      ...prev,
      scale: Math.max(0.35, Math.min(2.0, prev.scale * delta)),
    }));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-graph-node="true"]')) return;
    setDragging(true);
    dragStart.current = {
      x: e.clientX,
      y: e.clientY,
      tx: transform.x,
      ty: transform.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    setTransform((prev) => ({
      ...prev,
      x: dragStart.current.tx + (e.clientX - dragStart.current.x),
      y: dragStart.current.ty + (e.clientY - dragStart.current.y),
    }));
  };

  const handlePointerUp = () => setDragging(false);

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      className={`relative h-full w-full overflow-hidden bg-[#090b10] bg-dot-grid select-none ${
        dragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
    >
      {/* Floating Canvas Controls */}
      <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5 rounded-xl border border-slate-800/90 bg-slate-950/90 p-1.5 backdrop-blur-md shadow-xl">
        <button
          onClick={() => setTransform((p) => ({ ...p, scale: Math.min(2, p.scale * 1.15) }))}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition"
          title="Zoom in"
        >
          <Plus className="h-4 w-4" />
        </button>
        <span className="min-w-[44px] text-center font-mono text-xs text-slate-400">
          {Math.round(transform.scale * 100)}%
        </span>
        <button
          onClick={() => setTransform((p) => ({ ...p, scale: Math.max(0.35, p.scale * 0.85) }))}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition"
          title="Zoom out"
        >
          <Minus className="h-4 w-4" />
        </button>
        <div className="mx-1 h-4 w-px bg-slate-800" />
        <button
          onClick={fitToView}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          {t(locale, 'fitView')}
        </button>
        <button
          onClick={() => setShowTools((v) => !v)}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
            showTools
              ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
              : 'text-slate-400 hover:bg-slate-800 hover:text-white'
          }`}
        >
          {showTools ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          {showTools ? t(locale, 'showTools') : t(locale, 'hideTools')}
        </button>
      </div>

      {/* Legend */}
      <div className="absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-3 rounded-xl border border-slate-800/80 bg-slate-950/85 px-3 py-1.5 text-[11px] text-slate-400 backdrop-blur-md">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
          {t(locale, 'running')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          {t(locale, 'completed')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-rose-400" />
          {t(locale, 'failed')}
        </span>
      </div>

      {/* Interactive SVG & HTML Transform Layer */}
      <div
        style={{
          transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
          transformOrigin: '0 0',
          width: layout.width,
          height: layout.height,
        }}
        className="relative"
      >
        {/* Edges Layer */}
        <svg
          width={layout.width}
          height={layout.height}
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          <defs>
            <filter id="edge-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {layout.edges.map((edge) => {
            const dx = Math.max(36, Math.abs(edge.toX - edge.fromX) * 0.45);
            const pathD = `M ${edge.fromX} ${edge.fromY} C ${edge.fromX + dx} ${edge.fromY}, ${
              edge.toX - dx
            } ${edge.toY}, ${edge.toX} ${edge.toY}`;
            return (
              <g key={edge.id}>
                <path
                  d={pathD}
                  fill="none"
                  stroke={edge.color}
                  strokeOpacity={edge.active ? 0.45 : 0.25}
                  strokeWidth={edge.active ? 2.5 : 1.75}
                />
                {edge.active && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke={edge.color}
                    strokeWidth={2.5}
                    filter="url(#edge-glow)"
                    className="edge-flow-active"
                  />
                )}
                <circle
                  cx={edge.toX}
                  cy={edge.toY}
                  r={3.2}
                  fill={edge.color}
                  fillOpacity={edge.active ? 1 : 0.65}
                />
              </g>
            );
          })}
        </svg>

        {/* Nodes Layer */}
        {layout.nodes.map((node) => {
          if (node.kind === 'agent' && node.agent) {
            const agent = node.agent;
            const isSelected = selected?.kind === 'agent' && selected.id === agent.id;
            const statusStyle = getStatusColor(agent.status);
            const elapsed =
              agent.status === 'running'
                ? Math.max(0, now - agent.startedAt)
                : agent.durationMs ?? (agent.endedAt ? agent.endedAt - agent.startedAt : 0);

            return (
              <button
                key={node.id}
                data-graph-node="true"
                onClick={() => onSelect({ kind: 'agent', id: agent.id })}
                style={{
                  left: node.x,
                  top: node.y,
                  width: node.width,
                  height: node.height,
                }}
                className={`absolute flex flex-col justify-between rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                  agent.status === 'running' ? 'node-running-glow' : ''
                } ${
                  isSelected
                    ? 'border-cyan-400 bg-slate-900/95 ring-2 ring-cyan-400/30 shadow-2xl'
                    : agent.role === 'main'
                      ? 'border-indigo-500/50 bg-[#101625]/95 hover:border-indigo-400'
                      : 'border-slate-700/80 bg-[#0e131d]/95 hover:border-slate-500'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                        agent.role === 'main'
                          ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                          : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                      }`}
                    >
                      {agent.role === 'main' ? (
                        <Cpu className="h-4 w-4" />
                      ) : (
                        <Bot className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-slate-100">
                          {agent.name}
                        </span>
                        <span
                          className={`shrink-0 rounded border px-1 py-0.2 font-mono text-[8px] font-bold uppercase ${
                            getProviderMeta(agent.provider).badgeDark
                          }`}
                        >
                          {getProviderMeta(agent.provider).label}
                        </span>
                      </div>
                      <div className="truncate font-mono text-[11px] text-slate-400">
                        {agent.agentType}
                        {agent.model ? ` · ${agent.model.replace('claude-', '')}` : ''}
                      </div>
                    </div>
                  </div>
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${statusStyle.dot}`} />
                </div>

                <div className="flex items-center justify-between text-[12px] font-mono text-slate-400">
                  <span className="flex items-center gap-1">
                    <Wrench className="h-3 w-3 text-slate-500" />
                    {agent.toolIds.length} {t(locale, 'toolsUnit')}
                  </span>
                  <span className={agent.status === 'running' ? 'text-cyan-300' : 'text-slate-400'}>
                    {formatDuration(elapsed)}
                  </span>
                </div>
              </button>
            );
          }

          if (node.kind === 'tool' && node.tool) {
            const tool = node.tool;
            const isSelected = selected?.kind === 'tool' && selected.id === tool.id;
            const accent = getToolAccent(tool.toolName);
            const elapsed =
              tool.status === 'running'
                ? Math.max(0, now - tool.startedAt)
                : tool.durationMs ?? (tool.endedAt ? tool.endedAt - tool.startedAt : 0);

            return (
              <button
                key={node.id}
                data-graph-node="true"
                onClick={() => onSelect({ kind: 'tool', id: tool.id })}
                style={{
                  left: node.x,
                  top: node.y,
                  width: node.width,
                  height: node.height,
                }}
                className={`absolute flex flex-col justify-between rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'border-cyan-400 bg-slate-900 ring-2 ring-cyan-400/25 shadow-xl'
                    : tool.status === 'failed'
                      ? 'border-rose-500/55 bg-rose-950/35 hover:border-rose-400'
                      : tool.status === 'running'
                        ? 'border-cyan-400/70 bg-slate-900/95 node-running-glow'
                        : 'border-slate-800 bg-[#0d111a]/95 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${accent.bg} ${accent.border} ${accent.text}`}
                  >
                    <Terminal className="h-2.5 w-2.5" />
                    {tool.toolName}
                  </span>
                  <div className="flex items-center gap-1 font-mono text-[11px] text-slate-400">
                    <span>{formatDuration(elapsed)}</span>
                    {tool.status === 'running' && (
                      <Loader2 className="h-3 w-3 animate-spin text-cyan-400" />
                    )}
                    {tool.status === 'completed' && (
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                    )}
                    {tool.status === 'failed' && (
                      <AlertTriangle className="h-3 w-3 text-rose-400" />
                    )}
                  </div>
                </div>
                <div className="truncate font-mono text-[11px] text-slate-300/90">
                  {tool.summary}
                </div>
              </button>
            );
          }

          return null;
        })}
      </div>
    </div>
  );
};
