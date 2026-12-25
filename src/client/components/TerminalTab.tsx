import React, { useEffect, useRef, useState } from 'react';
import { Terminal, type ITheme } from 'xterm';
import 'xterm/css/xterm.css';
import { FitAddon } from 'xterm-addon-fit';
import { WebLinksAddon } from 'xterm-addon-web-links';
import { SearchAddon } from 'xterm-addon-search';
import {
  SquareTerminal,
  Plus,
  X,
  Eraser,
  Copy,
  Check,
  Minus,
  Loader2,
} from 'lucide-react';
import type { Locale } from '../i18n';

export type TerminalShell = 'cmd' | 'powershell';

interface TerminalInstance {
  id: string;
  shell: TerminalShell;
  label: string;
}

interface TerminalTabProps {
  locale: Locale;
  /** Yeni terminal oluştur (API çağrısı yapıp id döner) */
  onCreateTerminal: (shell?: TerminalShell) => Promise<string | null>;
  /** Terminali kapat */
  onCloseTerminal: (id: string) => void;
  /** Aktif terminal ID'si */
  activeTerminalId: string | null;
  /** Aktif terminali değiştir */
  setActiveTerminalId: (id: string | null) => void;
  /** Mevcut terminal listesi */
  terminals: TerminalInstance[];
  /** WebSocket URL'si */
  wsUrl: string;
  /** Existing detected processes may be selected without attaching to their external shell. */
  onSelectDetectedProcess?: (command: string) => string | null;
}

/**
 * Her temada (Aydınlık & Karanlık) net, yüksek kontrastlı koyu terminal paleti.
 * Aydınlık temada bile terminal ekranı soluk beyaz kalmaz — VS Code / Windows Terminal görünümü sunar.
 */
const CONSOLE_THEME: ITheme = {
  background: '#0a0f1c',
  foreground: '#e2ecf7',
  cursor: '#22d3ee',
  cursorAccent: '#0a0f1c',
  selectionBackground: 'rgba(34, 211, 238, 0.30)',
  black: '#1e293b',
  red: '#fb7185',
  green: '#34d399',
  yellow: '#fbbf24',
  blue: '#60a5fa',
  magenta: '#c084fc',
  cyan: '#22d3ee',
  white: '#e2e8f0',
  brightBlack: '#64748b',
  brightRed: '#fda4af',
  brightGreen: '#6ee7b7',
  brightYellow: '#fde68a',
  brightBlue: '#93c5fd',
  brightMagenta: '#d8b4fe',
  brightCyan: '#67e8f9',
  brightWhite: '#f8fafc',
};

const FONT_SIZE_KEY = 'pehlivancore-office.terminal.fontSize';
const LEGACY_FONT_SIZE_KEY = 'aritk-sanal-ofis.terminal.fontSize';
const MIN_FONT = 11;
const MAX_FONT = 20;

const STATUS_LABEL = {
  online: { tr: 'Bağlı', en: 'Connected' },
  connecting: { tr: 'Bağlanıyor', en: 'Connecting' },
  offline: { tr: 'Bağlantı yok', en: 'Offline' },
};

