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

/** Koyu tema — ofisin gece paletiyle uyumlu terminal renkleri */
const DARK_THEME: ITheme = {
  background: '#0a0f1c',
  foreground: '#dbe7f5',
  cursor: '#22d3ee',
  cursorAccent: '#0a0f1c',
  selectionBackground: 'rgba(34, 211, 238, 0.28)',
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

/** Açık tema — gündüz paleti */
const LIGHT_THEME: ITheme = {
  background: '#f8fafc',
  foreground: '#0f172a',
  cursor: '#0284c7',
  cursorAccent: '#f8fafc',
  selectionBackground: 'rgba(2, 132, 199, 0.22)',
  black: '#334155',
  red: '#e11d48',
  green: '#059669',
  yellow: '#b45309',
  blue: '#2563eb',
  magenta: '#9333ea',
  cyan: '#0891b2',
  white: '#64748b',
  brightBlack: '#64748b',
  brightRed: '#be123c',
  brightGreen: '#047857',
  brightYellow: '#92400e',
  brightBlue: '#1d4ed8',
  brightMagenta: '#7e22ce',
  brightCyan: '#0e7490',
  brightWhite: '#0f172a',
};

const FONT_SIZE_KEY = 'aritk-sanal-ofis.terminal.fontSize';
const MIN_FONT = 11;
const MAX_FONT = 20;
const rawModeTerminalIds = new Set<string>();

/** Sunucudan gelen çıktının başındaki cmd yankısını (echo) ayıklar */
interface EchoChunk {
  text: string;
  pos: number;
}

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
  onSelectDetectedProcess,
}) => {
  const [isDark, setIsDark] = useState<boolean>(() =>
    document.documentElement.classList.contains('dark')
  );
  const [focused, setFocused] = useState(false);
  const [status, setStatus] = useState<'online' | 'connecting' | 'offline'>('connecting');
  const [creating, setCreating] = useState<TerminalShell | null>(null);
  const [copied, setCopied] = useState(false);
  const [fontSize, setFontSize] = useState<number>(() => {
    const raw = Number(window.localStorage.getItem(FONT_SIZE_KEY));
    if (Number.isFinite(raw) && raw >= MIN_FONT && raw <= MAX_FONT) return raw;
    return 13;
  });

  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const terminalsRef = useRef(terminals);
  terminalsRef.current = terminals;
  useEffect(() => {
    const liveIds = new Set(terminals.map((terminal) => terminal.id));
    for (const id of rawModeTerminalIds) {
      if (!liveIds.has(id)) rawModeTerminalIds.delete(id);
    }
  }, [terminals]);
  const onSelectDetectedProcessRef = useRef(onSelectDetectedProcess);
  onSelectDetectedProcessRef.current = onSelectDetectedProcess;
  const lineRef = useRef('');
  const echoQueueRef = useRef<EchoChunk[]>([]);
  const reconnectTimerRef = useRef<number | null>(null);

  // Tema değişikliğini izle (html.dark / html.light-theme)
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

  // Aktif terminal değişince yeni xterm + WS kur (eski terminal cleanup'ta kapatılır)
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
    host.appendChild(el);

    lineRef.current = '';
    echoQueueRef.current = [];
    let rawMode = rawModeTerminalIds.has(activeTerminalId);

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'bar',
      fontSize,
      fontFamily: '"JetBrains Mono", "Cascadia Code", Consolas, "Courier New", monospace',
      fontWeight: '400',
      fontWeightBold: '600',
      letterSpacing: 0,
      lineHeight: 1.3,
      scrollback: 3000,
      allowProposedApi: true,
      theme: isDark ? DARK_THEME : LIGHT_THEME,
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

    const refit = () => {
      window.requestAnimationFrame(() => {
        try {
          fitAddon.fit();
        } catch {
          // kapsayıcı henüz ölçülmedi
        }
      });
    };
    refit();

    const resizeObserver = new ResizeObserver(() => refit());
    resizeObserver.observe(host);

    // Odak durumu: xterm 5.x'te onFocus/onBlur yok; textarea olaylarını dinle
    const textarea = el.querySelector<HTMLTextAreaElement>('.xterm-helper-textarea');
    const handleFocus = () => setFocused(true);
    const handleBlur = () => setFocused(false);
    textarea?.addEventListener('focus', handleFocus);
    textarea?.addEventListener('blur', handleBlur);

    // ---- Sunucu yankısını ayıklama ----
    const stripServerEcho = (chunk: string): string => {
      let out = '';
      let i = 0;
      while (i < chunk.length) {
        const expected = echoQueueRef.current[0];
        if (!expected) {
          out += chunk.slice(i);
          break;
        }
        if (chunk[i] === expected.text[expected.pos]) {
          expected.pos += 1;
          i += 1;
          if (expected.pos >= expected.text.length) {
            echoQueueRef.current.shift();
          }
        } else {
          // Beklenen yankı gelmedi (ör. PowerShell): kuyruğu iptal et, geleni yaz
          echoQueueRef.current.shift();
          out += chunk.slice(i);
          break;
        }
      }
      return out;
    };

    // The first line is echoed locally so detected-process shortcuts can be
    // intercepted; after a shell command starts, forward input for interactive CLIs.
    const sendInput = (data: string) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'terminal:input', data }));
      }
    };

    const submitLine = () => {
      const line = lineRef.current;
      lineRef.current = '';
      term.write('\r\n');
      const shortcutMessage = onSelectDetectedProcessRef.current?.(line);
      if (shortcutMessage) {
        term.writeln(shortcutMessage);
        echoQueueRef.current.push({ text: '\r\n', pos: 0 });
        sendInput('\r');
        return;
      }
      echoQueueRef.current.push({ text: line + '\r\n', pos: 0 });
      rawMode = true;
      rawModeTerminalIds.add(activeTerminalId);
      sendInput(line + '\r');
    };

    const dataDisp = term.onData((raw: string) => {
      if (rawMode) {
        sendInput(raw);
        return;
      }
      const chars = Array.from(raw);
      let i = 0;
      while (i < chars.length) {
        const ch = chars[i];
        if (ch === '\r') {
          submitLine();
          if (chars[i + 1] === '\n') i += 1;
          i += 1;
          if (rawMode) {
            if (i < chars.length) sendInput(chars.slice(i).join(''));
            return;
          }
          continue;
        }
        if (ch === '\n') {
          submitLine();
          i += 1;
          if (rawMode) {
            if (i < chars.length) sendInput(chars.slice(i).join(''));
            return;
          }
          continue;
        }
        if (ch === '\x7f' || ch === '\b') {
          if (lineRef.current.length > 0) {
            lineRef.current = lineRef.current.slice(0, -1);
            term.write('\b \b');
          }
          i += 1;
          continue;
        }
        if (ch === '\x03') {
          lineRef.current = '';
          term.write('^C\r\n');
          sendInput('\x03');
          i += 1;
          continue;
        }
        if (ch === '\x1b') {
          // Ok tuşları ve diğer kaçış dizileri: yok say
          let j = i + 1;
          if (chars[j] === '[') {
            j += 1;
            while (j < chars.length && !/[A-Za-z~]/.test(chars[j])) j += 1;
            j += 1;
          } else if (chars[j] === 'O') {
            j += 2;
          } else {
            j += 1;
          }
          i = Math.max(j, i + 1);
          continue;
        }
        if (ch < ' ') {
          i += 1;
          continue;
        }
        lineRef.current += ch;
        term.write(ch);
        i += 1;
      }
    });

    // ---- WebSocket + otomatik yeniden bağlanma ----
    let disposed = false;
    let attempt = 0;
    let terminalExited = false;
    // Bu xterm oturumu için geçmiş çıktı bir kez istenir (yeniden bağlanmada değil,
    // yoksa aynı çıktı ekrana iki kez yazılır). Sekme değişiminde xterm yeniden
    // kurulduğu için geçmiş tekrar yüklenir.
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
      };

      ws.onmessage = (event) => {
        if (disposed) return;
        try {
          const msg = JSON.parse(event.data as string);
          if (msg.type === 'terminal:data' && typeof msg.data === 'string') {
            const cleaned = stripServerEcho(msg.data);
            if (cleaned) term.write(cleaned);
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
        // onclose zaten tetiklenir
      };

      ws.onclose = (event) => {
        if (disposed || terminalExited || event.code === 1008) return;
        // Sunucu geçici olarak kapansa bile bağlantıyı sürekli yenile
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

  // Tema değişince terminal paletini canlı güncelle (yeniden kurmadan)
  useEffect(() => {
    if (termRef.current) {
      termRef.current.options.theme = isDark ? DARK_THEME : LIGHT_THEME;
    }
  }, [isDark]);

  // Yazı boyutu değişince uygula + kaydet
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
      ? isDark
        ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300'
        : 'border-emerald-500/40 bg-emerald-50 text-emerald-700'
      : status === 'connecting'
        ? isDark
          ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
          : 'border-amber-500/40 bg-amber-50 text-amber-700'
        : isDark
          ? 'border-rose-400/40 bg-rose-400/10 text-rose-300'
          : 'border-rose-500/40 bg-rose-50 text-rose-700';

  const iconBtn = `flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
    isDark
      ? 'border-slate-700/70 bg-slate-800/60 text-slate-300 hover:border-cyan-400/60 hover:text-cyan-300'
      : 'border-slate-200 bg-white text-slate-600 hover:border-sky-400 hover:text-sky-600'
  }`;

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
              : 'border-slate-200 bg-white'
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
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {locale === 'tr'
                ? 'Buradan yerel bir komut penceresi açıp projelerinizde komut çalıştırabilirsiniz.'
                : 'Open a local shell here and run commands in your projects.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={() => handleCreate('cmd')}
              disabled={creating !== null}
              className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-all disabled:opacity-60 ${
                isDark
                  ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-200 hover:bg-cyan-400/25'
                  : 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700'
              }`}
            >
              {creating === 'cmd'
                ? <Loader2 className="h-4 w-4 animate-spin" />
                : <Plus className="h-4 w-4" />}
              {locale === 'tr' ? 'Komut İstemi Aç' : 'Open Command Prompt'}
            </button>
            <button
              onClick={() => handleCreate('powershell')}
              disabled={creating !== null}
              className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-all disabled:opacity-60 ${
                isDark
                  ? 'border-violet-400/50 bg-violet-400/10 text-violet-200 hover:bg-violet-400/20'
                  : 'border-violet-500 bg-violet-50 text-violet-700 hover:bg-violet-100'
              }`}
            >
              {creating === 'powershell'
                ? <Loader2 className="h-4 w-4 animate-spin" />
                : <Plus className="h-4 w-4" />}
              PowerShell
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- Terminal görünümü ----------
  return (
    <div
      className={`flex h-full w-full p-3 sm:p-4 ${
        isDark ? 'bg-[#090b10]' : 'bg-slate-100'
      }`}
    >
      <div
        className={`flex h-full w-full flex-col overflow-hidden rounded-2xl border shadow-2xl transition-shadow ${
          isDark ? 'border-slate-700/70' : 'border-slate-300'
        } ${focused ? (isDark ? 'ring-1 ring-cyan-400/40' : 'ring-1 ring-sky-400/50') : ''}`}
        style={{
          background: isDark
            ? 'linear-gradient(180deg, #0b1220 0%, #0a0f1c 100%)'
            : '#f8fafc',
        }}
      >
        {/* Pencere başlığı */}
        <div
          className={`flex shrink-0 items-center gap-3 border-b px-3 py-2 ${
            isDark
              ? 'border-slate-700/60 bg-gradient-to-b from-slate-800/70 to-slate-900/50'
              : 'border-slate-200 bg-gradient-to-b from-white to-slate-100'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
          </div>
          <div className="flex items-center gap-1.5">
            <SquareTerminal
              className={`h-3.5 w-3.5 ${isDark ? 'text-cyan-300' : 'text-sky-600'}`}
            />
            <span
              className={`text-[11px] font-semibold tracking-wide ${
                isDark ? 'text-slate-200' : 'text-slate-700'
              }`}
            >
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
            <div className="mx-1 h-4 w-px bg-slate-300/40" />
            <button
              className={iconBtn}
              onClick={() => setFontSize((value) => Math.max(MIN_FONT, value - 1))}
              title={locale === 'tr' ? 'Yazıyı küçült' : 'Decrease font'}
              aria-label="Decrease font size"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span
              className={`w-6 text-center font-mono text-[10px] ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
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
              {copied
                ? <Check className="h-3.5 w-3.5 text-emerald-400" />
                : <Copy className="h-3.5 w-3.5" />}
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
          className={`flex shrink-0 items-center gap-1.5 overflow-x-auto border-b px-3 py-1.5 ${
            isDark
              ? 'border-slate-700/50 bg-slate-900/40'
              : 'border-slate-200 bg-slate-50'
          }`}
        >
          {terminals.map((item) => (
            <div
              key={item.id}
              onClick={() => setActiveTerminalId(item.id)}
              className={`group flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                item.id === activeTerminalId
                  ? isDark
                    ? 'border-cyan-400/60 bg-cyan-400/10 text-cyan-200'
                    : 'border-sky-500 bg-sky-500/10 text-sky-700'
                  : isDark
                    ? 'border-slate-700/60 bg-slate-800/40 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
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
                className={`ml-0.5 rounded p-0.5 opacity-70 transition-colors hover:bg-rose-500/20 hover:text-rose-400 group-hover:opacity-100 ${
                  item.id === activeTerminalId
                    ? isDark
                      ? 'text-cyan-100'
                      : 'text-sky-800'
                    : isDark
                      ? 'text-slate-300'
                      : 'text-slate-600'
                }`}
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
              className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors disabled:opacity-50 ${
                isDark
                  ? 'border-cyan-400/30 bg-cyan-400/5 text-cyan-300 hover:bg-cyan-400/15'
                  : 'border-sky-200 bg-white text-sky-700 hover:bg-sky-50'
              }`}
              title={locale === 'tr' ? 'Yeni Komut İstemi' : 'New Command Prompt'}
            >
              <Plus className="h-3 w-3" />
              CMD
            </button>
            <button
              onClick={() => handleCreate('powershell')}
              disabled={creating !== null}
              className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors disabled:opacity-50 ${
                isDark
                  ? 'border-violet-400/30 bg-violet-400/5 text-violet-300 hover:bg-violet-400/15'
                  : 'border-violet-200 bg-white text-violet-700 hover:bg-violet-50'
              }`}
              title={locale === 'tr' ? 'Yeni PowerShell' : 'New PowerShell'}
            >
              <Plus className="h-3 w-3" />
              PowerShell
            </button>
          </div>
        </div>

        {/* Çalışma alanı */}
        <div
          ref={containerRef}
          className="office-term relative min-h-0 flex-1 overflow-hidden"
          style={{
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
