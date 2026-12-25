import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileCode2,
  FolderSearch,
  Monitor,
  Plug,
  Plus,
  Radar,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { AgentProvider, CustomAiExecutable, DetectedAiProcess, HookStatusInfo } from '@shared/types';
import { type Locale, t } from '../i18n';
import { getProviderMeta } from '../utils/format';

interface Props {
  open: boolean;
  onClose: () => void;
  hookStatus: HookStatusInfo | null;
  detectedProcesses: DetectedAiProcess[];
  onStatusChange: (status: HookStatusInfo) => void;
  onImportTranscripts: () => Promise<void>;
  onScanProcesses: () => Promise<void>;
  locale: Locale;
}

export const SetupModal: React.FC<Props> = ({
  open,
  onClose,
  hookStatus,
  detectedProcesses,
  onStatusChange,
  onImportTranscripts,
  onScanProcesses,
  locale,
}) => {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [customExes, setCustomExes] = useState<CustomAiExecutable[]>([]);
  const [exePathDraft, setExePathDraft] = useState('');
  const [exeLabelDraft, setExeLabelDraft] = useState('');
  const [exeProviderDraft, setExeProviderDraft] = useState<AgentProvider>('custom');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch('/api/custom-executables')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.executables)) {
          setCustomExes(data.executables);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  const handleAddCustomExe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exePathDraft.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/custom-executables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          executablePath: exePathDraft.trim(),
          label: exeLabelDraft.trim() || undefined,
          provider: exeProviderDraft,
        }),
      });
      const data = await res.json();
      if (data.ok && Array.isArray(data.executables)) {
        setCustomExes(data.executables);
        setExePathDraft('');
        setExeLabelDraft('');
        await onScanProcesses();
        setFeedback(
          locale === 'tr'
            ? `Özel AI programı eklendi: ${data.executable?.label ?? ''}`
            : `Custom AI executable added: ${data.executable?.label ?? ''}`
        );
      } else {
        setFeedback(data.error || (locale === 'tr' ? 'Eklenemedi' : 'Could not add executable'));
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveCustomExe = async (id: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/custom-executables/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (Array.isArray(data.executables)) {
        setCustomExes(data.executables);
      }
      await onScanProcesses();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAction = async (endpoint: string, successTr: string, successEn: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(endpoint, { method: 'POST' });
      const data = await res.json();
      if (data.status) onStatusChange(data.status);
      setFeedback(data.ok ? (locale === 'tr' ? successTr : successEn) : data.error || 'Error');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  };

  const claude = hookStatus?.providers?.claude;
  const codex = hookStatus?.providers?.codex;
  const hermes = hookStatus?.providers?.hermes;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-800 bg-[#0d111a] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
              <Plug className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                {locale === 'tr'
                  ? 'Yerel AI Ajan Bağlantıları (Claude · Codex · Hermes)'
                  : 'Local AI Agent Connections (Claude · Codex · Hermes)'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {locale === 'tr'
                  ? 'Bilgisayarındaki Claude Code, OpenAI Codex CLI ve Hermes Agent oturumlarını tek 3D ofiste izle.'
                  : 'Watch Claude Code, OpenAI Codex CLI, and Hermes Agent sessions together in one 3D office.'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5 p-5 text-xs">
          {/* Live Auto-Detected CMD / OS AI Processes */}
          <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radar className="h-4 w-4 text-cyan-400" />
                <span className="font-semibold text-white">
                  {locale === 'tr'
                    ? 'Otomatik CMD / Terminal AI Algılama (Canlı)'
                    : 'Automatic CMD / Terminal AI Detection (Live)'}
                </span>
              </div>
              <button
                onClick={onScanProcesses}
                className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25 transition cursor-pointer"
              >
                {locale === 'tr' ? 'Şimdi Tara' : 'Scan Now'}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              {locale === 'tr'
                ? 'Her 3.5 saniyede bir CMD, PowerShell ve terminalde çalışan Claude, Codex, Hermes, Gemini, Aider ve OpenCode süreçleri otomatik bulunup 3D ofise yerleştirilir.'
                : 'Every 3.5s, active Claude, Codex, Hermes, Gemini, Aider, and OpenCode CLI processes in CMD/Terminal are automatically detected and placed in the 3D office.'}
            </p>
            {detectedProcesses.length > 0 ? (
              <div className="mt-2.5 space-y-1.5">
                {detectedProcesses.map((proc) => {
                  const meta = getProviderMeta(proc.provider);
                  return (
                    <div
                      key={proc.pid}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-1.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            proc.active ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                          }`}
                        />
                        <span
                          className={`shrink-0 rounded border px-1.5 py-0.2 font-mono text-[9px] font-bold uppercase ${meta.badgeDark}`}
                        >
                          {meta.label}
                        </span>
                        <span className="truncate font-mono text-[11px] text-slate-200">
                          {proc.label} (PID {proc.pid})
                        </span>
                      </div>
                      <span className="max-w-[200px] truncate font-mono text-[10px] text-slate-500">
                        {proc.commandLine}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-2 font-mono text-[10px] text-slate-500">
                {locale === 'tr'
                  ? 'Henüz aktif AI terminali algılanmadı — CMD’de claude, codex, hermes veya gemini çalıştırdığında otomatik belirecek.'
                  : 'No active AI CLI detected yet — run claude, codex, hermes, or gemini in any terminal and it will appear automatically.'}
              </div>
            )}
          </div>

          {/* 1. Claude Code Card */}
          <div className="rounded-xl border border-indigo-500/35 bg-indigo-950/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-indigo-500/25 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-300 border border-indigo-400/40">
                  CLAUDE CODE
                </span>
                <span className="font-mono text-[11px] text-slate-300">
                  {claude?.discoveredFiles ?? 0}{' '}
                  {locale === 'tr' ? 'oturum dosyası bulundu' : 'session logs found'}
                </span>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] ${
                  hookStatus?.installed
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-amber-500/15 text-amber-300'
                }`}
              >
                <ShieldCheck className="h-3 w-3" />
                {hookStatus?.installed
                  ? t(locale, 'hooksInstalled')
                  : t(locale, 'hooksNotInstalled')}
              </span>
            </div>
            <p className="mt-2 font-mono text-[10px] text-slate-400">
              ~/.claude/settings.json + ~/.claude/projects/**/*.jsonl
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                disabled={busy}
                onClick={() =>
                  handleAction(
                    '/api/hooks/install',
                    'Claude Code hookları kuruldu (otomatik yedek alındı).',
                    'Claude Code hooks installed (backup created).'
                  )
                }
                className="flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-400 disabled:opacity-50 transition cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t(locale, 'installHooksBtn')}
              </button>
              {hookStatus?.installed && (
                <button
                  disabled={busy}
                  onClick={() =>
                    handleAction(
                      '/api/hooks/uninstall',
                      'Claude Code hookları kaldırıldı.',
                      'Claude Code hooks removed.'
                    )
                  }
                  className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  {t(locale, 'uninstallHooksBtn')}
                </button>
              )}
            </div>
          </div>

          {/* 2. OpenAI Codex CLI Card */}
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-emerald-500/25 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300 border border-emerald-400/40">
                  OPENAI CODEX CLI
                </span>
                <span className="font-mono text-[11px] text-slate-300">
                  {codex?.discoveredFiles ?? 0}{' '}
                  {locale === 'tr' ? 'rollout logu bulundu' : 'rollout logs found'}
                </span>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] ${
                  codex?.hookConfigured
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {codex?.hookConfigured
                  ? locale === 'tr'
                    ? 'Notify Hook Aktif'
                    : 'Notify Hook Active'
                  : locale === 'tr'
                    ? 'Otomatik Log İzleyici Aktif'
                    : 'Auto Log Watcher Active'}
              </span>
            </div>
            <p className="mt-2 font-mono text-[10px] text-slate-400">
              ~/.codex/config.toml (notify) + ~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                disabled={busy}
                onClick={() =>
                  handleAction(
                    '/api/hooks/codex/install',
                    'Codex CLI notify hooku ~/.codex/config.toml içine kuruldu.',
                    'Codex CLI notify hook installed in ~/.codex/config.toml.'
                  )
                }
                className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {locale === 'tr' ? 'Codex Hookunu Kur' : 'Install Codex Hook'}
              </button>
              {codex?.hookConfigured && (
                <button
                  disabled={busy}
                  onClick={() =>
                    handleAction(
                      '/api/hooks/codex/uninstall',
                      'Codex CLI hooku kaldırıldı.',
                      'Codex CLI hook removed.'
                    )
                  }
                  className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  {locale === 'tr' ? 'Kaldır' : 'Remove'}
                </button>
              )}
            </div>
          </div>

          {/* 3. Nous Research Hermes Agent Card */}
          <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-amber-500/25 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300 border border-amber-400/40">
                  HERMES AGENT
                </span>
                <span className="font-mono text-[11px] text-slate-300">
                  {hermes?.discoveredFiles ?? 0}{' '}
                  {locale === 'tr' ? 'oturum dosyası bulundu' : 'session files found'}
                </span>
              </div>
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono text-[10px] text-amber-300">
                {locale === 'tr' ? 'Otomatik İzleme + Webhook' : 'Auto-Watch + Webhook'}
              </span>
            </div>
            <p className="mt-2 font-mono text-[10px] text-slate-400">
              ~/.hermes/sessions/*.jsonl · *.json + POST http://127.0.0.1:1453/api/events?provider=hermes
            </p>
            <p className="mt-1.5 text-[11px] text-slate-400">
              {locale === 'tr'
                ? 'Hermes Agent çalıştığında ~/.hermes/sessions altındaki oturum dosyaları ek kurulum gerektirmeden otomatik olarak izlenir.'
                : 'Hermes Agent sessions under ~/.hermes/sessions are automatically watched with zero extra configuration.'}
            </p>
          </div>

          {/* 4. Custom AI Executable (.exe / Binary Path) Radar */}
          <div className="rounded-xl border border-indigo-500/35 bg-indigo-950/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileCode2 className="h-4 w-4 text-indigo-300" />
                <span className="rounded-md bg-indigo-500/25 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-200 border border-indigo-400/40">
                  {locale === 'tr' ? 'ÖZEL AI .EXE / PROGRAM EKLE' : 'CUSTOM AI .EXE / BINARY'}
                </span>
              </div>
              <span className="font-mono text-[10px] text-slate-400">
                ~/.claude-pulse/custom-executables.json
              </span>
            </div>
            <p className="mt-2 text-[11px] text-slate-300">
              {locale === 'tr'
                ? 'Bilgisayarınızda herhangi bir klasörde bulunan özel AI .exe veya CLI programının tam yolunu ya da dosya adını ekleyin; çalıştığında ofisteki radarda otomatik görünür.'
                : 'Register the full path or filename of any local AI .exe or CLI binary on your machine; whenever it runs, it is automatically detected in the 3D office.'}
            </p>

            <form onSubmit={handleAddCustomExe} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="text"
                value={exePathDraft}
                onChange={(e) => setExePathDraft(e.target.value)}
                placeholder={
                  locale === 'tr'
                    ? 'Tam yol veya ad (örn. D:\\AI\\goose.exe)'
                    : 'Full path or binary name (e.g. D:\\AI\\goose.exe)'
                }
                className="sm:col-span-6 rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 py-1.5 font-mono text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
              />
              <input
                type="text"
                value={exeLabelDraft}
                onChange={(e) => setExeLabelDraft(e.target.value)}
                placeholder={locale === 'tr' ? 'Görünen ad (isteğe bağlı)' : 'Display label (optional)'}
                className="sm:col-span-3 rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 py-1.5 text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
              />
              <select
                value={exeProviderDraft}
                onChange={(e) => setExeProviderDraft(e.target.value as AgentProvider)}
                className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-950/90 px-2 py-1.5 text-[11px] text-slate-100 focus:border-indigo-400 focus:outline-none"
              >
                <option value="custom">Custom AI</option>
                <option value="claude">Claude</option>
                <option value="codex">Codex</option>
                <option value="hermes">Hermes</option>
                <option value="gemini">Gemini</option>
              </select>
              <button
                type="submit"
                disabled={busy || !exePathDraft.trim()}
                className="sm:col-span-1 flex items-center justify-center gap-1 rounded-lg bg-indigo-500 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-400 disabled:opacity-45 transition cursor-pointer"
                title={locale === 'tr' ? 'Programı ekle' : 'Add executable'}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>

            {customExes.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {customExes.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-1.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-100 truncate">
                          {item.label}
                        </span>
                        <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[9px] uppercase text-indigo-300">
                          {item.provider}
                        </span>
                        {item.exists === true && (
                          <span
                            className="inline-flex items-center gap-0.5 text-[9px] text-emerald-400"
                            title={locale === 'tr' ? 'Dosya diskte doğrulandı' : 'File verified on disk'}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                          </span>
                        )}
                        {item.exists === false && (
                          <span
                            className="inline-flex items-center gap-0.5 text-[9px] text-amber-400"
                            title={
                              locale === 'tr'
                                ? 'Dosya şu an bu yolda bulunamadı (çalıştığında yine dosya adıyla izlenir)'
                                : 'File not currently found at this path'
                            }
                          >
                            <AlertCircle className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      <div className="truncate font-mono text-[10px] text-slate-400">
                        {item.executablePath}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRemoveCustomExe(item.id)}
                      className="rounded-md border border-rose-500/35 bg-rose-500/10 p-1 text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
                      title={locale === 'tr' ? 'Kaldır' : 'Remove'}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 5. Desktop Shortcut ("HeadOffice" Start / Stop Launcher) */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <div>
                <div className="text-xs font-semibold text-slate-100">
                  {locale === 'tr'
                    ? 'Masaüstü Başlat / Durdur Kısayolu (HeadOffice)'
                    : 'Desktop Start / Stop Shortcut (HeadOffice)'}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {locale === 'tr'
                    ? 'Masaüstüne "HeadOffice" kısayolu ekler; çift tıkladığınızda Start / Stop ve Panel Aç butonlu pencere açılır.'
                    : 'Creates a "HeadOffice" shortcut on your Desktop that opens a clean Start / Stop & Open Dashboard window.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  handleAction(
                    '/api/shortcut/install',
                    'Masaüstüne "HeadOffice" Start/Stop kısayolu oluşturuldu!',
                    '"HeadOffice" Start/Stop Desktop shortcut created!'
                  )
                }
                className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition cursor-pointer"
              >
                {locale === 'tr' ? 'Kısayol Oluştur' : 'Create Shortcut'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  handleAction(
                    '/api/shortcut/uninstall',
                    'Masaüstü "HeadOffice" kısayolu kaldırıldı.',
                    '"HeadOffice" Desktop shortcut removed.'
                  )
                }
                className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 transition cursor-pointer"
                title={locale === 'tr' ? 'Masaüstü kısayolunu kaldır' : 'Remove Desktop shortcut'}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {feedback && (
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/30 px-3.5 py-2.5 font-mono text-[11px] text-cyan-200">
              {feedback}
            </div>
          )}

          {/* Unified Import Button */}
          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
            <div className="flex items-center gap-2">
              <FolderSearch className="h-4 w-4 text-cyan-400" />
              <div>
                <div className="font-semibold text-slate-200">
                  {locale === 'tr'
                    ? 'Tüm Yerel Logları Tara (Claude + Codex + Hermes)'
                    : 'Scan All Local Logs (Claude + Codex + Hermes)'}
                </div>
                <div className="font-mono text-[10px] text-slate-400">
                  {hookStatus?.discoveredTranscripts ?? 0}{' '}
                  {locale === 'tr' ? 'toplam dosya tespit edildi' : 'total files discovered'}
                </div>
              </div>
            </div>
            <button
              onClick={async () => {
                await onImportTranscripts();
                onClose();
              }}
              className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25 transition cursor-pointer"
            >
              {t(locale, 'importLogs')}
            </button>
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
