import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coffee,
  Crown,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Monitor,
  Pencil,
  Server,
  Users,
  Wrench,
} from 'lucide-react';
import type { AgentNode, DetectedAiProcess, SessionState, ToolExecutionNode } from '@shared/types';
import { describeToolAction, type Locale, t } from '../i18n';
import type { OfficeSettings } from '../types/officeSettings';
import { formatDuration, getProviderMeta, getToolAccent } from '../utils/format';
import {
  buildOffice2DModel,
  staysSeated2D,
  type Office2DDeskSlot,
} from '../utils/office2dLayout';
import type { SelectedItem } from './AgentFlowGraph';

interface Props {
  session: SessionState;
  now: number;
  selected: SelectedItem;
  onSelect: (item: SelectedItem) => void;
  locale: Locale;
  settings: OfficeSettings;
  detectedProcesses: DetectedAiProcess[];
  onRenameDesk?: (key: string, name: string) => void;
}

function getAgentDisplayName(agent: AgentNode, bossName: string): string {
  if (agent.customName && agent.customName.trim()) return agent.customName.trim();
  if (agent.role === 'main') return bossName || agent.name;
  return agent.name;
}

function getActionSummary(
  agent: AgentNode,
  latestTool: ToolExecutionNode | null,
  locale: Locale
): { text: string; tone: 'running' | 'failed' | 'completed' | 'idle'; accent: string } {
  if (latestTool?.status === 'running') {
    return {
      text: describeToolAction(latestTool.toolName, latestTool.summary, locale),
      tone: 'running',
      accent: getToolAccent(latestTool.toolName).hex,
    };
  }
  if (latestTool?.status === 'failed' || agent.status === 'failed') {
    return {
      text: t(locale, 'officeError'),
      tone: 'failed',
      accent: '#f43f5e',
    };
  }
  if (agent.status === 'idle' && staysSeated2D(agent)) {
    return {
      text: locale === 'tr' ? 'Komut bekliyor' : 'Waiting for a command',
      tone: 'idle',
      accent: '#38bdf8',
    };
  }
  if (agent.status === 'completed' || agent.taskCompleted) {
    return {
      text: staysSeated2D(agent) ? t(locale, 'officeDone') : t(locale, 'officeBreak'),
      tone: 'completed',
      accent: '#10b981',
    };
  }
  if (agent.task && agent.task.trim()) {
    return {
      text: agent.task.trim(),
      tone: 'running',
      accent: '#38bdf8',
    };
  }
  return {
    text: t(locale, 'officeThinking'),
    tone: 'running',
    accent: '#06b6d4',
  };
}