export const TerminalTab: React.FC<TerminalTabProps> = ({
  locale,
  onCreateTerminal,
  onCloseTerminal,
  activeTerminalId,
  setActiveTerminalId,
  terminals,
  wsUrl,
}) => {
  const [isDark, setIsDark] = useState<boolean>(() =>
    document.documentElement.classList.contains('dark')
  );
  const [focused, setFocused] = useState(false);
  const [status, setStatus] = useState<'online' | 'connecting' | 'offline'>('connecting');
  const [creating, setCreating] = useState<TerminalShell | null>(null);
  const [copied, setCopied] = useState(false);
  const [fontSize, setFontSize] = useState<number>(() => {
    const raw = Number(
      window.localStorage.getItem(FONT_SIZE_KEY) ?? window.localStorage.getItem(LEGACY_FONT_SIZE_KEY)
    );
    if (Number.isFinite(raw) && raw >= MIN_FONT && raw <= MAX_FONT) return raw;
    return 13;
  });

  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const terminalsRef = useRef(terminals);
  terminalsRef.current = terminals;
  const reconnectTimerRef = useRef<number | null>(null);

  // Tema değişikliğini izle (pencere çerçevesi için; terminal ekranı daima şık koyu kalır)
  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  // Aktif terminal değişince gerçek PTY istemcisi (xterm + WS) kur
  useEffect(() => {
    if (!activeTerminalId) {
      setStatus('connecting');
      return;
    }
    const info = terminalsRef.current.find((item) => item.id === activeTerminalId);
    if (!info) return;
    const host = containerRef.current;
    if (!host) return;

    host.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'h-full w-full';
    el.style.backgroundColor = '#0a0f1c';
    host.appendChild(el);

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'bar',
      fontSize,
      fontFamily: '"JetBrains Mono", "Cascadia Code", Consolas, "Courier New", monospace',
      fontWeight: '400',
      fontWeightBold: '600',
      letterSpacing: 0,
      lineHeight: 1.32,
      scrollback: 3000,
      allowProposedApi: true,
      theme: CONSOLE_THEME,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.loadAddon(new WebLinksAddon());
    try {
      term.loadAddon(new SearchAddon());
    } catch {
      // search addon opsiyonel
    }

    termRef.current = term;
    fitAddonRef.current = fitAddon;
    term.open(el);

    const sendResize = () => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN && term.cols > 0 && term.rows > 0) {
        ws.send(JSON.stringify({ type: 'terminal:resize', cols: term.cols, rows: term.rows }));
      }
    };

    const refit = () => {
      window.requestAnimationFrame(() => {
        try {
          fitAddon.fit();
          sendResize();
        } catch {
          // kapsayıcı henüz ölçülmedi
        }
      });
    };
    refit();

    const resizeObserver = new ResizeObserver(() => refit());
    resizeObserver.observe(host);

    const textarea = el.querySelector<HTMLTextAreaElement>('.xterm-helper-textarea');
    const handleFocus = () => setFocused(true);
    const handleBlur = () => setFocused(false);
    textarea?.addEventListener('focus', handleFocus);
    textarea?.addEventListener('blur', handleBlur);

    // Gerçek PTY (node-pty / ConPTY) tüm yankıyı, ok tuşlarını ve etkileşimli CLI'ları
    // (claude, codex, hermes) doğrudan yönetir — yerel çift yankı yapmadan ham giriş gönder!
    const sendInput = (data: string) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'terminal:input', data }));
      }
    };

    const dataDisp = term.onData((raw: string) => {
      sendInput(raw);
    });

    let disposed = false;
    let attempt = 0;
    let terminalExited = false;
    let backlogSent = false;

    const connect = () => {
      if (disposed) return;
      const termId = activeTerminalId;
      const wantsBacklog = !backlogSent;
      backlogSent = true;
      const url = `${wsUrl}?terminalId=${encodeURIComponent(termId)}${
        wantsBacklog ? '&backlog=1' : ''
      }`;
      setStatus('connecting');
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        setStatus('offline');
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) return;
        attempt = 0;
        setStatus('online');
        refit();
      };

      ws.onmessage = (event) => {
        if (disposed) return;
        try {
          const msg = JSON.parse(event.data as string);
          if (msg.type === 'terminal:data' && typeof msg.data === 'string') {
            term.write(msg.data);
          } else if (msg.type === 'terminal:exit') {
            terminalExited = true;
            term.write('\r\n\x1b[38;5;245m[Terminal kapatıldı]\x1b[0m\r\n');
            setStatus('offline');
          }
        } catch {
          // ignore
        }
      };

      ws.onerror = () => {
        // onclose tetiklenir
      };

      ws.onclose = (event) => {
        if (disposed || terminalExited || event.code === 1008) return;
        attempt += 1;
        setStatus(attempt <= 4 ? 'connecting' : 'offline');
        const delay = Math.min(5000, 800 * attempt);
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      disposed = true;
      dataDisp.dispose();
      textarea?.removeEventListener('focus', handleFocus);
      textarea?.removeEventListener('blur', handleBlur);
      resizeObserver.disconnect();
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      try {
        wsRef.current?.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
      try {
        term.dispose();
      } catch {
        // ignore
      }
      termRef.current = null;
      fitAddonRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTerminalId, wsUrl]);

  // Yazı boyutu değişince uygula + PTY boyutunu senkronize et
  useEffect(() => {
    try {
      window.localStorage.setItem(FONT_SIZE_KEY, String(fontSize));
    } catch {
      // ignore
    }
    if (termRef.current) {
      termRef.current.options.fontSize = fontSize;
      window.requestAnimationFrame(() => {
        try {
          fitAddonRef.current?.fit();
          const ws = wsRef.current;
          const term = termRef.current;
          if (ws && ws.readyState === WebSocket.OPEN && term) {
            ws.send(JSON.stringify({ type: 'terminal:resize', cols: term.cols, rows: term.rows }));
          }
        } catch {
          // ignore
        }
      });
    }
  }, [fontSize]);

  const activeTerm = terminals.find((item) => item.id === activeTerminalId);

  const handleCreate = async (shell: TerminalShell) => {
    if (creating) return;
    setCreating(shell);
    try {
      const id = await onCreateTerminal(shell);
      if (id) {
        setActiveTerminalId(id);
      }
    } finally {
      setCreating(null);
    }
  };

  const handleClose = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    onCloseTerminal(id);
    if (activeTerminalId === id) {
      const remaining = terminals.filter((item) => item.id !== id);
      setActiveTerminalId(remaining.length > 0 ? remaining[0].id : null);
    }
  };

  const handleCopy = async () => {
    const selection = termRef.current?.getSelection() ?? '';
    if (!selection) return;
    try {
      await navigator.clipboard.writeText(selection);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // pano izni yok
    }
  };

  const shellLabel = (s: TerminalShell) =>
    s === 'powershell'
      ? 'PowerShell'
      : locale === 'tr'
        ? 'Komut İstemi'
        : 'Command Prompt';

  const statusTone =
    status === 'online'
      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
      : status === 'connecting'
        ? 'border-amber-400/40 bg-amber-500/15 text-amber-300'
        : 'border-rose-400/40 bg-rose-500/15 text-rose-300';

  const iconBtn =
    'flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-800/70 text-slate-300 transition-colors hover:border-cyan-400/60 hover:text-cyan-300 cursor-pointer';

  // ---------- Boş durum ----------
  if (!activeTerminalId) {
    return (
      <div
        className={`flex h-full w-full items-center justify-center p-6 ${
          isDark ? 'bg-[#090b10]' : 'bg-slate-100'
        }`}
      >
        <div
          className={`flex w-full max-w-lg flex-col items-center gap-5 rounded-2xl border px-8 py-10 text-center shadow-2xl ${
            isDark
              ? 'border-slate-800/80 bg-gradient-to-b from-[#0d1322] to-[#0a0f1c]'
              : 'border-slate-300 bg-white'
          }`}
        >
          <div
            className={`flex h-16 w-16 items-center justify-center rounded-2xl border ${
              isDark
                ? 'border-cyan-400/40 bg-cyan-400/10 text-cyan-300 shadow-[0_0_30px_-8px_rgba(34,211,238,0.6)]'
                : 'border-sky-200 bg-sky-50 text-sky-600'
            }`}
          >
            <SquareTerminal className="h-8 w-8" />
          </div>
          <div>
            <h3
              className={`text-base font-semibold ${
                isDark ? 'text-slate-100' : 'text-slate-900'
              }`}
            >
              {locale === 'tr' ? 'Komut Merkezi' : 'Command Center'}
            </h3>
            <p
              className={`mt-1 text-xs ${
                isDark ? 'text-slate-400' : 'text-slate-600'
              }`}
            >
              {locale === 'tr'
                ? 'Buradan gerçek etkileşimli terminal açıp claude, codex, hermes veya sistem komutlarını çalıştırabilirsiniz.'
                : 'Open a full interactive shell here and run claude, codex, hermes, or local commands.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={() => handleCreate('cmd')}
              disabled={creating !== null}
              className="flex items-center gap-2 rounded-xl border border-cyan-400/60 bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-all hover:bg-cyan-400 disabled:opacity-60 cursor-pointer"
            >
              {creating === 'cmd' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {locale === 'tr' ? 'Komut İstemi Aç' : 'Open Command Prompt'}
            </button>
            <button
              onClick={() => handleCreate('powershell')}
              disabled={creating !== null}
              className="flex items-center gap-2 rounded-xl border border-violet-500/60 bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-violet-500 disabled:opacity-60 cursor-pointer"
            >
              {creating === 'powershell' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              PowerShell
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- Terminal görünümü (her temada şık koyu konsol penceresi!) ----------
  return (
    <div
      className={`flex h-full w-full p-3 sm:p-4 ${
        isDark ? 'bg-[#090b10]' : 'bg-slate-200/75'
      }`}
    >
      <div
        className={`terminal-dark-shell flex h-full w-full flex-col overflow-hidden rounded-2xl border shadow-2xl transition-shadow ${
          isDark ? 'border-slate-700/80' : 'border-slate-400/80'
        } ${focused ? 'ring-1 ring-cyan-400/50' : ''}`}
        style={{
          background: 'linear-gradient(180deg, #0d1424 0%, #0a0f1c 100%)',
        }}
      >
        {/* Pencere başlığı */}
        <div
          className="flex shrink-0 items-center gap-3 border-b border-slate-700/70 px-3 py-2"
          style={{
            background: 'linear-gradient(180deg, #162033 0%, #0f172a 100%)',
          }}
        >
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400/90" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/90" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/90" />
          </div>
          <div className="flex items-center gap-1.5">
            <SquareTerminal className="h-3.5 w-3.5 text-cyan-300" />
            <span className="text-[11px] font-semibold tracking-wide text-slate-100">
              {activeTerm ? activeTerm.label || shellLabel(activeTerm.shell) : 'Terminal'}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <span
              className={`flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusTone}`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  status === 'online'
                    ? 'bg-emerald-400'
                    : status === 'connecting'
                      ? 'animate-pulse bg-amber-400'
                      : 'bg-rose-400'
                }`}
              />
              {STATUS_LABEL[status][locale === 'tr' ? 'tr' : 'en']}
            </span>
            <div className="mx-1 h-4 w-px bg-slate-700" />
            <button
              className={iconBtn}
              onClick={() => setFontSize((value) => Math.max(MIN_FONT, value - 1))}
              title={locale === 'tr' ? 'Yazıyı küçült' : 'Decrease font'}
              aria-label="Decrease font size"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="w-6 text-center font-mono text-[10px] text-slate-300">
              {fontSize}
            </span>
            <button
              className={iconBtn}
              onClick={() => setFontSize((value) => Math.min(MAX_FONT, value + 1))}
              title={locale === 'tr' ? 'Yazıyı büyüt' : 'Increase font'}
              aria-label="Increase font size"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              className={iconBtn}
              onClick={handleCopy}
              title={locale === 'tr' ? 'Seçimi kopyala' : 'Copy selection'}
              aria-label="Copy selection"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              className={iconBtn}
              onClick={() => {
                termRef.current?.clear();
                window.requestAnimationFrame(() => {
                  try {
                    fitAddonRef.current?.fit();
                  } catch {
                    // ignore
                  }
                });
              }}
              title={locale === 'tr' ? 'Ekranı temizle' : 'Clear screen'}
              aria-label="Clear screen"
            >
              <Eraser className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Sekme çubuğu */}
        <div
          className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-slate-800 px-3 py-1.5"
          style={{ backgroundColor: '#0c1322' }}
        >
          {terminals.map((item) => (
            <div
              key={item.id}
              onClick={() => setActiveTerminalId(item.id)}
              className={`group flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                item.id === activeTerminalId
                  ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-700/70 bg-slate-800/50 text-slate-400 hover:border-slate-500 hover:text-slate-200'
              }`}
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  item.shell === 'powershell' ? 'bg-violet-400' : 'bg-cyan-400'
                }`}
              />
              <span className="max-w-[140px] truncate">
                {item.label || shellLabel(item.shell)}
              </span>
              <button
                onClick={(e) => handleClose(item.id, e)}
                className="ml-0.5 rounded p-0.5 text-slate-300 opacity-75 transition-colors hover:bg-rose-500/20 hover:text-rose-400 group-hover:opacity-100 cursor-pointer"
                aria-label="Close terminal"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}

          <div className="ml-auto flex shrink-0 items-center gap-1">
            <button
              onClick={() => handleCreate('cmd')}
              disabled={creating !== null}
              className="flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-2 py-1 text-[10px] font-semibold text-cyan-300 transition-colors hover:bg-cyan-500/20 disabled:opacity-50 cursor-pointer"
              title={locale === 'tr' ? 'Yeni Komut İstemi' : 'New Command Prompt'}
            >
              <Plus className="h-3 w-3" />
              CMD
            </button>
            <button
              onClick={() => handleCreate('powershell')}
              disabled={creating !== null}
              className="flex items-center gap-1 rounded-lg border border-violet-400/40 bg-violet-500/10 px-2 py-1 text-[10px] font-semibold text-violet-300 transition-colors hover:bg-violet-500/20 disabled:opacity-50 cursor-pointer"
              title={locale === 'tr' ? 'Yeni PowerShell' : 'New PowerShell'}
            >
              <Plus className="h-3 w-3" />
              PowerShell
            </button>
          </div>
        </div>

        {/* Çalışma alanı (daima koyu konsol arka planı) */}
        <div
          ref={containerRef}
          className="office-term relative min-h-0 flex-1 overflow-hidden"
          style={{
            backgroundColor: '#0a0f1c',
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
            textRendering: 'optimizeLegibility',
            fontWeight: 400,
          }}
        />
      </div>
    </div>
  );
};
