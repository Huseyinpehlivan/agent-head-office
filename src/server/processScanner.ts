import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { AgentProvider, DetectedAiProcess } from '../shared/types.js';
import type { TelemetryStore } from './store.js';

const execFileAsync = promisify(execFile);

export interface RawProcessEntry {
  pid: number;
  ppid?: number;
  name: string;
  commandLine: string;
}

interface AiSignature {
  provider: AgentProvider;
  label: string;
  pattern: RegExp;
  exclude?: RegExp;
}

const SELF_EXCLUDE =
  /claude-pulse|claude-mem|hook-relay\.mjs|codex-notify-relay\.mjs|vitest|antigravity|crashpad|applauncher|sandbox-service|__hermes_snap_tmp|chrome\.exe|msedge\.exe|firefox\.exe/i;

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
    provider: 'hermes',
    label: 'Hermes Agent',
    pattern:
      /(?:^|[\s/\\"'])hermes(?:\.exe|\.cmd|\.ps1|\.py|\.js|_agent|-agent|_cli)?(?:$|[\s/\\"'`])|nousresearch.*hermes/i,
    exclude: /__hermes_snap_tmp|__hermes_pipe/i,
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
  entry: RawProcessEntry
): Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'> | null {
  if (!entry.pid || entry.pid === process.pid) return null;
  const combined = `${entry.name} ${entry.commandLine}`.trim();
  if (!combined || SELF_EXCLUDE.test(combined)) return null;

  for (const sig of AI_SIGNATURES) {
    if (sig.exclude && sig.exclude.test(combined)) continue;
    if (sig.pattern.test(combined)) {
      return {
        pid: entry.pid,
        name: entry.name,
        provider: sig.provider,
        label: sig.label,
        commandLine: entry.commandLine.trim().slice(0, 260) || entry.name,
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
async function listWindowsProcesses(includeScriptHosts: boolean): Promise<{
  entries: RawProcessEntry[];
  allPids: Set<number>;
}> {
  const entries: RawProcessEntry[] = [];
  const allPids = new Set<number>();
  let hasScriptHosts = false;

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

      if (/^(?:claude|codex|hermes|gemini|aider|opencode|ollama)\.exe$/i.test(name)) {
        entries.push({ pid, name, commandLine: name });
      } else if (/^(?:node|python|python3|py|uv|uvx|bun|deno)\.exe$/i.test(name)) {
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
    const psScript =
      "Get-CimInstance Win32_Process -Filter \"Name='claude.exe' OR Name='codex.exe' OR Name='hermes.exe' OR Name='gemini.exe' OR Name='node.exe' OR Name='python.exe' OR Name='python3.exe' OR Name='py.exe' OR Name='uv.exe' OR Name='bun.exe'\" | Select-Object ProcessId,ParentProcessId,Name,CommandLine | ConvertTo-Json -Compress";
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      { timeout: 3500, maxBuffer: 4 * 1024 * 1024 }
    );
    const trimmed = stdout.trim();
    if (trimmed) {
      const parsed = JSON.parse(trimmed) as
        | Array<{ ProcessId?: number; ParentProcessId?: number; Name?: string; CommandLine?: string }>
        | { ProcessId?: number; ParentProcessId?: number; Name?: string; CommandLine?: string };
      const rows = Array.isArray(parsed) ? parsed : [parsed];

      // Replace tasklist stubs with richer CommandLine + ParentProcessId rows
      const byPid = new Map<number, RawProcessEntry>();
      for (const e of entries) byPid.set(e.pid, e);

      for (const r of rows) {
        if (typeof r.ProcessId === 'number') {
          allPids.add(r.ProcessId);
          byPid.set(r.ProcessId, {
            pid: r.ProcessId,
            ppid: typeof r.ParentProcessId === 'number' ? r.ParentProcessId : undefined,
            name: String(r.Name ?? ''),
            commandLine: String(r.CommandLine ?? ''),
          });
        }
      }
      return { entries: Array.from(byPid.values()), allPids };
    }
  } catch {
    // fallback cleanly to tasklist results
  }

  return { entries, allPids };
}

async function listUnixProcesses(): Promise<{
  entries: RawProcessEntry[];
  allPids: Set<number>;
}> {
  const entries: RawProcessEntry[] = [];
  const allPids = new Set<number>();
  try {
    const { stdout } = await execFileAsync('ps', ['-eo', 'pid=,ppid=,comm=,args='], {
      timeout: 2500,
      maxBuffer: 4 * 1024 * 1024,
    });
    for (const line of stdout.split(/\r?\n/)) {
      const match = line.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s*(.*)$/);
      if (!match) continue;
      const pid = Number(match[1]);
      allPids.add(pid);
      entries.push({
        pid,
        ppid: Number(match[2]),
        name: match[3],
        commandLine: match[4] ?? '',
      });
    }
  } catch {
    // ignore
  }
  return { entries, allPids };
}

export async function scanRunningAiProcesses(includeScriptHosts = true): Promise<{
  matches: Array<Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'>>;
  allPids: Set<number>;
}> {
  const { entries, allPids } =
    process.platform === 'win32'
      ? await listWindowsProcesses(includeScriptHosts)
      : await listUnixProcesses();

  const rawMatches: Array<{
    matched: Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'>;
    ppid?: number;
  }> = [];

  for (const entry of entries) {
    const matched = matchAiProcess(entry);
    if (!matched) continue;
    rawMatches.push({ matched, ppid: entry.ppid });
  }

  // Deduplicate child helper processes spawned by an already-matched parent of the same provider
  // (e.g. hermes.exe -> python.exe -I hermes.exe, or claude.exe -> node.exe hook)
  const matchedPidProvider = new Map<number, AgentProvider>();
  for (const item of rawMatches) {
    matchedPidProvider.set(item.matched.pid, item.matched.provider);
  }

  const deduped: Array<Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'>> = [];
  const seenPids = new Set<number>();

  for (const item of rawMatches) {
    if (seenPids.has(item.matched.pid)) continue;
    if (item.ppid && matchedPidProvider.get(item.ppid) === item.matched.provider) {
      // Skip child wrapper process of an already-tracked AI CLI parent
      continue;
    }
    seenPids.add(item.matched.pid);
    deduped.push(item.matched);
  }

  return { matches: deduped, allPids };
}

const LIVE_PC_SESSION_ID = 'pc-live-cmd';

export class LiveProcessScanner {
  private tracked = new Map<number, DetectedAiProcess>();
  private timer: NodeJS.Timeout | null = null;
  private scanning = false;
  private tickCount = 0;
  private listeners = new Set<(processes: DetectedAiProcess[]) => void>();

  constructor(private store: TelemetryStore) {}

  onChange(listener: (processes: DetectedAiProcess[]) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getDetectedProcesses(): DetectedAiProcess[] {
    return Array.from(this.tracked.values()).sort((a, b) => Number(b.active) - Number(a.active));
  }

  start(intervalMs = 10_000): void {
    if (this.timer) return;
    setTimeout(() => {
      void this.scanNow(true);
    }, 1500).unref();

    this.timer = setInterval(() => {
      this.tickCount += 1;
      // Fast native tasklist every 10s (catches claude.exe, codex.exe, hermes.exe + checks alive PIDs);
      // deep script-host scan every 30s — NEVER prematurely drops alive script-host PIDs!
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
      const { matches, allPids } = await scanRunningAiProcesses(includeScriptHosts);
      return this.reconcile(matches, Date.now(), allPids);
    } finally {
      this.scanning = false;
    }
  }

  reconcile(
    found: Array<Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'>>,
    now = Date.now(),
    aliveOsPids?: Set<number>
  ): DetectedAiProcess[] {
    const currentPids = new Set<number>();
    let changed = false;

    for (const item of found) {
      currentPids.add(item.pid);
      const existing = this.tracked.get(item.pid);

      if (!existing) {
        changed = true;
        const proc: DetectedAiProcess = {
          ...item,
          firstSeenAt: now,
          lastSeenAt: now,
          active: true,
        };
        this.tracked.set(item.pid, proc);

        const agentId = `${LIVE_PC_SESSION_ID}:${item.provider}-${item.pid}`;
        const toolId = `${agentId}:live-cmd`;

        if (!this.store.getSession(LIVE_PC_SESSION_ID)) {
          this.store.ingest({
            sessionId: LIVE_PC_SESSION_ID,
            eventName: 'SessionStart',
            source: 'process',
            provider: 'claude',
            projectName: 'PC Canlı CMD Ofisi',
            timestamp: now,
          });
        }

        this.store.ingest({
          sessionId: LIVE_PC_SESSION_ID,
          eventName: 'SubagentStart',
          source: 'process',
          provider: item.provider,
          projectName: 'PC Canlı CMD Ofisi',
          agentId,
          agentName: `${item.label} #${item.pid}`,
          agentType: 'cmd-process',
          prompt: item.commandLine,
          timestamp: now,
        });

        this.store.ingest({
          sessionId: LIVE_PC_SESSION_ID,
          eventName: 'PreToolUse',
          source: 'process',
          provider: item.provider,
          projectName: 'PC Canlı CMD Ofisi',
          agentId,
          toolUseId: toolId,
          toolName: 'Bash',
          toolInput: { command: item.commandLine, pid: item.pid },
          timestamp: now,
        });
      } else {
        existing.lastSeenAt = now;
        if (!existing.active) {
          existing.active = true;
          changed = true;
        }
      }
    }

    // Only mark a tracked process completed if its PID is actually GONE from the OS!
    // (Prevents non-deep ticks from ever falsely completing an alive python/node AI agent!)
    for (const [pid, proc] of this.tracked.entries()) {
      const stillAliveInOs = aliveOsPids ? aliveOsPids.has(pid) : false;
      if (proc.active && !currentPids.has(pid) && !stillAliveInOs) {
        proc.active = false;
        changed = true;
        const agentId = `${LIVE_PC_SESSION_ID}:${proc.provider}-${pid}`;
        const toolId = `${agentId}:live-cmd`;

        this.store.ingest({
          sessionId: LIVE_PC_SESSION_ID,
          eventName: 'PostToolUse',
          source: 'process',
          provider: proc.provider,
          agentId,
          toolUseId: toolId,
          toolName: 'Bash',
          toolOutput: `Process PID ${pid} (${proc.label}) finished.`,
          timestamp: now,
        });

        this.store.ingest({
          sessionId: LIVE_PC_SESSION_ID,
          eventName: 'SubagentStop',
          source: 'process',
          provider: proc.provider,
          agentId,
          message: `${proc.label} (PID ${pid}) tamamlandı.`,
          timestamp: now,
        });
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