export const Office2DScene: React.FC<Props> = ({
  session,
  now,
  selected,
  onSelect,
  locale,
  settings,
  onRenameDesk,
}) => {
  const isLight = settings.theme === 'light';
  const [compact, setCompact] = useState(false);
  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const model = useMemo(() => buildOffice2DModel(session, settings), [session, settings]);

  const startRename = (e: React.MouseEvent, deskKey: string, currentName: string) => {
    e.stopPropagation();
    if (!onRenameDesk) return;
    setRenamingKey(deskKey);
    setRenameDraft(currentName);
  };

  const commitRename = () => {
    if (renamingKey && onRenameDesk) {
      onRenameDesk(renamingKey, renameDraft.trim());
    }
    setRenamingKey(null);
  };

  const isSelectedAgent = (agentId: string | undefined) =>
    Boolean(agentId && selected?.kind === 'agent' && selected.id === agentId);

  const renderStatusDot = (tone: 'running' | 'failed' | 'completed' | 'idle') => {
    if (tone === 'running') {
      return (
        <span className="relative flex h-2.5 w-2.5 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-70" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-cyan-400" />
        </span>
      );
    }
    if (tone === 'failed') {
      return <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500" />;
    }
    if (tone === 'completed') {
      return <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500" />;
    }
    return <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-400" />;
  };

  const renderDeskCard = (
    slot: Office2DDeskSlot,
    accentColor: string,
    variant: 'boss' | 'manager' | 'pod'
  ) => {
    const { agent, latestTool, deskKey, deskName } = slot;
    const active = Boolean(agent);
    const selectedNow = isSelectedAgent(agent?.id);
    const prov = agent ? getProviderMeta(agent.provider) : null;
    const summary = agent ? getActionSummary(agent, latestTool, locale) : null;
    const elapsedMs = agent
      ? Math.max(0, (agent.endedAt ?? now) - agent.startedAt)
      : 0;
    const monitorColor = summary?.accent ?? accentColor;

    const cardSurface = isLight
      ? active
        ? selectedNow
          ? 'border-sky-600 bg-sky-50/90 shadow-md ring-2 ring-sky-500/30'
          : 'border-slate-300 bg-white shadow-sm hover:border-sky-500 hover:shadow'
        : 'border-dashed border-slate-300/90 bg-slate-50/70 text-slate-400'
      : active
        ? selectedNow
          ? 'border-cyan-400 bg-cyan-950/50 shadow-lg ring-2 ring-cyan-400/30'
          : 'border-slate-700/90 bg-[#111827]/95 hover:border-cyan-500/70'
        : 'border-dashed border-slate-800 bg-[#0b101b]/60 text-slate-500';

    return (
      <div
        key={deskKey}
        role={agent ? 'button' : undefined}
        tabIndex={agent ? 0 : undefined}
        onClick={() => agent && onSelect({ kind: 'agent', id: agent.id })}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && agent && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onSelect({ kind: 'agent', id: agent.id });
          }
        }}
        className={`group relative flex flex-col justify-between rounded-xl border transition ${
          compact ? 'p-2.5' : 'p-3'
        } ${agent ? 'cursor-pointer' : 'cursor-default'} ${cardSurface}`}
      >
        {/* Top bar: desk plate + rename trigger + status dot */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {variant === 'boss' ? (
              <Crown className={`h-3.5 w-3.5 shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
            ) : (
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: active ? accentColor : isLight ? '#cbd5e1' : '#334155' }}
              />
            )}
            {renamingKey === deskKey ? (
              <input
                type="text"
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename();
                  if (e.key === 'Escape') setRenamingKey(null);
                }}
                className={`w-28 rounded border px-1.5 py-0.5 text-[11px] font-medium outline-none ${
                  isLight
                    ? 'border-sky-500 bg-white text-slate-900'
                    : 'border-cyan-400 bg-slate-900 text-slate-100'
                }`}
              />
            ) : (
              <span
                className={`truncate text-[11px] font-semibold uppercase tracking-wide ${
                  isLight ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                {deskName}
              </span>
            )}
            {onRenameDesk && renamingKey !== deskKey && (
              <button
                type="button"
                title={t(locale, 'renameDeskTitle')}
                onClick={(e) => startRename(e, deskKey, deskName)}
                className={`rounded p-0.5 opacity-0 transition group-hover:opacity-100 cursor-pointer ${
                  isLight ? 'text-slate-400 hover:bg-slate-200 hover:text-slate-700' : 'text-slate-500 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                <Pencil className="h-2.5 w-2.5" />
              </button>
            )}
          </div>

          {summary ? renderStatusDot(summary.tone) : null}
        </div>

        {/* Desk body: agent identity + live monitor strip */}
        {agent && summary ? (
          <div className="mt-2 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div
                  className={`truncate text-sm font-semibold ${
                    isLight ? 'text-slate-900' : 'text-slate-100'
                  }`}
                >
                  {getAgentDisplayName(agent, settings.bossName)}
                </div>
                {!compact && agent.model && (
                  <div className={`truncate font-mono text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {agent.model}
                  </div>
                )}
              </div>
              {prov && (
                <span
                  className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                    isLight ? prov.badgeLight : prov.badgeDark
                  }`}
                >
                  {prov.label}
                </span>
              )}
            </div>

            {/* Simulated 2D desk monitor strip */}
            <div
              className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-[11px] ${
                isLight
                  ? 'border-slate-200 bg-slate-50 text-slate-700'
                  : 'border-slate-800 bg-[#090d16] text-slate-300'
              }`}
              style={{ borderLeftWidth: '3px', borderLeftColor: monitorColor }}
            >
              <Monitor className="h-3.5 w-3.5 shrink-0" style={{ color: monitorColor }} />
              <span className="min-w-0 flex-1 truncate">{summary.text}</span>
            </div>

            {!compact && (
              <div
                className={`flex items-center justify-between text-[10px] ${
                  isLight ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                <span className="flex items-center gap-1">
                  <Wrench className="h-3 w-3" />
                  {agent.toolIds.length} {t(locale, 'toolsUnit')}
                </span>
                <span className="font-mono">{formatDuration(elapsedMs)}</span>
              </div>
            )}
          </div>
        ) : (
          <div
            className={`mt-3 flex items-center justify-center rounded-lg border border-dashed py-3 text-[11px] ${
              isLight ? 'border-slate-200 text-slate-400' : 'border-slate-800/80 text-slate-600'
            }`}
          >
            {t(locale, 'office2dEmptyDesk')}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`h-full w-full overflow-y-auto p-4 md:p-5 ${
        isLight ? 'bg-slate-100 text-slate-900' : 'bg-[#090d15] text-slate-100'
      }`}
      style={{
        backgroundImage: isLight
          ? 'radial-gradient(rgba(15, 23, 42, 0.08) 1px, transparent 1px)'
          : 'radial-gradient(rgba(148, 163, 184, 0.12) 1px, transparent 1px)',
        backgroundSize: '20px 20px',
      }}
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-4">
        {/* Architectural Office Header & Wall Signboard */}
        <div
          className={`overflow-hidden rounded-2xl border ${
            isLight ? 'border-slate-300 bg-white shadow-sm' : 'border-slate-800 bg-[#0d1320]'
          }`}
        >
          <div
            className="h-1.5 w-full"
            style={{
              background: `linear-gradient(90deg, ${settings.bannerColor1}, ${settings.bannerColor2})`,
            }}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                  isLight
                    ? 'border-sky-200 bg-sky-50 text-sky-700'
                    : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300'
                }`}
              >
                <LayoutGrid className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold tracking-tight md:text-base">
                    {settings.officeName || 'PehlivanCore HeadOffice'}
                  </h2>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      isLight
                        ? 'bg-sky-100 text-sky-800'
                        : 'bg-cyan-500/15 text-cyan-300'
                    }`}
                  >
                    {t(locale, 'tabOffice2D')}
                  </span>
                </div>
                <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {t(locale, 'office2dSubtitle')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                  isLight
                    ? 'border-slate-200 bg-slate-50 text-slate-700'
                    : 'border-slate-800 bg-slate-900/70 text-slate-300'
                }`}
              >
                <Users className="h-3.5 w-3.5 text-emerald-500" />
                {model.counts.activeAgents}/{model.counts.totalAgents} {t(locale, 'activeSuffix')}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                  isLight
                    ? 'border-slate-200 bg-slate-50 text-slate-700'
                    : 'border-slate-800 bg-slate-900/70 text-slate-300'
                }`}
              >
                <Coffee className="h-3.5 w-3.5 text-amber-500" />
                {model.counts.coffeeBreak} {t(locale, 'officeCoffeeCorner')}
              </span>
              <button
                type="button"
                onClick={() => setCompact((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  isLight
                    ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-500/60'
                }`}
              >
                {compact ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
                {compact ? t(locale, 'office2dFloorplan') : t(locale, 'office2dCompact')}
              </button>
            </div>
          </div>
        </div>

        {/* Executive Row: Boss Suite + Server Rack + Coffee Corner */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Executive Suite (Boss Desk) */}
          <section
            className={`rounded-2xl border p-3.5 lg:col-span-5 ${
              isLight ? 'border-slate-300 bg-white/95 shadow-sm' : 'border-slate-800 bg-[#0d1320]/95'
            }`}
          >
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                <Crown className={`h-3.5 w-3.5 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                <span>{settings.mgmtSectionName || t(locale, 'bossLabel')}</span>
              </div>
              <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {t(locale, 'bossLabel')}
              </span>
            </div>
            {renderDeskCard(model.boss, '#f59e0b', 'boss')}
          </section>

          {/* Server Rack */}
          <section
            className={`rounded-2xl border p-3.5 lg:col-span-3 ${
              isLight ? 'border-slate-300 bg-white/95 shadow-sm' : 'border-slate-800 bg-[#0d1320]/95'
            }`}
          >
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                <Server
                  className={`h-3.5 w-3.5 ${
                    model.serverRack.failedTools > 0
                      ? 'text-rose-500'
                      : model.serverRack.isHot
                        ? 'text-amber-500'
                        : 'text-emerald-500'
                  }`}
                />
                <span>{t(locale, 'officeServerRack')}</span>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  model.serverRack.failedTools > 0
                    ? isLight
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-rose-500/20 text-rose-300'
                    : model.serverRack.isHot
                      ? isLight
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-amber-500/20 text-amber-300'
                      : isLight
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {model.serverRack.isHot
                  ? t(locale, 'office2dServerActive')
                  : t(locale, 'office2dServerIdle')}
              </span>
            </div>

            <div
              className={`rounded-xl border p-3 ${
                isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#090d16]'
              }`}
            >
              {/* Rack LED bank */}
              <div className="mb-3 flex items-center justify-between gap-1.5">
                {Array.from({ length: 8 }).map((_, i) => {
                  const activeLed = model.serverRack.isHot && i < Math.max(3, model.serverRack.runningTools * 2);
                  const errorLed = model.serverRack.failedTools > 0 && i === 7;
                  return (
                    <span
                      key={i}
                      className={`h-2 flex-1 rounded-full ${
                        errorLed
                          ? 'bg-rose-500 animate-pulse'
                          : activeLed
                            ? 'bg-amber-400 animate-pulse'
                            : 'bg-emerald-500/60'
                      }`}
                    />
                  );
                })}
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="font-mono text-sm font-bold">{model.serverRack.totalTools}</div>
                  <div className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {t(locale, 'toolsUnit')}
                  </div>
                </div>
                <div>
                  <div className={`font-mono text-sm font-bold ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                    {model.serverRack.runningTools}
                  </div>
                  <div className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {t(locale, 'runningSuffix')}
                  </div>
                </div>
                <div>
                  <div className={`font-mono text-sm font-bold ${isLight ? 'text-rose-700' : 'text-rose-400'}`}>
                    {model.serverRack.failedTools}
                  </div>
                  <div className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {t(locale, 'failed')}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Coffee Corner (completed task subagents only) */}
          <section
            className={`rounded-2xl border p-3.5 lg:col-span-4 ${
              isLight ? 'border-slate-300 bg-white/95 shadow-sm' : 'border-slate-800 bg-[#0d1320]/95'
            }`}
          >
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                <Coffee className={`h-3.5 w-3.5 ${isLight ? 'text-amber-700' : 'text-amber-400'}`} />
                <span>{t(locale, 'officeCoffeeCorner')}</span>
              </div>
              <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {model.coffeeCorner.length} {t(locale, 'agentsUnit')}
              </span>
            </div>

            {model.coffeeCorner.length === 0 ? (
              <div
                className={`flex min-h-[96px] items-center justify-center rounded-xl border border-dashed px-3 text-center text-xs ${
                  isLight ? 'border-slate-200 text-slate-400' : 'border-slate-800 text-slate-500'
                }`}
              >
                {t(locale, 'office2dLoungeEmpty')}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {model.coffeeCorner.map(({ agent }) => {
                  const selectedNow = isSelectedAgent(agent.id);
                  const prov = getProviderMeta(agent.provider);
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => onSelect({ kind: 'agent', id: agent.id })}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                        isLight
                          ? selectedNow
                            ? 'border-sky-600 bg-sky-50 text-slate-900 ring-2 ring-sky-500/30'
                            : 'border-emerald-200 bg-emerald-50/70 text-slate-800 hover:border-emerald-400'
                          : selectedNow
                            ? 'border-cyan-400 bg-cyan-950/60 text-slate-100 ring-2 ring-cyan-400/30'
                            : 'border-emerald-500/30 bg-emerald-950/25 text-slate-200 hover:border-emerald-400/60'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      <span className="max-w-[130px] truncate font-medium">
                        {getAgentDisplayName(agent, settings.bossName)}
                      </span>
                      <span
                        className={`rounded border px-1 py-0.5 text-[9px] font-semibold ${
                          isLight ? prov.badgeLight : prov.badgeDark
                        }`}
                      >
                        {prov.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Team Managers Strip (always seated at desks) */}
        {model.managers.length > 0 && (
          <section
            className={`rounded-2xl border p-3.5 ${
              isLight ? 'border-slate-300 bg-white/95 shadow-sm' : 'border-slate-800 bg-[#0d1320]/95'
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                <Users className={`h-3.5 w-3.5 ${isLight ? 'text-sky-600' : 'text-cyan-400'}`} />
                <span>{settings.mgrSectionName || t(locale, 'teamManagerLabel')}</span>
              </div>
              <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {model.managers.length} {t(locale, 'agentsUnit')}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {model.managers.map((slot) => {
                const teamColor = slot.agent?.teamColor || '#38bdf8';
                return renderDeskCard(slot, teamColor, 'manager');
              })}
            </div>
          </section>
        )}

        {/* Team Pods Floorplan (2x2 Architectural Zones) */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {model.teamPods.map((pod) => (
            <section
              key={pod.section.id}
              className={`rounded-2xl border p-3.5 ${
                isLight ? 'border-slate-300 bg-white/95 shadow-sm' : 'border-slate-800 bg-[#0d1320]/95'
              }`}
              style={{
                borderTopWidth: '3px',
                borderTopColor: pod.section.color,
              }}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: pod.section.color }}
                  />
                  <h3 className="text-xs font-bold uppercase tracking-wider">
                    {pod.section.name}
                  </h3>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    isLight ? 'bg-slate-100 text-slate-600' : 'bg-slate-800/80 text-slate-300'
                  }`}
                >
                  {pod.activeCount}/{pod.desks.length} {t(locale, 'activeSuffix')}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {pod.desks.map((slot) => renderDeskCard(slot, pod.section.color, 'pod'))}
              </div>
            </section>
          ))}
        </div>

        {/* Empty hint if session has no agents at all */}
        {model.counts.totalAgents === 0 && (
          <div
            className={`flex items-center justify-center gap-2 rounded-xl border border-dashed py-4 text-xs ${
              isLight ? 'border-slate-300 bg-white text-slate-500' : 'border-slate-800 bg-[#0d1320] text-slate-400'
            }`}
          >
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <span>{t(locale, 'noSession')}</span>
          </div>
        )}
      </div>
    </div>
  );
};
