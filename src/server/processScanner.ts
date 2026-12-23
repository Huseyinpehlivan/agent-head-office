import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { AgentProvider, DetectedAiProcess } from '../shared/types.js';
import type { TelemetryStore } from './store.js';

const execFileAsync = promisify(execFile);

export interface RawProcessEntry {
  pid: number;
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
  /claude-pulse|claude-mem|hook-relay\.mjs|codex-notify-relay\.mjs|vitest|antigravity/i;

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
  },
  {
    provider: 'hermes',
    label: 'Hermes Agent',
    pattern:
      /(?:^|[\s/\\"'])hermes(?:\.exe|\.cmd|\.ps1|\.py|\.js|_agent|-agent|_cli)?(?:$|[\s/\\"'`])|nousresearch.*hermes/i,
  },
  {
    provider: 'gemini',
    label: 'Gemini CLI',
    pattern:
      /(?:^|[\s/\\"'])gemini(?:\.exe|\.cmd|\.ps1|\.js|\.cjs|\.mjs|-cli)?(?:$|[\s/\\"'`])|@google[/\\]gemini-cli/i,
    exclude: /\.gemini[/\\]antigravity/i,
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
 * Ultra-lightweight Windows process listing:
 * 1. First runs native `tasklist.exe` (~15ms, near-zero CPU, no .NET CLR!) to check if any relevant
 *    CLI hosts (node, python, claude, codex, hermes, gemini, ollama, aider) are even running.
 * 2. Only performs a filtered WMI query (for just those few process names, never all 300 OS processes)
 *    when deepScan is requested.
 */
async function listWindowsProcesses(deepScan: boolean): Promise<RawProcessEntry[]> {
  const fastResults: RawProcessEntry[] = [];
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
      if (/^(?:claude|codex|hermes|gemini|aider|opencode|ollama)\.exe$/i.test(name)) {
        fastResults.push({ pid, name, commandLine: name });
      } else if (/^(?:node|python|python3|bun|deno)\.exe$/i.test(name)) {
        hasScriptHosts = true;
      }
    }
  } catch {
    // ignore tasklist failures
  }

  // Skip heavy PowerShell/WMI unless deepScan is true AND script hosts exist
  if (!deepScan || !hasScriptHosts) {
    return fastResults;
  }

  try {
    // Filtered WMI query: only inspects node/python/bun processes instead of all 300 Windows processes!
    const psScript =
      "Get-CimInstance Win32_Process -Filter \"Name='node.exe' OR Name='python.exe' OR Name='python3.exe' OR Name='bun.exe'\" | Select-Object ProcessId,Name,CommandLine | ConvertTo-Json -Compress";
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      { timeout: 3000, maxBuffer: 2 * 1024 * 1024 }
    );
    const trimmed = stdout.trim();
    if (trimmed) {
      const parsed = JSON.parse(trimmed) as
        | Array<{ ProcessId?: number; Name?: string; CommandLine?: string }>
        | { ProcessId?: number; Name?: string; CommandLine?: string };
      const rows = Array.isArray(parsed) ? parsed : [parsed];
      for (const r of rows) {
        if (typeof r.ProcessId === 'number') {
          fastResults.push({
            pid: r.ProcessId,
            name: String(r.Name ?? ''),
            commandLine: String(r.CommandLine ?? ''),
          });
        }
      }
    }
  } catch {
    // Silent fallback to fastResults
  }

  return fastResults;
}

async function listUnixProcesses(): Promise<RawProcessEntry[]> {
  try {
    const { stdout } = await execFileAsync('ps', ['-eo', 'pid=,comm=,args='], {
      timeout: 2500,
      maxBuffer: 4 * 1024 * 1024,
    });
    const results: RawProcessEntry[] = [];
    for (const line of stdout.split(/\r?\n/)) {
      const match = line.trim().match(/^(\d+)\s+(\S+)\s*(.*)$/);
      if (!match) continue;
      results.push({
        pid: Number(match[1]),
        name: match[2],
        commandLine: match[3] ?? '',
      });
    }
    return results;
  } catch {
    return [];
  }
}

export async function scanRunningAiProcesses(
  deepScan = true
): Promise<Array<Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'>>> {
  const entries =
    process.platform === 'win32'
      ? await listWindowsProcesses(deepScan)
      : await listUnixProcesses();

  const matches: Array<Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'>> = [];
  const seenKeys = new Set<string>();

  for (const entry of entries) {
    const matched = matchAiProcess(entry);
    if (!matched) continue;
    const dedupeKey = `${matched.provider}:${matched.pid}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    matches.push(matched);
  }

  return matches;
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

  /**
   * Gentle background polling (default 15s) to keep Windows CPU usage near 0%.
   * Users can also trigger an instant deep scan anytime via the "CMD AI Tara" button.
   */
  start(intervalMs = 15_000): void {
    if (this.timer) return;
    // Delay initial scan slightly so server boot stays instant
    setTimeout(() => {
      void this.scanNow(true);
    }, 2000).unref();

    this.timer = setInterval(() => {
      this.tickCount += 1;
      // Fast native tasklist every 15s; filtered deep command-line scan every 30s
      const doDeep = this.tickCount % 2 === 0;
      void this.scanNow(doDeep);
    }, intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async scanNow(deepScan = true): Promise<DetectedAiProcess[]> {
    if (this.scanning) return this.getDetectedProcesses();
    this.scanning = true;
    try {
      const found = await scanRunningAiProcesses(deepScan);
      return this.reconcile(found);
    } finally {
      this.scanning = false;
    }
  }

  reconcile(
    found: Array<Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'>>,
    now = Date.now()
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

    for (const [pid, proc] of this.tracked.entries()) {
      if (proc.active && !currentPids.has(pid)) {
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
