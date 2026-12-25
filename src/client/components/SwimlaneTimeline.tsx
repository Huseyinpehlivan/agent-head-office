import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Activity, Bot, Cpu, Radio, AlertTriangle } from 'lucide-react';
import type { AgentNode, SessionState, ToolExecutionNode } from '@shared/types';
import { formatDuration, getStatusColor, getToolAccent } from '../utils/format';
import { type Locale, t } from '../i18n';
import type { SelectedItem } from './AgentFlowGraph';

interface Props {
  session: SessionState;
  now: number;
  selected: SelectedItem;
  onSelect: (item: SelectedItem) => void;
  locale: Locale;
}

/** Görünür zaman penceresi seçenekleri (ms). 0 = tüm oturumu ekrana sığdır */
const WINDOW_OPTIONS: Array<{ id: string; ms: number; label: { tr: string; en: string } }> = [
  { id: 'fit', ms: 0, label: { tr: 'Sığdır', en: 'Fit' } },
  { id: '1m', ms: 60_000, label: { tr: '1 dk', en: '1 min' } },
  { id: '5m', ms: 5 * 60_000, label: { tr: '5 dk', en: '5 min' } },
  { id: '15m', ms: 15 * 60_000, label: { tr: '15 dk', en: '15 min' } },
  { id: '1h', ms: 60 * 60_000, label: { tr: '1 saat', en: '1 hour' } },
];

/** Cetvel adımları — en az ~110px aralık bırakan ilk adım seçilir */
const TICK_STEPS = [
  1_000, 2_000, 5_000, 10_000, 15_000, 30_000, 60_000, 120_000, 300_000, 600_000, 900_000,
  1_800_000, 3_600_000, 7_200_000,
];

const LABEL_W = 232;
const BAR_H = 24;
const ROW_GAP = 5;
const LANE_PAD = 10;
const MIN_BAR_PX = 4;

function clockLabel(ts: number, withSeconds: boolean, locale: Locale): string {
  return new Date(ts).toLocaleTimeString(locale === 'tr' ? 'tr-TR' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' } : {}),
  });
}

interface PackedTool {
  tool: ToolExecutionNode;
  row: number;
  left: number;
  width: number;
  end: number;
}

interface Lane {
  agent: AgentNode;
  tools: PackedTool[];
  rows: number;
  height: number;
  startPx: number;
  endPx: number;
  failed: number;
  running: number;
}

