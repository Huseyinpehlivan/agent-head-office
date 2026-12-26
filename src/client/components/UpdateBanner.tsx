import React, { useEffect, useState } from 'react';
import { ArrowUpCircle, ExternalLink, Loader2, RefreshCw, X } from 'lucide-react';
import type { UpdateCheckInfo } from '@shared/types';
import type { Locale } from '../i18n';

interface Props {
  locale: Locale;
  isLight: boolean;
}

export const UpdateBanner: React.FC<Props> = ({ locale, isLight }) => {
  const [info, setInfo] = useState<UpdateCheckInfo | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const check = async (force = false) => {
      try {
        const res = await fetch(force ? '/api/version/check?force=1' : '/api/version/check', {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = (await res.json()) as UpdateCheckInfo;
        if (active && data && typeof data.currentVersion === 'string') {
          setInfo(data);
        }
      } catch {
        // Offline or server restarting — stay silent
      }
    };

    // Always force a fresh update check immediately on every dashboard startup/open
    void check(true);
    const interval = window.setInterval(() => {
      void check(false);
    }, 15 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  if (!info || !info.updateAvailable || !info.latestVersion || dismissed) {
    return null;
  }

  const handleUpdate = async () => {
    if (!info.canSelfUpdate) {
      window.open(info.releaseUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    setUpdating(true);
    setErrorMsg(null);
    setStatusMsg(
      locale === 'tr'
        ? 'Yeni sürüm indiriliyor ve derleniyor...'
        : 'Downloading and building the latest release...'
    );
    try {
      const res = await fetch('/api/version/update', { method: 'POST' });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        newVersion?: string;
        restartRequired?: boolean;
        releaseUrl?: string;
      };
      if (data.ok) {
        setStatusMsg(
          locale === 'tr'
            ? `v${data.newVersion ?? info.latestVersion} kuruldu! Sayfa yenileniyor...`
            : `Updated to v${data.newVersion ?? info.latestVersion}! Reloading...`
        );
        window.setTimeout(() => {
          window.location.reload();
        }, 2800);
      } else {
        setUpdating(false);
        setStatusMsg(null);
        setErrorMsg(
          data.message ||
            (locale === 'tr'
              ? 'Otomatik güncelleme tamamlanamadı.'
              : 'Automatic update could not complete.')
        );
      }
    } catch {
      // Server may have exited right after updating — poll briefly then reload
      setStatusMsg(
        locale === 'tr'
          ? 'Sunucu yeni sürümle yeniden başlıyor...'
          : 'Server restarting with the new version...'
      );
      window.setTimeout(() => {
        window.location.reload();
      }, 3200);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed right-4 bottom-4 z-50 w-[330px] max-w-[calc(100vw-2rem)] rounded-2xl border p-3.5 shadow-2xl backdrop-blur-md transition-all ${
        isLight
          ? 'border-amber-400/80 bg-white/95 text-slate-900'
          : 'border-amber-400/50 bg-[#0d1322]/95 text-slate-100'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <div
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
            isLight
              ? 'border-amber-300 bg-amber-50 text-amber-700'
              : 'border-amber-400/40 bg-amber-500/15 text-amber-300'
          }`}
        >
          {updating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ArrowUpCircle className="h-4 w-4" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold">
              {locale === 'tr'
                ? `Eski sürümdesiniz · v${info.latestVersion} hazır!`
                : `Update available · v${info.latestVersion}`}
            </span>
            {!updating && (
              <button
                type="button"
                onClick={() => setDismissed(true)}
                aria-label={locale === 'tr' ? 'Kapat' : 'Dismiss'}
                className={`rounded-md p-0.5 transition cursor-pointer ${
                  isLight
                    ? 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <p className={`mt-0.5 text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
            {locale === 'tr'
              ? `Mevcut sürüm: v${info.currentVersion} → Yeni sürüm: v${info.latestVersion}`
              : `Current: v${info.currentVersion} → Latest: v${info.latestVersion}`}
          </p>

          {statusMsg && (
            <p className="mt-1.5 font-mono text-[10.5px] font-medium text-emerald-500">
              {statusMsg}
            </p>
          )}
          {errorMsg && (
            <p className="mt-1.5 text-[10.5px] font-medium text-rose-500">{errorMsg}</p>
          )}

          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              disabled={updating}
              onClick={handleUpdate}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 transition cursor-pointer"
            >
              {updating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {updating
                ? locale === 'tr'
                  ? 'Güncelleniyor...'
                  : 'Updating...'
                : info.canSelfUpdate
                  ? locale === 'tr'
                    ? 'Tek Tıkla Güncelle'
                    : 'Update in 1 Click'
                  : locale === 'tr'
                    ? 'Yeni Sürümü İndir'
                    : 'Download Update'}
            </button>
            <a
              href={info.releaseUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                isLight
                  ? 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
              }`}
              title={locale === 'tr' ? 'Sürüm notları' : 'Release notes'}
            >
              <ExternalLink className="h-3 w-3" />
              {locale === 'tr' ? 'Notlar' : 'Notes'}
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
