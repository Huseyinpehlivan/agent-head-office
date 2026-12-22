import React, { useState } from 'react';
import { CheckCircle2, FolderSearch, Plug, ShieldCheck, Trash2, X } from 'lucide-react';
import type { HookStatusInfo } from '@shared/types';
import { type Locale, t } from '../i18n';

interface Props {
  open: boolean;
  onClose: () => void;
  hookStatus: HookStatusInfo | null;
  onStatusChange: (status: HookStatusInfo) => void;
  onImportTranscripts: () => Promise<void>;
  locale: Locale;
}

export const SetupModal: React.FC<Props> = ({
  open,
  onClose,
  hookStatus,
  onStatusChange,
  onImportTranscripts,
  locale,
}) => {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  const handleInstall = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/hooks/install', { method: 'POST' });
      const data = await res.json();
      if (data.status) onStatusChange(data.status);
      setFeedback(
        data.ok
          ? locale === 'tr'
            ? `${data.eventsConfigured?.length ?? 10} Claude Code hook olayı başarıyla kuruldu.`
            : `Installed ${data.eventsConfigured?.length ?? 10} Claude Code hooks successfully.`
          : data.error || 'Kurulum başarısız oldu.'
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'İstek başarısız');
    } finally {
      setBusy(false);
    }
  };

  const handleUninstall = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/hooks/uninstall', { method: 'POST' });
      const data = await res.json();
      if (data.status) onStatusChange(data.status);
      setFeedback(
        locale === 'tr'
          ? 'Claude Pulse hookları temiz şekilde kaldırıldı.'
          : 'Claude Pulse hooks removed cleanly.'
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-[#0d111a] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
              <Plug className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-semibold text-white">{t(locale, 'hooksModalTitle')}</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          {/* Status Banner */}
          <div
            className={`flex items-center justify-between rounded-xl border p-3.5 ${
              hookStatus?.installed
                ? 'border-emerald-500/35 bg-emerald-950/25'
                : 'border-amber-500/35 bg-amber-950/20'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <ShieldCheck
                className={`h-5 w-5 ${
                  hookStatus?.installed ? 'text-emerald-400' : 'text-amber-400'
                }`}
              />
              <div>
                <div className="font-semibold text-slate-100">
                  {hookStatus?.installed
                    ? t(locale, 'hooksInstalled')
                    : t(locale, 'hooksNotInstalled')}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                  {hookStatus?.settingsPath ?? '~/.claude/settings.json'}
                </div>
              </div>
            </div>
            {hookStatus?.installed && (
              <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 font-mono text-[10px] text-emerald-300">
                {hookStatus.configuredEvents.length} events
              </span>
            )}
          </div>

          <p className="leading-relaxed text-slate-400">{t(locale, 'hooksInfoDesc')}</p>

          <div className="flex flex-wrap gap-2">
            <button
              disabled={busy}
              onClick={handleInstall}
              className="flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              {t(locale, 'installHooksBtn')}
            </button>
            {hookStatus?.installed && (
              <button
                disabled={busy}
                onClick={handleUninstall}
                className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 transition cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t(locale, 'uninstallHooksBtn')}
              </button>
            )}
          </div>

          {feedback && (
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/30 px-3.5 py-2.5 font-mono text-[11px] text-cyan-200">
              {feedback}
            </div>
          )}

          {/* Transcript discovery */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FolderSearch className="h-4 w-4 text-indigo-400" />
                <span className="font-semibold text-slate-200">
                  {t(locale, 'transcriptInfoTitle')}
                </span>
              </div>
              <button
                onClick={async () => {
                  await onImportTranscripts();
                  onClose();
                }}
                className="rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-medium text-indigo-200 hover:bg-indigo-500/25 transition cursor-pointer"
              >
                {t(locale, 'importLogs')}
              </button>
            </div>
            <p className="mt-1.5 font-mono text-[11px] text-slate-400">
              {hookStatus?.claudeProjectsExists
                ? `${hookStatus.discoveredTranscripts} ${t(locale, 'transcriptFound')}`
                : t(locale, 'transcriptMissing')}
            </p>
          </div>

          {/* CLI Equivalent */}
          <div className="rounded-xl border border-slate-800 bg-black/50 p-3">
            <div className="mb-1 text-[10px] uppercase tracking-wider text-slate-500">
              CLI Commands
            </div>
            <pre className="font-mono text-[11px] text-slate-300">
{`npm run hooks:install    # Register local Claude Code hooks
npm run hooks:status     # Verify installation
npm run hooks:uninstall  # Remove hooks cleanly`}
            </pre>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-800 px-5 py-3">
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition cursor-pointer"
          >
            {t(locale, 'close')}
          </button>
        </div>
      </div>
    </div>
  );
};