export const SwimlaneTimeline: React.FC<Props> = ({ session, now, selected, onSelect, locale }) => {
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

  const scrollRef = useRef<HTMLDivElement>(null);
  const [viewportW, setViewportW] = useState(900);
  const [windowId, setWindowId] = useState<string>('fit');
  const [followLive, setFollowLive] = useState(true);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => setViewportW(Math.max(320, el.clientWidth - LABEL_W - 24));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isLive = session.status === 'running';

  const model = useMemo(() => {
    const tools = Object.values(session.tools);
    const minTime = Math.min(session.startedAt, ...tools.map((tl) => tl.startedAt));
    const maxTime = Math.max(
      isLive ? now : session.endedAt ?? session.updatedAt,
      ...tools.map((tl) => tl.endedAt ?? (tl.status === 'running' ? now : tl.startedAt)),
      minTime + 5_000
    );
    const span = maxTime - minTime;

    const win = WINDOW_OPTIONS.find((o) => o.id === windowId)?.ms ?? 0;
    const fitPx = viewportW / span;
    const pxPerMs = win > 0 && win < span ? viewportW / win : fitPx;
    const contentW = Math.max(viewportW, Math.ceil(span * pxPerMs));
    const x = (ts: number) => (ts - minTime) * pxPerMs;

    const step = TICK_STEPS.find((s) => s * pxPerMs >= 110) ?? TICK_STEPS[TICK_STEPS.length - 1];
    const firstTick = Math.floor(minTime / step) * step;
    const slices: Array<{ start: number; left: number; width: number; count: number; failed: number }> = [];
    for (let ts = firstTick; ts < maxTime; ts += step) {
      const left = Math.max(0, x(ts));
      const right = Math.min(contentW, x(ts + step));
      slices.push({ start: ts, left, width: Math.max(0, right - left), count: 0, failed: 0 });
    }
    for (const tl of tools) {
      const idx = Math.floor((tl.startedAt - firstTick) / step);
      const slice = slices[idx];
      if (slice) {
        slice.count += 1;
        if (tl.status === 'failed') slice.failed += 1;
      }
    }
    const maxCount = Math.max(1, ...slices.map((s) => s.count));

    const agents = Object.values(session.agents).sort((a, b) => {
      if (a.role === 'main' && b.role !== 'main') return -1;
      if (b.role === 'main' && a.role !== 'main') return 1;
      return a.startedAt - b.startedAt;
    });

    const lanes: Lane[] = agents.map((agent) => {
      const agentTools = agent.toolIds
        .map((id) => session.tools[id])
        .filter((tl): tl is ToolExecutionNode => Boolean(tl))
        .sort((a, b) => a.startedAt - b.startedAt);
      // Yalnızca ZAMANDA gerçekten çakışan araçlar alt satırlara ayrılır → gerçek paralellik görünür olur
      const rowEnds: number[] = []; // her satırdaki son aracın bitiş zamanı (ms)
      const packed: PackedTool[] = agentTools.map((tool) => {
        const end = tool.endedAt ?? (tool.status === 'running' ? now : tool.startedAt + (tool.durationMs ?? 0));
        const left = x(tool.startedAt);
        const width = Math.max(MIN_BAR_PX, x(end) - left);
        let row = rowEnds.findIndex((re) => re <= tool.startedAt);
        if (row === -1) {
          row = rowEnds.length;
          rowEnds.push(end);
        } else {
          rowEnds[row] = end;
        }
        return { tool, row, left, width, end };
      });
      const rows = Math.max(1, rowEnds.length);
      const agentEnd = agent.endedAt ?? (agent.status === 'running' ? now : session.updatedAt);
      return {
        agent,
        tools: packed,
        rows,
        height: LANE_PAD * 2 + rows * BAR_H + (rows - 1) * ROW_GAP,
        startPx: x(agent.startedAt),
        endPx: Math.max(x(agent.startedAt) + MIN_BAR_PX, x(agentEnd)),
        failed: agentTools.filter((tl) => tl.status === 'failed').length,
        running: agentTools.filter((tl) => tl.status === 'running').length,
      };
    });

    return {
      minTime,
      maxTime,
      span,
      pxPerMs,
      contentW,
      step,
      slices,
      maxCount,
      lanes,
      nowPx: isLive ? x(now) : null,
      withSeconds: step < 60_000,
      totalTools: tools.length,
    };
  }, [session, now, viewportW, windowId, isLive]);

  // Canlı oturumda en sağa (şimdiye) otomatik kaydır
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !followLive) return;
    el.scrollLeft = el.scrollWidth;
  }, [model.contentW, followLive, windowId]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 24;
    if (atEnd !== followLive) setFollowLive(atEnd);
  };

  const DENSITY_H = 56;
  const RULER_H = 30;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#090b10] p-4">
      {/* Başlık + kontroller */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-cyan-400" />
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            {t(locale, 'timelineHint')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-slate-500">{t(locale, 'tlWindow')}:</span>
          <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5">
            {WINDOW_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  setWindowId(opt.id);
                  setFollowLive(true);
                }}
                className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold transition cursor-pointer ${
                  windowId === opt.id
                    ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/40'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {opt.label[locale]}
              </button>
            ))}
          </div>
          {!followLive && isLive && (
            <button
              onClick={() => setFollowLive(true)}
              className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
            >
              <Radio className="h-3 w-3 animate-pulse" />
              {t(locale, 'tlGoLive')}
            </button>
          )}
          <span className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 font-mono text-[11px] text-slate-400">
            {t(locale, 'totalSpan')}: <strong className="text-cyan-300">{formatDuration(model.span)}</strong>
            {' · '}
            {clockLabel(model.minTime, true, locale)} → {clockLabel(model.maxTime, true, locale)}
            {' · '}
            {model.totalTools} {t(locale, 'callsUnit')}
          </span>
        </div>
      </div>

      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="relative flex-1 overflow-auto rounded-2xl border border-slate-800/90 bg-[#0c1018]"
      >
        <div className="relative" style={{ width: LABEL_W + model.contentW + 24 }}>
          {/* Zaman dilimi bantları (tüm kulvarların arkasında) */}
          <div
            className="pointer-events-none absolute top-0 bottom-0"
            style={{ left: LABEL_W, width: model.contentW }}
          >
            {model.slices.map((s, i) => (
              <div
                key={s.start}
                className={`absolute top-0 bottom-0 border-l ${
                  isLight
                    ? `border-slate-200 ${i % 2 === 0 ? 'bg-slate-100/70' : 'bg-white'}`
                    : `border-slate-800/70 ${i % 2 === 0 ? 'bg-slate-900/40' : ''}`
                }`}
                style={{ left: s.left, width: s.width }}
              />
            ))}
            {model.nowPx !== null && (
              <div
                className="absolute top-0 bottom-0 w-px bg-emerald-400/80 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
                style={{ left: model.nowPx }}
              />
            )}
          </div>

          {/* Cetvel */}
          <div className="sticky top-0 z-30 flex border-b border-slate-800 bg-[#0c1018]/95 backdrop-blur" style={{ height: RULER_H }}>
            <div
              className="sticky left-0 z-40 flex shrink-0 items-center border-r border-slate-800 bg-[#0c1018] px-4 text-[10px] font-semibold uppercase tracking-wider text-slate-500"
              style={{ width: LABEL_W }}
            >
              {t(locale, 'agentLane')}
            </div>
            <div className="relative" style={{ width: model.contentW }}>
              {model.slices.map((s) =>
                s.width >= 64 ? (
                  <div
                    key={s.start}
                    className="absolute top-0 flex h-full items-center pl-1.5 font-mono text-[10px] text-slate-400"
                    style={{ left: s.left }}
                  >
                    {clockLabel(s.start, model.withSeconds, locale)}
                  </div>
                ) : null
              )}
              {model.nowPx !== null && (
                <div
                  className="absolute top-1 -translate-x-1/2 rounded bg-emerald-500 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-950"
                  style={{ left: model.nowPx }}
                >
                  {t(locale, 'tlNow')}
                </div>
              )}
            </div>
          </div>

          {/* Aktivite yoğunluğu: her zaman dilimindeki araç çağrısı sayısı */}
          <div className="relative flex border-b border-slate-800" style={{ height: DENSITY_H }}>
            <div
              className="sticky left-0 z-20 flex shrink-0 flex-col justify-center border-r border-slate-800 bg-[#0c1018] px-4"
              style={{ width: LABEL_W }}
            >
              <span className="text-[11px] font-semibold text-slate-300">{t(locale, 'tlDensity')}</span>
              <span className="font-mono text-[10px] text-slate-500">
                {formatDuration(model.step)} · {t(locale, 'tlPerSlice')}
              </span>
            </div>
            <div className="relative" style={{ width: model.contentW }}>
              {model.slices.map((s) => {
                if (s.count === 0 || s.width <= 0) return null;
                const hPct = (s.count / model.maxCount) * 100;
                const barH = Math.max(4, (DENSITY_H - 18) * (hPct / 100));
                return (
                  <div
                    key={s.start}
                    className="absolute bottom-1 flex flex-col items-center justify-end"
                    style={{ left: s.left + 3, width: Math.max(4, s.width - 6) }}
                    title={`${clockLabel(s.start, true, locale)} — ${s.count} ${t(locale, 'callsUnit')}${
                      s.failed ? `, ${s.failed} ${t(locale, 'tlFailedShort')}` : ''
                    }`}
                  >
                    {s.width > 26 && (
                      <span className="mb-0.5 font-mono text-[9px] font-semibold text-cyan-200">{s.count}</span>
                    )}
                    <div
                      className={`w-full rounded-t ${s.failed > 0 ? 'bg-gradient-to-t from-rose-600/80 to-amber-400/70' : 'bg-gradient-to-t from-cyan-600/70 to-cyan-300/80'}`}
                      style={{ height: barH }}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Ajan kulvarları */}
          {model.lanes.map((lane) => {
            const { agent } = lane;
            const isAgentSelected = selected?.kind === 'agent' && selected.id === agent.id;
            const statusColor = getStatusColor(agent.status);
            const agentEnd = agent.endedAt ?? (agent.status === 'running' ? now : session.updatedAt);
            return (
              <div key={agent.id} className="relative flex border-b border-slate-800/70" style={{ height: lane.height }}>
                <button
                  onClick={() => onSelect({ kind: 'agent', id: agent.id })}
                  className={`sticky left-0 z-20 flex shrink-0 items-center gap-2.5 border-r border-slate-800 px-3 text-left transition cursor-pointer ${
                    isAgentSelected
                      ? isLight
                        ? 'bg-cyan-50 border-l-2 border-l-cyan-600'
                        : 'bg-cyan-950/80'
                      : isLight
                        ? 'bg-white hover:bg-slate-50'
                        : 'bg-[#0c1018] hover:bg-slate-900'
                  }`}
                  style={{ width: LABEL_W }}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      agent.role === 'main' ? 'bg-indigo-500/20 text-indigo-300' : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {agent.role === 'main' ? <Cpu className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${statusColor.dot} ${agent.status === 'running' ? 'animate-pulse' : ''}`} />
                      <span className="truncate text-xs font-semibold text-slate-100" title={agent.customName || agent.name}>
                        {agent.customName || agent.name}
                      </span>
                      {lane.failed > 0 && <AlertTriangle className="h-3 w-3 shrink-0 text-rose-400" />}
                    </div>
                    <div className="truncate font-mono text-[10px] text-slate-500">
                      {agent.toolIds.length} {t(locale, 'toolsUnit')} · {formatDuration(Math.max(0, agentEnd - agent.startedAt))}
                      {lane.rows > 1 ? ` · ${lane.rows}× ${t(locale, 'tlParallel')}` : ''}
                    </div>
                  </div>
                </button>

                <div className="relative" style={{ width: model.contentW }}>
                  {/* Ajanın yaşam süresi */}
                  <div
                    className={`absolute rounded-md border ${
                      isLight
                        ? 'border-slate-300/80 bg-slate-200/55'
                        : 'border-slate-700/40 bg-slate-800/25'
                    }`}
                    style={{ left: lane.startPx, width: lane.endPx - lane.startPx, top: 4, bottom: 4 }}
                  />
                  {lane.tools.length === 0 && (
                    <div
                      className={`absolute inset-y-0 flex items-center pl-3 text-[10px] italic ${
                        isLight ? 'text-slate-500' : 'text-slate-600'
                      }`}
                      style={{ left: lane.startPx }}
                    >
                      {t(locale, 'tlNoTools')}
                    </div>
                  )}
                  {lane.tools.map(({ tool, row, left, width, end }) => {
                    const accent = getToolAccent(tool.toolName);
                    const isSel = selected?.kind === 'tool' && selected.id === tool.id;
                    const isRunning = tool.status === 'running';
                    const isFailed = tool.status === 'failed';
                    const color = isFailed ? '#e11d48' : accent.hex;
                    return (
                      <button
                        key={tool.id}
                        onClick={() => onSelect({ kind: 'tool', id: tool.id })}
                        title={`${tool.toolName} · ${clockLabel(tool.startedAt, true, locale)} · ${formatDuration(
                          Math.max(0, end - tool.startedAt)
                        )}\n${tool.summary}`}
                        className={`absolute flex items-center overflow-hidden rounded-md border px-1.5 text-left transition cursor-pointer hover:z-10 ${
                          isLight ? 'hover:brightness-95' : 'hover:brightness-125'
                        } ${
                          isSel ? (isLight ? 'z-10 ring-2 ring-cyan-600' : 'z-10 ring-2 ring-cyan-300') : ''
                        } ${isRunning ? 'animate-pulse' : ''}`}
                        style={{
                          left,
                          width,
                          top: LANE_PAD + row * (BAR_H + ROW_GAP),
                          height: BAR_H,
                          backgroundColor: isLight
                            ? `${color}${isRunning ? '36' : '24'}`
                            : `${color}${isRunning ? '55' : '33'}`,
                          borderColor: isLight ? `${color}cc` : `${color}${isFailed ? 'ff' : 'aa'}`,
                        }}
                      >
                        {width > 54 && (
                          <span
                            className={`truncate font-mono text-[10px] font-semibold ${
                              isLight ? 'text-slate-900' : 'text-slate-100'
                            }`}
                          >
                            {tool.toolName}
                            {width > 150 && (
                              <span className={isLight ? 'font-normal text-slate-700' : 'font-normal text-slate-300'}>
                                {' '}· {tool.summary}
                              </span>
                            )}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Lejant */}
      <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm border border-cyan-400 bg-cyan-400/40" /> {t(locale, 'tlRunningShort')}</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm border border-emerald-400/70 bg-emerald-400/20" /> {t(locale, 'tlDoneShort')}</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm border border-rose-500 bg-rose-500/30" /> {t(locale, 'tlFailedShort')}</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-px bg-emerald-400" /> {t(locale, 'tlNow')}</span>
        <span className="text-slate-500">· {formatDuration(model.step)} / {locale === 'tr' ? 'dilim' : 'slice'}</span>
      </div>
    </div>
  );
};
