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
  Layers,
  ListTree,
  Crown,
  UserCog,
} from 'lucide-react';
import type { AgentNode, DetectedAiProcess, SessionState, ToolExecutionNode } from '@shared/types';
import { formatDuration, getProviderMeta, getStatusColor, getToolAccent } from '../utils/format';
import { buildAgentHierarchy } from '../utils/agentGraph';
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
  terminal?: DetectedAiProcess;
  /** Ekip müdürüne ad ver (CMD oturum kimliği → ad) */
  onRenameManager?: (sessionId: string, name: string) => void;
}

interface ToolMixEntry {
  name: string;
  count: number;
  failed: number;
  hex: string;
}

interface ToolPanel {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  mix: ToolMixEntry[];
  tools: Array<{ tool: ToolExecutionNode; x: number; y: number }>;
  hidden: number;
  running: number;
}

interface AgentCard {
  agent: AgentNode;
  x: number;
  y: number;
  unlinked: boolean;
}

interface TeamFrame {
  id: string;
  managerId: string;
  sessionId: string;
  managerName: string;
  teamName: string;
  color: string;
  memberCount: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface GraphEdge {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  active: boolean;
  failed: boolean;
  unlinked: boolean;
  color: string;
}

const AGENT_W = 250;
const AGENT_H = 86;
const TOOL_W = 176;
const TOOL_H = 52;
const GAP = 10;
const MIX_H = 30;
const ROW_GAP = 22;
const COMPACT_LIMIT = 6;
const COMPACT_COLS = 3;
const FULL_COLS = 6;

export const AgentFlowGraph: React.FC<Props> = ({ session, now, selected, onSelect, locale, terminal, onRenameManager }) => {
  const [isLight, setIsLight] = useState<boolean>(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('light-theme')
  );
  useEffect(() => {
    const sync = () => setIsLight(document.documentElement.classList.contains('light-theme'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const [renaming, setRenaming] = useState<{ sessionId: string; value: string; x: number; y: number } | null>(null);
  const startRename = (agent: AgentNode, x: number, y: number) => {
    if (!onRenameManager) return;
    setRenaming({ sessionId: agent.sessionId, value: agent.customName || agent.name, x, y });
  };
  const commitRename = () => {
    if (renaming && onRenameManager) onRenameManager(renaming.sessionId, renaming.value.trim());
    setRenaming(null);
  };
  const containerRef = useRef<HTMLDivElement>(null);
  const [showTools, setShowTools] = useState(true);
  const [compact, setCompact] = useState(true);
  const [transform, setTransform] = useState({ x: 40, y: 40, scale: 0.95 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, tx: 0, ty: 0 });
  const lastFitKey = useRef<string>('');

  const layout = useMemo(() => {
    const agents = Object.values(session.agents).sort((a, b) => a.startedAt - b.startedAt);
    const mainAgent = agents.find((a) => a.role === 'main') ?? agents[0];
    const cards: AgentCard[] = [];
    const panels: ToolPanel[] = [];
    const edges: GraphEdge[] = [];
    const frames: TeamFrame[] = [];
    if (!mainAgent) return { cards, panels, edges, frames, width: 800, height: 400 };

    const { children, parentById, unlinkedIds } = buildAgentHierarchy(agents, mainAgent.id);

    // Ağaç sırası: ana ajanın altındaki ajanlar derinlik-öncelikli
    const ordered: Array<{ agent: AgentNode; depth: number }> = [];
    const visited = new Set<string>([mainAgent.id]);
    const walk = (id: string, depth: number) => {
      for (const c of children.get(id) ?? []) {
        if (visited.has(c.id)) continue;
        visited.add(c.id);
        ordered.push({ agent: c, depth });
        walk(c.id, depth + 1);
      }
    };
    walk(mainAgent.id, 1);

    const buildPanel = (owner: AgentNode, x: number, y: number): ToolPanel | null => {
      if (!showTools) return null;
      const all = owner.toolIds
        .map((id) => session.tools[id])
        .filter((tl): tl is ToolExecutionNode => Boolean(tl))
        .sort((a, b) => a.startedAt - b.startedAt);
      if (all.length === 0) return null;

      const mixMap = new Map<string, ToolMixEntry>();
      for (const tl of all) {
        const e = mixMap.get(tl.toolName) ?? { name: tl.toolName, count: 0, failed: 0, hex: getToolAccent(tl.toolName).hex };
        e.count += 1;
        if (tl.status === 'failed') e.failed += 1;
        mixMap.set(tl.toolName, e);
      }
      const mix = [...mixMap.values()].sort((a, b) => b.count - a.count).slice(0, 7);

      // Kompakt mod: çalışan araçlar + en son çağrılar
      let shown = all;
      if (compact && all.length > COMPACT_LIMIT) {
        const running = all.filter((tl) => tl.status === 'running');
        const rest = all.filter((tl) => tl.status !== 'running');
        shown = [...rest.slice(-(COMPACT_LIMIT - Math.min(running.length, COMPACT_LIMIT))), ...running.slice(-COMPACT_LIMIT)]
          .sort((a, b) => a.startedAt - b.startedAt)
          .slice(-COMPACT_LIMIT);
      }
      const cols = Math.min(compact ? COMPACT_COLS : FULL_COLS, Math.max(1, shown.length));
      const width = Math.max(2 * TOOL_W + GAP, cols * TOOL_W + (cols - 1) * GAP);
      const tools = shown.map((tool, i) => ({
        tool,
        x: x + (i % cols) * (TOOL_W + GAP),
        y: y + MIX_H + GAP + Math.floor(i / cols) * (TOOL_H + GAP),
      }));
      const gridRows = Math.ceil(shown.length / cols);
      return {
        id: `panel-${owner.id}`,
        ownerId: owner.id,
        x,
        y,
        width,
        height: MIX_H + GAP + gridRows * TOOL_H + (gridRows - 1) * GAP + (all.length > shown.length ? 28 : 0),
        mix,
        tools,
        hidden: all.length - shown.length,
        running: all.filter((tl) => tl.status === 'running').length,
      };
    };

    // ── Yerleşim: Patron (sol) → Ekip Müdürleri (orta sütun) → Ekip üyeleri (sağ sütun) ──
    // Her müdür ve ekibi renkli bir çerçeve içinde: "Müdür: X · Y ekibi"
    const X0 = 24;
    const X1 = X0 + AGENT_W + 110;
    const X2 = X1 + AGENT_W + 90;
    const FRAME_PAD = 16;
    const FRAME_HEAD = 36;
    let y = 30;
    const rowsTop = y;
    const cardPos = new Map<string, { x: number; y: number }>();

    const mainPanel = buildPanel(mainAgent, X1, y);
    if (mainPanel) {
      panels.push(mainPanel);
      y += Math.max(mainPanel.height, AGENT_H) + ROW_GAP + 10;
    }

    const level1 = [...(children.get(mainAgent.id) ?? [])].sort(
      (a, b) =>
        Number(b.roleTitle === 'manager') - Number(a.roleTitle === 'manager') ||
        (a.teamIndex ?? 999) - (b.teamIndex ?? 999) ||
        a.startedAt - b.startedAt
    );

    const panelEdge = (owner: AgentNode, cx: number, cy: number, panel: ToolPanel) => {
      edges.push({
        id: `e-panel-${owner.id}`,
        fromX: cx + AGENT_W,
        fromY: cy + AGENT_H / 2,
        toX: panel.x,
        toY: panel.y + Math.min(panel.height, AGENT_H) / 2,
        active: panel.running > 0,
        failed: false,
        unlinked: false,
        color: panel.running > 0 ? '#22d3ee' : '#475569',
      });
    };

    for (const top of level1) {
      const isMgr = top.roleTitle === 'manager';
      const blockStart = y;
      const blockTop = y + (isMgr ? FRAME_HEAD : 0);
      let ry = blockTop;
      let blockRight = X1 + AGENT_W;

      // Müdürün kendi araç çağrıları: üye sütununun ilk satırı
      const mgrPanel = buildPanel(top, X2, ry);
      if (mgrPanel) {
        panels.push(mgrPanel);
        blockRight = Math.max(blockRight, mgrPanel.x + mgrPanel.width);
        ry += Math.max(mgrPanel.height, 44) + ROW_GAP;
      }

      // Ekip üyeleri (ve onların alt ajanları)
      const desc: Array<{ agent: AgentNode; depth: number }> = [];
      const collected = new Set<string>([top.id]);
      const collect = (id: string, depth: number) => {
        for (const c of children.get(id) ?? []) {
          if (collected.has(c.id)) continue;
          collected.add(c.id);
          desc.push({ agent: c, depth });
          collect(c.id, depth + 1);
        }
      };
      collect(top.id, 0);
      for (const { agent, depth } of desc) {
        const cx = X2 + depth * 36;
        const panel = buildPanel(agent, cx + AGENT_W + 44, ry);
        const rowH = Math.max(AGENT_H, panel?.height ?? 0);
        const cy = ry + (rowH - AGENT_H) / 2;
        cards.push({ agent, x: cx, y: cy, unlinked: unlinkedIds.has(agent.id) });
        cardPos.set(agent.id, { x: cx, y: cy });
        blockRight = Math.max(blockRight, cx + AGENT_W);
        if (panel) {
          panels.push(panel);
          blockRight = Math.max(blockRight, panel.x + panel.width);
          panelEdge(agent, cx, cy, panel);
        }
        ry += rowH + ROW_GAP;
      }

      const blockBottom = Math.max(blockTop + AGENT_H, ry - ROW_GAP);
      const my = (blockTop + blockBottom) / 2 - AGENT_H / 2;
      cards.push({ agent: top, x: X1, y: my, unlinked: unlinkedIds.has(top.id) });
      cardPos.set(top.id, { x: X1, y: my });
      if (mgrPanel) panelEdge(top, X1, my, mgrPanel);

      if (isMgr) {
        frames.push({
          id: `frame-${top.id}`,
          managerId: top.id,
          sessionId: top.sessionId,
          managerName: top.customName || top.name,
          teamName: top.teamName ?? '',
          color: top.teamColor ?? '#34d399',
          memberCount: desc.length,
          x: X1 - FRAME_PAD,
          y: blockStart,
          width: blockRight - X1 + FRAME_PAD * 2,
          height: blockBottom - blockStart + FRAME_PAD,
        });
        y = blockBottom + FRAME_PAD + ROW_GAP + 6;
      } else {
        y = blockBottom + ROW_GAP;
      }
    }
    const rowsBottom = Math.max(rowsTop + AGENT_H, y - ROW_GAP);

    // Patron kartı en üstte, 1. ekibin hizasında (çok ekip olduğunda ekran dışına kaymaz)
    const mainY = level1.length <= 1 ? Math.max(30, (rowsTop + rowsBottom) / 2 - AGENT_H / 2) : rowsTop + FRAME_HEAD;
    cards.unshift({ agent: mainAgent, x: X0, y: mainY, unlinked: false });
    cardPos.set(mainAgent.id, { x: X0, y: mainY });
    if (mainPanel) panelEdge(mainAgent, X0, mainY, mainPanel);

    // Bağlantı çizgileri: Patron → Müdür → Üye (ekip renginde)
    for (const { agent } of ordered) {
      const parentId = parentById.get(agent.id) ?? mainAgent.id;
      const from = cardPos.get(parentId);
      const to = cardPos.get(agent.id);
      if (!from || !to) continue;
      const sideways = to.x - from.x > AGENT_W / 2;
      const teamColor = agent.teamColor;
      const unlinked = unlinkedIds.has(agent.id);
      edges.push({
        id: `e-agent-${parentId}-${agent.id}`,
        fromX: sideways ? from.x + AGENT_W : from.x + 18,
        fromY: sideways ? from.y + AGENT_H / 2 : from.y + AGENT_H,
        toX: to.x,
        toY: to.y + AGENT_H / 2,
        active: agent.status === 'running',
        failed: agent.status === 'failed',
        unlinked,
        color:
          unlinked
            ? '#94a3b8'
            : agent.status === 'failed'
            ? '#fb7185'
            : teamColor ?? (agent.status === 'running' ? '#22d3ee' : '#34d399'),
      });
    }

    const maxX = Math.max(
      760,
      ...cards.map((c) => c.x + AGENT_W + 40),
      ...panels.map((p) => p.x + p.width + 40),
      ...frames.map((f) => f.x + f.width + 30)
    );
    const maxY = Math.max(
      420,
      ...cards.map((c) => c.y + AGENT_H + 40),
      ...panels.map((p) => p.y + p.height + 40),
      ...frames.map((f) => f.y + f.height + 30)
    );

    return { cards, panels, edges, frames, width: maxX, height: maxY };
  }, [session, showTools, compact]);

  const fitToView = () => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const scaleX = (rect.width - 48) / layout.width;
    const scaleY = (rect.height - 110) / layout.height;
    // Önce genişliğe sığdır; çok uzun grafiklerde okunabilirlik için en az %72 kal, dikeyde kaydırılır
    const nextScale = Math.max(0.35, Math.min(1.05, scaleX, Math.max(scaleY, 0.72)));
    const x = Math.max(20, (rect.width - layout.width * nextScale) / 2);
    const y = layout.height * nextScale > rect.height - 110 ? 60 : Math.max(60, (rect.height - layout.height * nextScale) / 2);
    setTransform({ x, y, scale: nextScale });
  };

  // Oturum, mod veya ajan sayısı değişince otomatik sığdır
  const fitKey = `${session.id}|${compact}|${showTools}|${layout.cards.length}`;
  useEffect(() => {
    if (lastFitKey.current !== fitKey) {
      lastFitKey.current = fitKey;
      fitToView();
    }
  }, [fitKey, layout.width, layout.height]);

  // Ctrl/⌘ + tekerlekte tarayıcının sayfa yakınlaştırmasını engelle (React onWheel pasif olduğu için yerel dinleyici)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const block = (ev: WheelEvent) => {
      ev.preventDefault();
    };
    el.addEventListener('wheel', block, { passive: false });
    return () => el.removeEventListener('wheel', block);
  }, []);

  // Tekerlek: dikey kaydır (Shift: yatay) · Ctrl/⌘ + tekerlek: yakınlaştır
  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      const delta = e.deltaY < 0 ? 1.1 : 0.91;
      setTransform((prev) => ({ ...prev, scale: Math.max(0.3, Math.min(2.0, prev.scale * delta)) }));
      return;
    }
    const dx = e.shiftKey ? e.deltaY : e.deltaX;
    const dy = e.shiftKey ? 0 : e.deltaY;
    setTransform((prev) => ({ ...prev, x: prev.x - dx, y: prev.y - dy }));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-graph-node="true"]')) return;
    setDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, tx: transform.x, ty: transform.y };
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

  const renderAgentCard = ({ agent, x, y, unlinked }: AgentCard) => {
    const isSelected = selected?.kind === 'agent' && selected.id === agent.id;
    const statusStyle = getStatusColor(agent.status);
    const elapsed =
      agent.status === 'running'
        ? Math.max(0, now - agent.startedAt)
        : agent.durationMs ?? (agent.endedAt ? agent.endedAt - agent.startedAt : 0);
    const tools = agent.toolIds.map((id) => session.tools[id]).filter(Boolean);
    const failed = tools.filter((tl) => tl.status === 'failed').length;
    const ok = tools.filter((tl) => tl.status === 'completed').length;
    const successPct = tools.length ? Math.round((ok / tools.length) * 100) : 100;
    const provider = getProviderMeta(agent.provider);
    const isMain = agent.role === 'main';
    const isMgr = agent.roleTitle === 'manager';
    const teamColor = agent.teamColor ?? '#34d399';
    return (
      <button
        key={agent.id}
        data-graph-node="true"
        onClick={() => onSelect({ kind: 'agent', id: agent.id })}
        onDoubleClick={() => isMgr && startRename(agent, x, y)}
        title={unlinked ? t(locale, 'graphUnlinkedAgent') : undefined}
        style={{
          left: x,
          top: y,
          width: AGENT_W,
          height: AGENT_H,
          ...(isMgr && !isSelected ? { borderColor: `${teamColor}aa`, boxShadow: `0 0 0 1px ${teamColor}33` } : {}),
        }}
        className={`absolute flex flex-col justify-between rounded-2xl border p-3 text-left transition-colors cursor-pointer ${
          isLight ? 'shadow-sm' : 'shadow-lg'
        } ${
          agent.status === 'running' ? 'node-running-glow' : ''
        } ${
          isSelected
            ? isLight
              ? 'border-cyan-500 bg-cyan-50 ring-2 ring-cyan-500/30'
              : 'border-cyan-400 bg-slate-900 ring-2 ring-cyan-400/30'
            : isMain
              ? isLight
                ? 'border-indigo-400/80 bg-gradient-to-br from-indigo-50 to-white hover:border-indigo-500'
                : 'border-indigo-500/60 bg-gradient-to-br from-[#141b33] to-[#0e1322] hover:border-indigo-400'
              : isLight
                ? 'border-slate-300 bg-white hover:border-slate-400'
                : 'border-slate-700/80 bg-gradient-to-br from-[#111827] to-[#0c111b] hover:border-slate-500'
        }`}
      >
        <div className="flex items-center gap-2">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
              isMain ? 'border-indigo-500/40 bg-indigo-500/20 text-indigo-300' : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
            }`}
            style={
              isMgr
                ? {
                    borderColor: `${teamColor}99`,
                    backgroundColor: `${teamColor}${isLight ? '26' : '22'}`,
                    color: isLight ? '#0f172a' : teamColor,
                  }
                : undefined
            }
          >
            {isMain ? <Crown className="h-4 w-4" /> : isMgr ? <UserCog className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-bold text-slate-100" title={agent.customName || agent.name}>
                {agent.customName || agent.name}
              </span>
              {isMgr && onRenameManager && (
                <span
                  role="button"
                  tabIndex={0}
                  title={t(locale, 'renameManager')}
                  onClick={(e) => {
                    e.stopPropagation();
                    startRename(agent, x, y);
                  }}
                  className="shrink-0 rounded px-1 text-[11px] text-slate-400 hover:bg-slate-700 hover:text-white"
                >
                  ✎
                </span>
              )}
              <span
                className={`shrink-0 rounded border px-1 font-mono text-[8px] font-bold uppercase ${
                  isLight ? provider.badgeLight : provider.badgeDark
                }`}
              >
                {provider.label}
              </span>
              {unlinked && (
                <span
                  aria-label={t(locale, 'graphUnlinkedAgent')}
                  title={t(locale, 'graphUnlinkedAgent')}
                  className="shrink-0 text-rose-300"
                >
                  <AlertTriangle className="h-3 w-3" />
                </span>
              )}
            </div>
            <div className="truncate font-mono text-[10.5px] text-slate-400">
              {isMain ? (
                <span className="font-semibold text-indigo-300">{t(locale, 'bossLabel')}</span>
              ) : isMgr ? (
                <span className="font-semibold" style={isLight ? { color: '#0f172a' } : { color: teamColor }}>
                  {(agent.teamIndex ?? 0) + 1}. {t(locale, 'teamManagerLabel')}
                </span>
              ) : agent.managerName ? (
                <span style={isLight ? { color: '#334155', fontWeight: 600 } : { color: teamColor }}>
                  ↳ {t(locale, 'managerPrefix')}: {agent.managerName}
                </span>
              ) : (
                <>
                  {agent.agentType}
                  {agent.model ? ` · ${agent.model.replace('claude-', '')}` : ''}
                </>
              )}
            </div>
          </div>
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${statusStyle.dot} ${agent.status === 'running' ? 'animate-pulse' : ''}`} />
        </div>
        <div className="flex items-center justify-between font-mono text-[11px] text-slate-400">
          <span className="flex items-center gap-1">
            <Wrench className="h-3 w-3 text-slate-500" />
            {tools.length} {t(locale, 'toolsUnit')}
          </span>
          <span className={failed ? 'text-rose-300' : 'text-emerald-300'}>%{successPct}</span>
          <span className={agent.status === 'running' ? 'text-cyan-300' : ''}>{formatDuration(elapsed)}</span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full ${failed ? 'bg-gradient-to-r from-emerald-500 to-rose-500' : 'bg-emerald-500'}`}
            style={{ width: `${successPct}%` }}
          />
        </div>
      </button>
    );
  };

  const renderPanel = (panel: ToolPanel) => (
    <React.Fragment key={panel.id}>
      {/* Panel arka planı */}
      <div
        className="pointer-events-none absolute rounded-2xl border border-slate-800/80 bg-slate-950/40"
        style={{ left: panel.x - 8, top: panel.y - 8, width: panel.width + 16, height: panel.height + 16 }}
      />
      {/* Araç dağılımı rozetleri */}
      <div
        className="absolute flex items-center gap-1.5 overflow-hidden"
        style={{ left: panel.x, top: panel.y, width: panel.width, height: MIX_H }}
      >
        <span className="shrink-0 text-[9px] font-semibold uppercase tracking-wider text-slate-500">
          {t(locale, 'graphToolMix')}
        </span>
        {panel.mix.map((m) => (
          <span
            key={m.name}
            className="flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold"
            style={{
              borderColor: `${m.hex}${isLight ? '99' : '66'}`,
              backgroundColor: `${m.hex}${isLight ? '24' : '1f'}`,
              color: isLight ? '#0f172a' : m.hex,
            }}
            title={`${m.name}: ${m.count}${m.failed ? ` (${m.failed} ${t(locale, 'tlFailedShort')})` : ''}`}
          >
            {m.name}
            <span className={isLight ? 'text-slate-700' : 'text-slate-200'}>×{m.count}</span>
            {m.failed > 0 && <span className="text-rose-400">!{m.failed}</span>}
          </span>
        ))}
      </div>
      {panel.hidden > 0 && (
        <button
          data-graph-node="true"
          onClick={() => setCompact(false)}
          className="absolute flex items-center justify-center rounded-md border border-dashed border-slate-700 bg-slate-900/70 font-mono text-[10px] text-slate-400 transition hover:border-indigo-400 hover:text-indigo-200 cursor-pointer"
          style={{ left: panel.x, top: panel.y + panel.height - 20, width: panel.width, height: 20 }}
        >
          +{panel.hidden} {t(locale, 'graphOlder')} · {t(locale, 'graphAllTools')} →
        </button>
      )}
      {panel.tools.map(({ tool, x, y }) => {
        const isSelected = selected?.kind === 'tool' && selected.id === tool.id;
        const accent = getToolAccent(tool.toolName);
        const elapsed =
          tool.status === 'running'
            ? Math.max(0, now - tool.startedAt)
            : tool.durationMs ?? (tool.endedAt ? tool.endedAt - tool.startedAt : 0);
        return (
          <button
            key={tool.id}
            data-graph-node="true"
            onClick={() => onSelect({ kind: 'tool', id: tool.id })}
            style={{ left: x, top: y, width: TOOL_W, height: TOOL_H }}
            className={`absolute flex flex-col justify-between rounded-lg border px-2 py-1.5 text-left transition-colors cursor-pointer ${
              isSelected
                ? 'border-cyan-400 bg-slate-900 ring-2 ring-cyan-400/25'
                : tool.status === 'failed'
                  ? 'border-rose-500/50 bg-rose-950/40 hover:border-rose-400'
                  : tool.status === 'running'
                    ? 'border-cyan-400/70 bg-slate-900 node-running-glow'
                    : 'border-slate-800 bg-[#0d111a] hover:border-slate-600'
            }`}
            title={tool.summary}
          >
            <div className="flex items-center justify-between gap-1">
              <span className={`inline-flex min-w-0 items-center gap-1 truncate font-mono text-[10px] font-semibold ${accent.text}`}>
                <Terminal className="h-2.5 w-2.5 shrink-0" />
                <span className="truncate">{tool.toolName}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1 font-mono text-[10px] text-slate-400">
                {formatDuration(elapsed)}
                {tool.status === 'running' && <Loader2 className="h-3 w-3 animate-spin text-cyan-400" />}
                {tool.status === 'completed' && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
                {tool.status === 'failed' && <AlertTriangle className="h-3 w-3 text-rose-400" />}
              </span>
            </div>
            <div className="truncate font-mono text-[10px] text-slate-300/90">{tool.summary}</div>
          </button>
        );
      })}
    </React.Fragment>
  );

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      className={`relative h-full w-full overflow-hidden bg-[#090b10] select-none ${
        dragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
    >
      {/* Kontroller */}
      <div className="absolute top-3 left-3 z-20 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-1.5 rounded-xl border border-slate-800/90 bg-slate-950/90 p-1.5 shadow-xl backdrop-blur-md">
        <button
          onClick={() => setTransform((p) => ({ ...p, scale: Math.min(2, p.scale * 1.15) }))}
          className="rounded-lg p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
          title="Zoom +"
        >
          <Plus className="h-4 w-4" />
        </button>
        <span className="min-w-[44px] text-center font-mono text-xs text-slate-300">{Math.round(transform.scale * 100)}%</span>
        <button
          onClick={() => setTransform((p) => ({ ...p, scale: Math.max(0.3, p.scale * 0.85) }))}
          className="rounded-lg p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
          title="Zoom −"
        >
          <Minus className="h-4 w-4" />
        </button>
        <div className="mx-1 h-4 w-px bg-slate-800" />
        <button
          onClick={fitToView}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          {t(locale, 'fitView')}
        </button>
        {terminal && (
          <span
            className="flex min-w-0 items-center gap-1.5 border-l border-slate-700 px-2 text-[10px] text-slate-300"
            title={`${terminal.label} · PID ${terminal.pid}`}
          >
            <Terminal className="h-3 w-3 shrink-0 text-cyan-300" />
            <span className="max-w-[150px] truncate font-medium">{terminal.label}</span>
            <span className="shrink-0 font-mono text-slate-500">PID {terminal.pid}</span>
            {session.source === 'process' && (
              <span className="hidden text-amber-300 sm:inline">{t(locale, 'graphWaitingForTelemetry')}</span>
            )}
          </span>
        )}
        <button
          onClick={() => setShowTools((v) => !v)}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
            showTools ? 'border border-cyan-500/30 bg-cyan-500/15 text-cyan-100' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          {showTools ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          {showTools ? t(locale, 'showTools') : t(locale, 'hideTools')}
        </button>
        {showTools && (
          <div className="flex items-center rounded-lg border border-slate-800 p-0.5">
            <button
              onClick={() => setCompact(true)}
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
                compact ? 'bg-indigo-500/20 text-indigo-100' : 'text-slate-300 hover:text-slate-100'
              }`}
            >
              <Layers className="h-3 w-3" />
              {t(locale, 'graphCompact')}
            </button>
            <button
              onClick={() => setCompact(false)}
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
                !compact ? 'bg-indigo-500/20 text-indigo-100' : 'text-slate-300 hover:text-slate-100'
              }`}
            >
              <ListTree className="h-3 w-3" />
              {t(locale, 'graphAllTools')}
            </button>
          </div>
        )}
      </div>

      {/* Lejant */}
      <div className="absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-3 rounded-xl border border-slate-800/80 bg-slate-950/85 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur-md">
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400" />{t(locale, 'running')}</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-400" />{t(locale, 'completed')}</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-400" />{t(locale, 'failed')}</span>
        {compact && showTools && (
          <span className="text-slate-500">· {t(locale, 'graphLatest')}: {COMPACT_LIMIT}</span>
        )}
      </div>

      <div
        style={{
          transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
          transformOrigin: '0 0',
          width: layout.width,
          height: layout.height,
        }}
        className="relative"
      >
        <svg width={layout.width} height={layout.height} className="pointer-events-none absolute inset-0 overflow-visible">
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
            const vertical = Math.abs(edge.toX - edge.fromX) < 60;
            const pathD = vertical
              ? `M ${edge.fromX} ${edge.fromY} L ${edge.fromX} ${edge.toY} L ${edge.toX} ${edge.toY}`
              : (() => {
                  const dx = Math.max(36, Math.abs(edge.toX - edge.fromX) * 0.5);
                  return `M ${edge.fromX} ${edge.fromY} C ${edge.fromX + dx} ${edge.fromY}, ${edge.toX - dx} ${edge.toY}, ${edge.toX} ${edge.toY}`;
                })();
            return (
              <g key={edge.id}>
                <path
                  d={pathD}
                  fill="none"
                  stroke={edge.color}
                  strokeOpacity={edge.active ? 0.55 : 0.35}
                  strokeWidth={edge.active ? 2.5 : 1.75}
                  strokeDasharray={edge.unlinked ? '4 6' : undefined}
                />
                {edge.active && (
                  <path d={pathD} fill="none" stroke={edge.color} strokeWidth={2.5} filter="url(#edge-glow)" className="edge-flow-active" />
                )}
                <circle cx={edge.toX} cy={edge.toY} r={3.5} fill={edge.color} fillOpacity={edge.active ? 1 : 0.7} />
              </g>
            );
          })}
        </svg>

        {/* Ekip çerçeveleri: Müdür: X · Y ekibi */}
        {layout.frames.map((f) => (
          <div
            key={f.id}
            className="pointer-events-none absolute rounded-3xl border-2 border-dashed"
            style={{
              left: f.x,
              top: f.y,
              width: f.width,
              height: f.height,
              borderColor: `${f.color}66`,
              background: `linear-gradient(180deg, ${f.color}14 0%, transparent 120px)`,
            }}
          >
            <div
              data-graph-node="true"
              className="graph-frame-pill pointer-events-auto absolute -top-3.5 left-5 flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold shadow-md"
              style={{ borderColor: `${f.color}bb`, color: isLight ? '#0f172a' : f.color }}
              onDoubleClick={() => {
                const card = layout.cards.find((c) => c.agent.id === f.managerId);
                if (card) startRename(card.agent, card.x, card.y);
              }}
            >
              <UserCog className="h-3.5 w-3.5" style={{ color: isLight ? '#334155' : f.color }} />
              <span className={isLight ? 'text-slate-700' : 'text-slate-200'}>
                {t(locale, 'managerPrefix')}:{' '}
                <span style={{ color: isLight ? '#0f172a' : f.color }} className="font-bold">
                  {f.managerName}
                </span>
              </span>
              <span className="text-slate-500">·</span>
              <span className={isLight ? 'text-slate-700' : ''}>{f.teamName}</span>
              <span className="rounded-full bg-slate-800 px-1.5 font-mono text-[10px] text-slate-300">
                {f.memberCount} {t(locale, 'agentsUnit')}
              </span>
              {onRenameManager && (
                <button
                  onClick={() => {
                    const card = layout.cards.find((c) => c.agent.id === f.managerId);
                    if (card) startRename(card.agent, card.x, card.y);
                  }}
                  title={t(locale, 'renameManager')}
                  className="rounded px-1 text-slate-400 hover:bg-slate-700 hover:text-white"
                >
                  ✎
                </button>
              )}
            </div>
          </div>
        ))}

        {layout.panels.map(renderPanel)}
        {layout.cards.map(renderAgentCard)}

        {/* Müdür adı düzenleme kutusu */}
        {renaming && (
          <div
            data-graph-node="true"
            className="absolute z-30 w-[270px] rounded-xl border border-cyan-500/50 bg-slate-950/95 p-2.5 shadow-2xl"
            style={{ left: renaming.x, top: renaming.y + AGENT_H + 6 }}
          >
            <div className="mb-1.5 text-[11px] font-semibold text-slate-300">{t(locale, 'renameManager')}</div>
            <input
              autoFocus
              maxLength={32}
              value={renaming.value}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                else if (e.key === 'Escape') setRenaming(null);
              }}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
            <div className="mt-1.5 flex items-center justify-between">
              <span className="text-[10px] text-slate-500">{t(locale, 'renameDeskHint')}</span>
              <button
                onClick={commitRename}
                className="rounded-md bg-cyan-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-cyan-400"
              >
                {t(locale, 'saveLabel')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
