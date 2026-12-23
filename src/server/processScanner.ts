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

export function matchAiProcess(entry: RawProcessEntry): Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'> | null {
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

async function listWindowsProcesses(): Promise<RawProcessEntry[]> {
  // Tier 1: PowerShell CIM Win32_Process (returns full CommandLine for CMD, Node, Python, etc.)
  try {
    const psScript =
      'Get-CimInstance Win32_Process | Select-Object ProcessId,Name,CommandLine | ConvertTo-Json -Compress';
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      { timeout: 4000, maxBuffer: 8 * 1024 * 1024 }
    );
    const trimmed = stdout.trim();
    if (trimmed) {
      const parsed = JSON.parse(trimmed) as
        | Array<{ ProcessId?: number; Name?: string; CommandLine?: string }>
        | { ProcessId?: number; Name?: string; CommandLine?: string };
      const rows = Array.isArray(parsed) ? parsed : [parsed];
      return rows
        .filter((r) => typeof r.ProcessId === 'number')
        .map((r) => ({
          pid: r.ProcessId as number,
          name: String(r.Name ?? ''),
          commandLine: String(r.CommandLine ?? ''),
        }));
    }
  } catch {
    // Fall through to Tier 2
  }

  // Tier 2: PowerShell Get-Process (catches exe name & CMD/Terminal MainWindowTitle)
  try {
    const psFallback =
      'Get-Process | Select-Object Id,ProcessName,MainWindowTitle | ConvertTo-Json -Compress';
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psFallback],
      { timeout: 3500, maxBuffer: 4 * 1024 * 1024 }
    );
    const trimmed = stdout.trim();
    if (trimmed) {
      const parsed = JSON.parse(trimmed) as
        | Array<{ Id?: number; ProcessName?: string; MainWindowTitle?: string }>
        | { Id?: number; ProcessName?: string; MainWindowTitle?: string };
      const rows = Array.isArray(parsed) ? parsed : [parsed];
      return rows
        .filter((r) => typeof r.Id === 'number')
        .map((r) => ({
          pid: r.Id as number,
          name: String(r.ProcessName ?? ''),
          commandLine: String(r.MainWindowTitle ?? ''),
        }));
    }
  } catch {
    // ignore
  }

  return [];
}

async function listUnixProcesses(): Promise<RawProcessEntry[]> {
  try {
    const { stdout } = await execFileAsync('ps', ['-eo', 'pid=,comm=,args='], {
      timeout: 3000,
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

export async function scanRunningAiProcesses(): Promise<
  Array<Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'>>
> {
  const entries =
    process.platform === 'win32' ? await listWindowsProcesses() : await listUnixProcesses();

  const matches: Array<Omit<DetectedAiProcess, 'firstSeenAt' | 'lastSeenAt' | 'active'>> = [];
  const seenKeys = new Set<string>();

  for (const entry of entries) {
    const matched = matchAiProcess(entry);
    if (!matched) continue;
    // Deduplicate wrapper cmd.exe + child node.exe if identical provider & command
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
  private listeners = new Set<(processes: DetectedAiProcess[]) => void>();

  constructor(private store: TelemetryStore) {}

  onChange(listener: (processes: DetectedAiProcess[]) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getDetectedProcesses(): DetectedAiProcess[] {
    return Array.from(this.tracked.values()).sort((a, b) => Number(b.active) - Number(a.active));
  }

  start(intervalMs = 3500): void {
    if (this.timer) return;
    void this.scanNow();
    this.timer = setInterval(() => {
      void this.scanNow();
    }, intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async scanNow(): Promise<DetectedAiProcess[]> {
    if (this.scanning) return this.getDetectedProcesses();
    this.scanning = true;
    try {
      const found = await scanRunningAiProcesses();
      return this.reconcile(found);
    } finally {
      this.scanning = false;
    }
  }

  /**
   * Reconciles discovered running AI processes with the live 3D Office session.
   * Exposed as public for deterministic unit testing.
   */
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

    // Mark disappeared processes as completed (so their 3D character celebrates & walks to Coffee Corner!)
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
