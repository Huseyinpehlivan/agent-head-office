import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock,
  DollarSign,
  Gauge,
  Layers,
  Wallet,
} from 'lucide-react';
import type { LiveQuotaSnapshot, SessionState } from '@shared/types';
import { type Locale, t } from '../i18n';
import type { OfficeSettings } from '../types/officeSettings';
import { computeClientMetrics, formatTokens } from '../utils/format';

interface Props {
  activeSession: SessionState;
  allSessions: SessionState[];
  liveQuota: LiveQuotaSnapshot | null;
  settings: OfficeSettings;
  locale: Locale;
}

function barColor(pct: number): string {
  if (pct >= 80) return 'bg-gradient-to-r from-rose-500 to-red-400';
  if (pct >= 55) return 'bg-gradient-to-r from-amber-500 to-yellow-400';
  return 'bg-gradient-to-r from-cyan-500 to-emerald-400';
}

function pctTextColor(pct: number, isLight: boolean): string {
  if (pct >= 80) return isLight ? 'text-rose-600' : 'text-rose-400';
  if (pct >= 55) return isLight ? 'text-amber-600' : 'text-amber-300';
  return isLight ? 'text-sky-700' : 'text-cyan-300';
}

function formatResetTime(ts: number | undefined, locale: Locale): string {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(locale === 'tr' ? 'tr-TR' : 'en-US', {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const OfficeQuotaBar: React.FC<Props> = ({
  activeSession,
  allSessions,
  liveQuota,
  settings,
  locale,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const isLight = settings.theme === 'light';

  // Claude limitleri (5s / 7g / bağlam) could come from Claude Code's live statusLine.
  // Seçili oturum Hermes/NVIDIA olsa bile Claude penceresi açıksa limitler görünür.
  const isClaude =
    activeSession.provider === 'claude' || /claude/i.test(activeSession.model ?? '');
  const isSimulated = activeSession.source === 'simulator';
  const liveClaude = Boolean(liveQuota) && !isSimulated;
  const stale = Boolean(liveQuota && Date.now() - liveQuota.updatedAt > 15 * 60 * 1000);

  const summary = useMemo(() => {
    const now = Date.now();
    const hourWindowMs = 5 * 60 * 60 * 1000;
    const weekWindowMs = 7 * 24 * 60 * 60 * 1000;

    let hourlyCost = 0;
    let weeklyCost = 0;

    for (const sess of allSessions) {
      if (sess.provider !== 'claude') continue;
      const m = computeClientMetrics(sess);
      const age = now - sess.updatedAt;
      if (age <= hourWindowMs) hourlyCost += m.estimatedCostUsd;
      if (age <= weekWindowMs) weeklyCost += m.estimatedCostUsd;
    }

    const activeMetrics = computeClientMetrics(activeSession);

    // Exact 5-hour & 7-day percentages directly from Claude Code statusLine when available!
    const hasExact5h = liveClaude && typeof liveQuota?.fiveHourPct === 'number';
    const hasExact7d = liveClaude && typeof liveQuota?.sevenDayPct === 'number';
    const hasExactCtx = isClaude && liveClaude && typeof liveQuota?.contextUsedPct === 'number';
    const hasExactCost = liveClaude && typeof liveQuota?.sessionCostUsd === 'number';

    const hourlyPct = hasExact5h
      ? liveQuota!.fiveHourPct!
      : Math.min(100, (hourlyCost / Math.max(0.01, settings.hourlyLimitUsd)) * 100);

    const weeklyPct = hasExact7d
      ? liveQuota!.sevenDayPct!
      : Math.min(100, (weeklyCost / Math.max(0.01, settings.weeklyLimitUsd)) * 100);

    // Detect 1M context window for Opus 5.x / 4.6 or use liveQuota.contextWindowSize
    const inferredWindow =
      isClaude && liveQuota?.contextWindowSize
        ? liveQuota.contextWindowSize
        : /opus-5|opus-4-6|sonnet-4-6/i.test(activeSession.model ?? '')
          ? 1_000_000
          : settings.contextLimitTokens;

    const contextUsedTokens = hasExactCtx
      ? liveQuota!.contextUsedTokens ?? activeMetrics.contextTokens
      : activeMetrics.contextTokens;

    const contextPct = hasExactCtx
      ? liveQuota!.contextUsedPct!
      : Math.min(100, (contextUsedTokens / Math.max(1000, inferredWindow)) * 100);

    const sessionCost = hasExactCost ? liveQuota!.sessionCostUsd! : activeMetrics.estimatedCostUsd;

    return {
      isClaude,
      liveClaude,
      stale,
      isLiveClaude: liveClaude && (hasExact5h || hasExact7d || hasExactCtx),
      modelLabel: liveClaude
        ? liveQuota?.modelName
        : activeSession.model,
      sessionCost,
      hourlyCost,
      weeklyCost,
      hourlyPct,
      weeklyPct,
      contextPct,
      contextUsedTokens,
      contextWindowSize: inferredWindow,
      hasExact5h,
      hasExact7d,
      fiveHourReset: formatResetTime(liveQuota?.fiveHourResetsAt, locale),
      sevenDayReset: formatResetTime(liveQuota?.sevenDayResetsAt, locale),
      bedrockTotal: liveClaude ? liveQuota?.bedrockTotalCreditUsd : undefined,
      bedrockRemaining: liveClaude ? liveQuota?.bedrockRemainingUsd : undefined,
      bedrockSpent: liveClaude ? liveQuota?.bedrockSpentUsd : undefined,
    };
  }, [activeSession, allSessions, liveQuota, settings, locale]);

  return (
    <div
      className={`absolute right-3 bottom-3 z-30 w-84 max-w-[calc(100%-24px)] rounded-2xl border backdrop-blur-md shadow-2xl transition-all ${
        isLight
          ? 'border-slate-300/90 bg-white/92 text-slate-900'
          : 'border-slate-700/85 bg-slate-950/90 text-slate-100'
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
        <div className="flex items-center gap-2 min-w-0">
          <Gauge className={`h-4 w-4 shrink-0 ${isLight ? 'text-sky-600' : 'text-cyan-400'}`} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-bold tracking-tight">
                {t(locale, 'quotaPanelTitle')}
              </span>
              {summary.isLiveClaude && (
                <span
                  className={`shrink-0 rounded border px-1.5 py-0.2 font-mono text-[8px] font-bold ${
                    summary.stale
                      ? 'border-amber-500/35 bg-amber-500/15 text-amber-400'
                      : 'border-emerald-500/35 bg-emerald-500/20 text-emerald-400'
                  }`}
                >
                  {summary.stale
                    ? locale === 'tr'
                      ? 'SON VERİ'
                      : 'LAST KNOWN'
                    : locale === 'tr'
                      ? 'GERÇEK'
                      : 'EXACT'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {summary.isClaude || summary.liveClaude ? (
            <>
              <span
                className={`inline-flex items-center gap-0.5 rounded-lg border px-2 py-0.5 font-mono text-[11px] font-bold ${
                  isLight
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                    : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                }`}
              >
                <DollarSign className="h-3 w-3" />
                {summary.sessionCost.toFixed(2)}
              </span>
            </>
          ) : null}
          {!summary.isClaude && !summary.liveClaude ? (
            <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono">
              {locale === 'tr' ? 'Limit verisi bekleniyor' : 'Waiting for limit data'}
            </span>
          ) : null}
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
          {/* 1. 5 Saatlik Kota (Claude canlı verisi varsa her görünümde gösterilir) */}
          {(summary.isClaude || summary.hasExact5h) && (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-medium opacity-90">
                  <Clock className="h-3.5 w-3.5 text-cyan-500" />
                  {t(locale, 'hourlyQuota')} (5s)
                </span>
                <div className="flex items-center gap-2 font-mono text-[10px]">
                  <span className="opacity-65">
                    {summary.hasExact5h && summary.fiveHourReset
                      ? summary.fiveHourReset
                      : `$${summary.hourlyCost.toFixed(2)} / $${settings.hourlyLimitUsd}`}
                  </span>
                  <span className={`font-bold ${pctTextColor(summary.hourlyPct, isLight)}`}>
                    %{Math.round(summary.hourlyPct)}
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
                  style={{ width: `${Math.max(2, Math.min(100, summary.hourlyPct))}%` }}
                />
              </div>
            </div>
          )}

          {/* 2. Haftalık Kota (7g) */}
          {(summary.isClaude || summary.hasExact7d) && (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-medium opacity-90">
                  <CalendarDays className="h-3.5 w-3.5 text-indigo-500" />
                  {t(locale, 'weeklyQuota')} (7g)
                </span>
                <div className="flex items-center gap-2 font-mono text-[10px]">
                  <span className="opacity-65">
                    {summary.hasExact7d && summary.sevenDayReset
                      ? summary.sevenDayReset
                      : `$${summary.weeklyCost.toFixed(2)} / $${settings.weeklyLimitUsd}`}
                  </span>
                  <span className={`font-bold ${pctTextColor(summary.weeklyPct, isLight)}`}>
                    %{Math.round(summary.weeklyPct)}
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
                  style={{ width: `${Math.max(2, Math.min(100, summary.weeklyPct))}%` }}
                />
              </div>
            </div>
          )}
          
          {/* 3. İş Operasyon Bağlamı */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium opacity-90">
                <Layers className="h-3.5 w-3.5 text-violet-500" />
                {t(locale, 'operationContext')}
              </span>
              <div className="flex items-center gap-2 font-mono text-[10px]">
                <span className="opacity-65">
                  {formatTokens(summary.contextUsedTokens)} /{' '}
                  {formatTokens(summary.contextWindowSize)}
                </span>
                <span className={`font-bold ${pctTextColor(summary.contextPct, isLight)}`}>
                  %{Math.round(summary.contextPct)}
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
                style={{ width: `${Math.max(2, Math.min(100, summary.contextPct))}%` }}
              />
            </div>
          </div>

          {/* 4. Bedrock Credit Balance (shown automatically when AWS Bedrock ledger exists) */}
          {typeof summary.bedrockRemaining === 'number' && typeof summary.bedrockTotal === 'number' && (
            <div
              className={`flex items-center justify-between rounded-xl border px-3 py-1.5 text-[10px] ${
                isLight
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-amber-500/30 bg-amber-950/25 text-amber-200'
              }`}
            >
              <span className="flex items-center gap-1.5 font-semibold">
                <Wallet className="h-3.5 w-3.5 text-amber-400" />
                {locale === 'tr' ? 'AWS Bedrock Bakiye' : 'AWS Bedrock Balance'}
              </span>
              <span className="font-mono font-bold">
                ${summary.bedrockRemaining.toFixed(2)} / ${summary.bedrockTotal}
              </span>
            </div>
          )}

          {/* 5. $ Karşılığı Footer */}
          <div
            className={`flex items-center justify-between rounded-xl border px-3 py-2 ${
              isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-900/75'
            }`}
          >
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider opacity-65">
                {t(locale, 'estimatedUsd')}
              </div>
              <div className="font-mono text-[10px] opacity-60">
                {summary.modelLabel || t(locale, 'sessionCostLabel')}
              </div>
            </div>
            <div className="text-right font-mono">
              <div
                className={`text-sm font-bold ${
                  isLight ? 'text-emerald-600' : 'text-emerald-400'
                }`}
              >
                ${summary.sessionCost.toFixed(2)}
              </div>
              <div className="text-[10px] opacity-65">
                {summary.liveClaude
                  ? summary.stale
                    ? locale === 'tr'
                      ? 'Claude Canlı (eski veri)'
                      : 'Claude Live (stale)'
                    : locale === 'tr'
                      ? 'Claude Canlı'
                      : 'Claude Live'
                  : summary.isClaude
                    ? `7g: ~$${summary.weeklyCost.toFixed(2)}`
                    : locale === 'tr'
                      ? 'Limit verisi bekleniyor'
                      : 'Waiting for limit data'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
