import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { AgentProvider, CustomAiExecutable, DetectedAiProcess } from '../shared/types.js';
import {
  loadCustomExecutables,
  matchCustomExecutable,
  toSafeWindowsExeName,
} from './customExecutables.js';
import type { TelemetryStore } from './store.js';

const execFileAsync = promisify(execFile);

export interface RawProcessEntry {
  pid: number;
  ppid?: number;
  name: string;
  commandLine: string;
  /** Sürecin işletim sistemindeki gerçek başlangıç zamanı (ms) */
  startedAt?: number;
}

interface AiSignature {
  provider: AgentProvider;
  label: string;
  pattern: RegExp;
  exclude?: RegExp;
}

const SELF_EXCLUDE =
  /claude-pulse|claude-mem|hook-relay\.mjs|codex-notify-relay\.mjs|vitest|crashpad|applauncher|sandbox-service|__hermes_snap_tmp|chrome\.exe|msedge\.exe|firefox\.exe|\.gemini[/\\]antigravity[/\\](?:scratch|brain|builtin|mcp)/i;

const ELECTRON_HELPER_EXCLUDE =
  /--type=(?:renderer|gpu-process|utility|zygote|crashpad-handler|broker|ppapi)|msedgewebview2/i;

const DESKTOP_AI_EXE_PATTERN =
  /^(?:antigravity|chatgpt|copilot|cursor|windsurf|lm\s*studio)(?:\.exe)?$/i;

export function isDesktopAiExecutable(name: string): boolean {
  return DESKTOP_AI_EXE_PATTERN.test(name.trim());
}

