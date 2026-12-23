import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock,
  DollarSign,
  Gauge,
  Layers,
} from 'lucide-react';
import type { SessionState } from '@shared/types';
import { type Locale, t } from '../i18n';
import type { OfficeSettings } from '../types/officeSettings';
import { computeClientMetrics, formatTokens } from '../utils/format';

interface Props {
  activeSession: SessionState;
  allSessions: SessionState[];
  settings: OfficeSettings;
  locale: Locale;
}

function barColor(pct: number): string {
  if (pct >= 85) return 'bg-gradient-to-r from-rose-500 to-red-400';
  if (pct >= 60) return 'bg-gradient-to-r from-amber-500 to-yellow-400';
  return 'bg-gradient-to-r from-cyan-500 to-emerald-400';
}

function pctTextColor(pct: number, isLight: boolean): string {
  if (pct >= 85) return isLight ? 'text-rose-600' : 'text-rose-400';
  if (pct >= 60) return isLight ? 'text-amber-600' : 'text-amber-300';
  return isLight ? 'text-sky-700' : 'text-cyan-300';
}

export const OfficeQuotaBar: React.FC<Props> = ({
  activeSession,
  allSessions,
  settings,
  locale,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const isLight = settings.theme === 'light';

  const summary = useMemo(() => {
    const now = Date.now();
    const hourWindowMs = 5 * 60 * 60 * 1000; // 5h rolling Claude quota window
    const weekWindowMs = 7 * 24 * 60 * 60 * 1000;

    let hourlyCost = 0;
    let weeklyCost = 0;

    for (const sess of allSessions) {
      const m = computeClientMetrics(sess);
      const age = now - sess.updatedAt;
      if (age <= hourWindowMs) hourlyCost += m.estimatedCostUsd;
      if (age <= weekWindowMs) weeklyCost += m.estimatedCostUsd;
    }

    const activeMetrics = computeClientMetrics(activeSession);
    const contextUsedTokens =
      activeMetrics.totalInputTokens +
      activeMetrics.totalOutputTokens +
      Math.round(activeMetrics.totalCacheReadTokens * 0.45);

    const hourlyPct = Math.min(100, (hourlyCost / Math.max(0.01, settings.hourlyLimitUsd)) * 100);
    const weeklyPct = Math.min(100, (weeklyCost / Math.max(0.01, settings.weeklyLimitUsd)) * 100);
    const contextPct = Math.min(
      100,
      (contextUsedTokens / Math.max(1000, settings.contextLimitTokens)) * 100
    );

    return {
      sessionCost: activeMetrics.estimatedCostUsd,
      hourlyCost,
      weeklyCost,
      contextUsedTokens,
      hourlyPct,
      weeklyPct,
      contextPct,
    };
  }, [activeSession, allSessions, settings]);

  return (
    <div
      className={`absolute right-3 bottom-3 z-30 w-80 max-w-[calc(100%-24px)] rounded-2xl border backdrop-blur-md shadow-2xl transition-all ${
        isLight
          ? 'border-slate-300/90 bg-white/92 text-slate-900'
          : 'border-slate-700/85 bg-slate-950/88 text-slate-100'
      }`}
    >
      {/* Header Bar */}
      <button
        onClick={() => setCollapsed((c) => !c)}
        className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left cursor-pointer ${
          collapsed
            ? ''
            : isLight
              ? 'border-b border-slate-200'
              : 'border-b border-slate-800/90'
        }`}
      >
        <div className="flex items-center gap-2">
          <Gauge className={`h-4 w-4 ${isLight ? 'text-sky-600' : 'text-cyan-400'}`} />
          <span className="text-xs font-bold tracking-tight">
            {t(locale, 'quotaPanelTitle')}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-0.5 rounded-lg border px-2 py-0.5 font-mono text-[11px] font-bold ${
              isLight
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
            }`}
          >
            <DollarSign className="h-3 w-3" />
            {summary.sessionCost.toFixed(3)}
          </span>
          {collapsed ? (
            <ChevronUp className="h-4 w-4 opacity-60" />
          ) : (
            <ChevronDown className="h-4 w-4 opacity-60" />
          )}
        </div>
      </button>

      {/* Progress Bars Body */}
      {!collapsed && (
        <div className="space-y-3 p-3.5 text-[11px]">
          {/* 1. Saatlik Kota */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-medium opacity-90">
                <Clock className="h-3.5 w-3.5 text-cyan-500" />
                {t(locale, 'hourlyQuota')}
              </span>
              <div className="flex items-center gap-2 font-mono text-[10px]">
                <span className="opacity-65">
                  ${summary.hourlyCost.toFixed(2)} / ${settings.hourlyLimitUsd}
                </span>
                <span className={`font-bold ${pctTextColor(summary.hourlyPct, isLight)}`}>
                  {summary.hourlyPct.toFixed(0)}%
                </span>
              </div>
            </div>
            <div
              className={`h-2 w-full overflow-hidden rounded-full ${
                isLight ? 'bg-slate-200' : 'bg-slate-800'
              }`}
            >
              <div
                className={`h-full rounded-full transition-all duration-500 ${barColor(
                  summary.hourlyPct
                )}`}
                style={{ width: `${Math.max(2, summary.hourlyPct)}%` }}
              />
            </div>
          </div>

          {/* 2. Haftalık Kota */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-medium opacity-90">
                <CalendarDays className="h-3.5 w-3.5 text-indigo-500" />
                {t(locale, 'weeklyQuota')}
              </span>
              <div className="flex items-center gap-2 font-mono text-[10px]">
                <span className="opacity-65">
                  ${summary.weeklyCost.toFixed(2)} / ${settings.weeklyLimitUsd}
                </span>
                <span className={`font-bold ${pctTextColor(summary.weeklyPct, isLight)}`}>
                  {summary.weeklyPct.toFixed(0)}%
                </span>
              </div>
            </div>
            <div
              className={`h-2 w-full overflow-hidden rounded-full ${
                isLight ? 'bg-slate-200' : 'bg-slate-800'
              }`}
            >
              <div
                className={`h-full rounded-full transition-all duration-500 ${barColor(
                  summary.weeklyPct
                )}`}
                style={{ width: `${Math.max(2, summary.weeklyPct)}%` }}
              />
            </div>
          </div>

          {/* 3. İş Operasyon Bağlamı */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-medium opacity-90">
                <Layers className="h-3.5 w-3.5 text-violet-500" />
                {t(locale, 'operationContext')}
              </span>
              <div className="flex items-center gap-2 font-mono text-[10px]">
                <span className="opacity-65">
                  {formatTokens(summary.contextUsedTokens)} /{' '}
                  {formatTokens(settings.contextLimitTokens)}
                </span>
                <span className={`font-bold ${pctTextColor(summary.contextPct, isLight)}`}>
                  {summary.contextPct.toFixed(0)}%
                </span>
              </div>
            </div>
            <div
              className={`h-2 w-full overflow-hidden rounded-full ${
                isLight ? 'bg-slate-200' : 'bg-slate-800'
              }`}
            >
              <div
                className={`h-full rounded-full transition-all duration-500 ${barColor(
                  summary.contextPct
                )}`}
                style={{ width: `${Math.max(2, summary.contextPct)}%` }}
              />
            </div>
          </div>

          {/* 4. Tahmini $ Karşılığı Footer */}
          <div
            className={`flex items-center justify-between rounded-xl border px-3 py-2 ${
              isLight
                ? 'border-slate-200 bg-slate-50'
                : 'border-slate-800 bg-slate-900/75'
            }`}
          >
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider opacity-65">
                {t(locale, 'estimatedUsd')}
              </div>
              <div className="text-[10px] opacity-60">{t(locale, 'sessionCostLabel')}</div>
            </div>
            <div className="text-right font-mono">
              <div
                className={`text-sm font-bold ${
                  isLight ? 'text-emerald-600' : 'text-emerald-400'
                }`}
              >
                ~${summary.sessionCost.toFixed(4)}
              </div>
              <div className="text-[10px] opacity-65">
                7d: ~${summary.weeklyCost.toFixed(3)}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