const AI_SIGNATURES: AiSignature[] = [
  {
    provider: 'claude',
    label: 'Claude Code',
    pattern:
      /(?:^|[\s/\\"'])claude(?:\.exe|\.cmd|\.ps1|\.js|\.cjs|\.mjs|-code)?(?:$|[\s/\\"'`])|@anthropic-ai[/\\]claude-code/i,
    exclude: /claude\.ai|claude-desktop|claude-pulse|claude-mem/i,
  },
  {
    provider: 'codex',
    label: 'OpenAI Codex',
    pattern:
      /(?:^|[\s/\\"'])codex(?:\.exe|\.cmd|\.ps1|\.js|\.cjs|\.mjs|-cli)?(?:$|[\s/\\"'`])|@openai[/\\]codex/i,
    exclude: /codex-windows-sandbox-service/i,
  },
  {
    provider: 'codex',
    label: 'ChatGPT',
    pattern: /(?:^|[\s/\\"'])chatgpt(?:\.exe)?(?:$|[\s"'`])/i,
    exclude: ELECTRON_HELPER_EXCLUDE,
  },
  {
    provider: 'hermes',
    label: 'Hermes Agent',
    pattern:
      /(?:^|[\s/\\"'])hermes(?:\.exe|\.cmd|\.ps1|\.py|\.js|_agent|-agent|_cli)?(?:$|[\s/\\"'`])|nousresearch.*hermes/i,
    exclude: /__hermes_snap_tmp|__hermes_pipe/i,
  },
  {
    provider: 'gemini',
    label: 'Antigravity',
    pattern: /(?:^|[\s/\\"'])(?:antigravity|agy)(?:\.exe|\.cmd|\.ps1)?(?:$|[\s"'`])/i,
    exclude: ELECTRON_HELPER_EXCLUDE,
  },
  {
    provider: 'gemini',
    label: 'Gemini CLI',
    pattern:
      /(?:^|[\s/\\"'])gemini(?:\.exe|\.cmd|\.ps1|\.js|\.cjs|\.mjs|-cli)?(?:$|[\s/\\"'`])|@google[/\\]gemini-cli/i,
    exclude: /\.gemini[/\\]antigravity|GeminiAppLauncher|GeminiCrashpad/i,
  },
  {
    provider: 'custom',
    label: 'Copilot',
    pattern:
      /(?:^|[\s/\\"'])copilot(?:\.exe|\.cmd|\.ps1)?(?:$|[\s"'`])|(?:^|[\s/\\"'])gh(?:\.exe)?\s+copilot\b/i,
    exclude: ELECTRON_HELPER_EXCLUDE,
  },
  {
    provider: 'custom',
    label: 'Cursor',
    pattern: /(?:^|[\s/\\"'])cursor(?:\.exe)?(?:$|[\s"'`])/i,
    exclude: ELECTRON_HELPER_EXCLUDE,
  },
  {
    provider: 'custom',
    label: 'Windsurf',
    pattern: /(?:^|[\s/\\"'])windsurf(?:\.exe)?(?:$|[\s"'`])/i,
    exclude: ELECTRON_HELPER_EXCLUDE,
  },
  {
    provider: 'custom',
    label: 'LM Studio',
    pattern: /(?:^|[\s/\\"'])lm\s*studio(?:\.exe)?(?:$|[\s"'`])/i,
    exclude: ELECTRON_HELPER_EXCLUDE,
  },
  {
    provider: 'custom',
    label: 'Aider AI',
    pattern: /(?:^|[\s/\\"'])aider(?:\.exe|\.cmd|\.py)?(?:$|[\s/\\"'`])/i,
  },
  {
    provider: 'custom',
    label: 'OpenCode AI',
    pattern: /(?:^|[\s/\\"'])opencode(?:\.exe|\.cmd|\.js|\.mjs)?(?:$|[\s/\\"'`])/i,
  },
  {
    provider: 'custom',
    label: 'Ollama LLM',
    pattern: /(?:^|[\s/\\"'])ollama(?:\.exe)?\s+(?:run|serve)/i,
  },
];

export function matchAiProcess(
  entry: RawProcessEntry,
  customExecutables: CustomAiExecutable[] = []
): Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'> | null {
  if (!entry.pid || entry.pid === process.pid) return null;
  const combined = `${entry.name} ${entry.commandLine}`.trim();
  if (!combined || SELF_EXCLUDE.test(combined) || ELECTRON_HELPER_EXCLUDE.test(combined)) {
    return null;
  }

  const customMatch = matchCustomExecutable(entry.name, entry.commandLine, customExecutables);
  if (customMatch) {
    return {
      pid: entry.pid,
      name: entry.name,
      provider: customMatch.provider,
      label: customMatch.label,
      commandLine: entry.commandLine.trim().slice(0, 260) || entry.name,
      ...(entry.startedAt ? { startedAt: entry.startedAt } : {}),
    };
  }

  for (const sig of AI_SIGNATURES) {
    if (sig.exclude && sig.exclude.test(combined)) continue;
    if (sig.pattern.test(combined)) {
      return {
        pid: entry.pid,
        name: entry.name,
        provider: sig.provider,
        label: sig.label,
        commandLine: entry.commandLine.trim().slice(0, 260) || entry.name,
        ...(entry.startedAt ? { startedAt: entry.startedAt } : {}),
      };
    }
  }
  return null;
}

/**
 * Fast, low-CPU Windows process scanner:
 * 1. Native `tasklist.exe` (~15ms, near-zero CPU) immediately catches direct binaries:
 *    `claude.exe`, `codex.exe`, `hermes.exe`, `gemini.exe`, `aider.exe`, `opencode.exe`, `ollama.exe`.
 * 2. When `includeScriptHosts` is true, runs a targeted CIM filter for `node/python/py/uv/bun`
 *    and deduplicates child processes whose parent is already a detected AI binary (e.g. `hermes.exe` -> `python.exe`).
 */
export type ProcessTree = Map<number, { ppid: number; name: string }>;

async function listWindowsProcesses(
  includeScriptHosts: boolean,
  customExecutables: CustomAiExecutable[] = []
): Promise<{
  entries: RawProcessEntry[];
  allPids: Set<number>;
  tree?: ProcessTree;
}> {
  const entries: RawProcessEntry[] = [];
  const allPids = new Set<number>();
  const tree: ProcessTree = new Map();
  let hasScriptHosts = false;

  const customExeNames = new Set<string>();
  const customSafeRegexParts: string[] = [];
  for (const item of customExecutables) {
    const safeExe = toSafeWindowsExeName(item.executablePath);
    if (safeExe) {
      customExeNames.add(safeExe.toLowerCase());
      customSafeRegexParts.push(safeExe.replace(/\.exe$/i, '').replace(/\./g, '\\.'));
    }
  }

  try {
    const { stdout } = await execFileAsync('tasklist.exe', ['/FO', 'CSV', '/NH'], {
      timeout: 2000,
      maxBuffer: 2 * 1024 * 1024,
    });
    for (const line of stdout.split(/\r?\n/)) {
      const match = line.match(/^"([^"]+)","(\d+)"/);
      if (!match) continue;
      const name = match[1];
      const pid = Number(match[2]);
      allPids.add(pid);

      if (/^(?:claude|codex|hermes|gemini|agy|aider|opencode|ollama)\.exe$/i.test(name)) {
        entries.push({ pid, name, commandLine: name });
        hasScriptHosts = true; // CIM sorgusu komut satırı + başlangıç zamanı için de gerekli
      } else if (
        /^(?:antigravity|chatgpt|copilot|cursor|windsurf|lm\s*studio|gh|node|python|python3|py|uv|uvx|bun|deno)\.exe$/i.test(
          name
        ) ||
        customExeNames.has(name.toLowerCase())
      ) {
        // Masaüstü AI uygulamaları, özel .exe'ler ve script hostları Electron yardımcı süreçlerini (--type=...) ayıklamak için CIM ile doğrulanır
        hasScriptHosts = true;
      }
    }
  } catch {
    // ignore tasklist errors
  }

  if (!includeScriptHosts || !hasScriptHosts) {
    return { entries, allPids };
  }


  try {
    // Tüm süreçlerin pid/ppid/ad ağacı (pencere tespiti için) + yalnızca AI/script süreçleri için komut satırı ve başlangıç zamanı
    const extraRe = customSafeRegexParts.length > 0 ? `|${customSafeRegexParts.join('|')}` : '';
    const psScript =
      `$re='^(claude|codex|hermes|gemini|antigravity|agy|chatgpt|copilot|cursor|windsurf|lm\\s*studio|gh|aider|opencode|ollama|node|python|python3|py|uv|uvx|bun|deno${extraRe})\\.exe$'; ` +
      "Get-CimInstance Win32_Process | ForEach-Object { $ai = $_.Name -match $re; " +
      "[pscustomobject]@{ p=[int]$_.ProcessId; pp=[int]$_.ParentProcessId; n=$_.Name; " +
      "c=$(if($ai){$_.CommandLine}else{$null}); " +
      "s=$(if($ai -and $_.CreationDate){[int64](($_.CreationDate.ToUniversalTime() - [datetime]'1970-01-01').TotalMilliseconds)}else{$null}) } } | ConvertTo-Json -Compress";
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      { timeout: 7000, maxBuffer: 16 * 1024 * 1024 }
    );
    const trimmed = stdout.trim();
    if (trimmed) {
      type Row = { p?: number; pp?: number; n?: string; c?: string | null; s?: number | null };
      const parsed = JSON.parse(trimmed) as Row[] | Row;
      const rows = Array.isArray(parsed) ? parsed : [parsed];
      const byPid = new Map<number, RawProcessEntry>();
      for (const r of rows) {
        if (typeof r.p !== 'number') continue;
        allPids.add(r.p);
        const name = String(r.n ?? '');
        tree.set(r.p, { ppid: typeof r.pp === 'number' ? r.pp : 0, name });
        if (r.c !== null && r.c !== undefined) {
          byPid.set(r.p, {
            pid: r.p,
            ppid: typeof r.pp === 'number' ? r.pp : undefined,
            name,
            commandLine: String(r.c ?? ''),
            startedAt: typeof r.s === 'number' && r.s > 0 ? r.s : undefined,
          });
        }
      }
      // tasklist'te görülüp CIM'de komut satırı gelmeyen AI ikilileri de kalsın
      for (const e of entries) if (!byPid.has(e.pid)) byPid.set(e.pid, { ...e, ppid: tree.get(e.pid)?.ppid });
      return { entries: Array.from(byPid.values()), allPids, tree };
    }
  } catch {
    // fallback cleanly to tasklist results
  }

  return { entries, allPids };
}

async function listUnixProcesses(): Promise<{
  entries: RawProcessEntry[];
  allPids: Set<number>;
  tree?: ProcessTree;
}> {
  const entries: RawProcessEntry[] = [];
  const allPids = new Set<number>();
  const tree: ProcessTree = new Map();
  try {
    const { stdout } = await execFileAsync('ps', ['-eo', 'pid=,ppid=,etimes=,comm=,args='], {
      timeout: 2500,
      maxBuffer: 4 * 1024 * 1024,
    });
    for (const line of stdout.split(/\r?\n/)) {
      const match = line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s*(.*)$/);
      if (!match) continue;
      const pid = Number(match[1]);
      allPids.add(pid);
      entries.push({
        pid,
        ppid: Number(match[2]),
        startedAt: Date.now() - Number(match[3]) * 1000,
        name: match[4],
        commandLine: match[5] ?? '',
      });
      tree.set(pid, { ppid: Number(match[2]), name: match[4].split('/').pop() ?? match[4] });
    }
  } catch {
    // ignore
  }
  return { entries, allPids, tree };
}

/** Terminal pencereleri ve kabuklar: bir AI CLI ancak bunlardan birinin altında çalışıyorsa "açık CMD penceresi" sayılır */
const TERMINAL_HOSTS =
  /^(cmd|powershell|pwsh|bash|zsh|fish|sh|dash|nu|wsl|wslhost|WindowsTerminal|wt|OpenConsole|conhost|alacritty|wezterm-gui|wezterm|Hyper|Tabby|ConEmu|ConEmu64|ConEmuC|ConEmuC64|mintty|Code|Cursor|Windsurf|Antigravity|tmux|screen|sshd|login|gnome-terminal-server|konsole|kitty|iTerm2|Terminal)(\.exe)?$/i;

/** Pencere tespiti: süreç bir terminal/kabuk altında mı ve aynı sağlayıcının başka bir AI sürecinin çocuğu mu? */
export function classifyByAncestry(
  pid: number,
  provider: AgentProvider,
  tree: ProcessTree,
  matchedProvider: Map<number, AgentProvider>,
  desktopHostPids?: Set<number>
): { terminal: string | null; childOfSameAi: boolean } {
  let terminal: string | null = null;
  let childOfSameAi = false;
  let cur = tree.get(pid)?.ppid ?? 0;
  const selfIsDesktopHost = desktopHostPids?.has(pid) ?? false;
  const selfName = tree.get(pid)?.name.toLowerCase() ?? '';
  for (let depth = 0; depth < 12 && cur > 4; depth++) {
    const node = tree.get(cur);
    if (!node) break;
    const ancestorIsDesktopHost = desktopHostPids?.has(cur) ?? false;
    const sameDesktopBinary =
      ancestorIsDesktopHost && selfIsDesktopHost && node.name.toLowerCase() === selfName;
    if (matchedProvider.get(cur) === provider && (!ancestorIsDesktopHost || sameDesktopBinary)) {
      childOfSameAi = true;
    }
    if (!terminal && TERMINAL_HOSTS.test(node.name)) terminal = node.name.replace(/\.exe$/i, '');
    cur = node.ppid;
  }
  return { terminal, childOfSameAi };
}

/**
 * Collapses multi-process standalone desktop/Electron apps (not hosted inside separate
 * CLI terminals) to a single canonical root instance per executable name, keeping the
 * earliest-started process (lowest startedAt, then lowest PID).
 * Terminal-hosted CLI instances (e.g. 3 separate cmd.exe windows running claude.exe)
 * remain distinct 1-per-terminal.
 */
export function collapseStandaloneDesktopProcesses<
  T extends Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'>,
>(items: Array<{ proc: T; standalone: boolean }>): T[] {
  const result: T[] = [];
  const standaloneByKey = new Map<string, T>();

  for (const { proc, standalone } of items) {
    if (!standalone) {
      result.push(proc);
      continue;
    }
    const key =
      proc.label.trim().toLowerCase() ||
      proc.name.replace(/\.exe$/i, '').trim().toLowerCase();
    const existing = standaloneByKey.get(key);
    if (!existing) {
      standaloneByKey.set(key, proc);
      continue;
    }
    const existingStart = existing.startedAt ?? Number.MAX_SAFE_INTEGER;
    const candidateStart = proc.startedAt ?? Number.MAX_SAFE_INTEGER;
    if (candidateStart < existingStart || (candidateStart === existingStart && proc.pid < existing.pid)) {
      standaloneByKey.set(key, proc);
    }
  }

  for (const proc of standaloneByKey.values()) {
    result.push(proc);
  }
  return result;
}

export async function scanRunningAiProcesses(
  includeScriptHosts = true,
  customExecutables: CustomAiExecutable[] = []
): Promise<{
  matches: Array<Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'>>;
  allPids: Set<number>;
  authoritative: boolean;
}> {
  const { entries, allPids, tree } =
    process.platform === 'win32'
      ? await listWindowsProcesses(includeScriptHosts, customExecutables)
      : await listUnixProcesses();
  const authoritative = process.platform !== 'win32' || Boolean(tree && tree.size > 0);

  const rawMatches: Array<{
    matched: Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'>;
    ppid?: number;
    isCustomRegistered: boolean;
  }> = [];

  for (const entry of entries) {
    const combined = `${entry.name} ${entry.commandLine}`.trim();
    const isCustomRegistered = Boolean(
      customExecutables.length > 0 &&
        !SELF_EXCLUDE.test(combined) &&
        !ELECTRON_HELPER_EXCLUDE.test(combined) &&
        matchCustomExecutable(entry.name, entry.commandLine, customExecutables)
    );
    const matched = matchAiProcess(entry, customExecutables);
    if (!matched) continue;
    rawMatches.push({ matched, ppid: entry.ppid, isCustomRegistered });
  }

  const matchedPidProvider = new Map<number, AgentProvider>();
  const desktopHostPids = new Set<number>();
  for (const item of rawMatches) {
    matchedPidProvider.set(item.matched.pid, item.matched.provider);
    if (isDesktopAiExecutable(item.matched.name) || item.isCustomRegistered) {
      desktopHostPids.add(item.matched.pid);
    }
  }

  const candidates: Array<{
    proc: Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'>;
    standalone: boolean;
  }> = [];
  const seenPids = new Set<number>();

  for (const item of rawMatches) {
    if (seenPids.has(item.matched.pid)) continue;
    let standalone = false;
    if (tree && tree.size > 0) {
      const { terminal, childOfSameAi } = classifyByAncestry(
        item.matched.pid,
        item.matched.provider,
        tree,
        matchedPidProvider,
        desktopHostPids
      );
      // Aynı AI'nın alt süreci (ör. claude.exe -> claude.exe veya ChatGPT.exe -> ChatGPT.exe) ayrı pencere değildir
      if (childOfSameAi) continue;
      // Masaüstü AI .exe uygulamaları ve kullanıcının eklediği özel .exe'ler açık terminal gibi ofiste kendi masasında görünür
      const actsAsStandaloneWindow =
        isDesktopAiExecutable(item.matched.name) || item.isCustomRegistered;
      if (terminal === null && actsAsStandaloneWindow) {
        standalone = true;
        item.matched.terminal = item.matched.label;
      } else {
        item.matched.terminal = terminal;
      }
    } else if (item.ppid && matchedPidProvider.get(item.ppid) === item.matched.provider) {
      continue;
    } else if (isDesktopAiExecutable(item.matched.name) || item.isCustomRegistered) {
      standalone = true;
      item.matched.terminal = item.matched.label;
    }
    seenPids.add(item.matched.pid);
    candidates.push({ proc: item.matched, standalone });
  }

  return {
    matches: collapseStandaloneDesktopProcesses(candidates),
    allPids,
    authoritative,
  };
}

export class LiveProcessScanner {
  private tracked = new Map<number, DetectedAiProcess>();
  private timer: NodeJS.Timeout | null = null;
  private scanning = false;
  private tickCount = 0;
  private listeners = new Set<(processes: DetectedAiProcess[]) => void>();
  private customExecutables: CustomAiExecutable[] = [];

  constructor(_store?: TelemetryStore) {
    this.customExecutables = loadCustomExecutables();
  }

  setCustomExecutables(list: CustomAiExecutable[]): void {
    this.customExecutables = list;
  }

  getCustomExecutables(): CustomAiExecutable[] {
    return this.customExecutables;
  }

  onChange(listener: (processes: DetectedAiProcess[]) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getDetectedProcesses(): DetectedAiProcess[] {
    return Array.from(this.tracked.values())
      .filter((p) => p.active)
      .sort((a, b) => a.provider.localeCompare(b.provider));
  }

  start(intervalMs = 2_000): void {
    if (this.timer) return;
    setTimeout(() => {
      void this.scanNow(true);
    }, 1500).unref();

    this.timer = setInterval(() => {
      this.tickCount += 1;
      const doDeep = this.tickCount % 3 === 0;
      void this.scanNow(doDeep);
    }, intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async scanNow(includeScriptHosts = true): Promise<DetectedAiProcess[]> {
    if (this.scanning) return this.getDetectedProcesses();
    this.scanning = true;
    try {
      const { matches, allPids, authoritative } = await scanRunningAiProcesses(
        includeScriptHosts,
        this.customExecutables
      );
      return this.reconcile(matches, Date.now(), allPids, authoritative);
    } finally {
      this.scanning = false;
    }
  }

  /**
   * Tracks ONLY real currently-running AI CLI processes for the live radar badge & Setup modal.
   * Never injects fake Bash tool calls or zombie sessions into real AI telemetry workflows.
   */
  reconcile(
    found: Array<Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'>>,
    now = Date.now(),
    aliveOsPids?: Set<number>,
    authoritative = false
  ): DetectedAiProcess[] {
    const currentPids = new Set<number>();
    let changed = false;

    for (const item of found) {
      currentPids.add(item.pid);
      const existing = this.tracked.get(item.pid);
      if (!existing) {
        changed = true;
        this.tracked.set(item.pid, {
          ...item,
          firstSeenAt: now,
          lastSeenAt: now,
          active: true,
        });
      } else {
        existing.lastSeenAt = now;
        if (item.startedAt && existing.startedAt !== item.startedAt) {
          existing.startedAt = item.startedAt;
          changed = true;
        }
        if (item.terminal !== undefined && existing.terminal !== item.terminal) {
          existing.terminal = item.terminal;
          changed = true;
        }
        if (!existing.active) {
          existing.active = true;
          changed = true;
        }
      }
    }

    for (const [pid, proc] of this.tracked.entries()) {
      const stillAliveInOs = aliveOsPids ? aliveOsPids.has(pid) : false;
      if (!currentPids.has(pid) && (authoritative || !stillAliveInOs)) {
        if (proc.active) changed = true;
        this.tracked.delete(pid);
      }
    }

    const list = this.getDetectedProcesses();
    if (changed) {
      for (const listener of this.listeners) {
        listener(list);
      }
    }
    return list;
  }
}
