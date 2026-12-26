import type { DetectedAiProcess, SessionState } from '../../shared/types';

/**
 * Determines whether a detected AI process (terminal CLI, standalone desktop AI .exe,
 * or user-registered custom .exe) should appear as a seated office Team Manager.
 */
export function isOfficeProcess(process: DetectedAiProcess): boolean {
  return (
    process.active &&
    typeof process.terminal === 'string' &&
    process.terminal.trim().length > 0 &&
    !/--(output|input)-format\s+stream-json/i.test(process.commandLine)
  );
}

export function findDetectedProcessForCommand(
  command: string,
  processes: DetectedAiProcess[]
): DetectedAiProcess | undefined {
  if (command.trim().toLowerCase() !== 'hermes') return undefined;
  return processes
    .filter((process) => process.active && process.provider === 'hermes')
    .sort((a, b) => b.lastSeenAt - a.lastSeenAt)[0];
}

export function findSessionForProcess(
  process: DetectedAiProcess,
  sessions: SessionState[],
  now: number,
  excludedIds: Set<string> = new Set()
): SessionState | undefined {
  const openedAt = process.startedAt ?? process.firstSeenAt;
  const candidates = sessions
    .filter(
      (session) =>
        session.provider === process.provider &&
        session.source !== 'simulator' &&
        !excludedIds.has(session.id) &&
        session.updatedAt >= openedAt - 60_000 &&
        now - session.updatedAt < 6 * 60 * 60 * 1000
    );
  const commandLine = process.commandLine.replaceAll('/', '\\').toLowerCase();
  const cwdMatches = candidates.filter((session) => {
    const cwd = session.cwd?.replaceAll('/', '\\').replace(/[\\]+$/, '').toLowerCase();
    if (!cwd) return false;
    const position = commandLine.indexOf(cwd);
    if (position < 0) return false;
    const before = commandLine[position - 1];
    const after = commandLine[position + cwd.length];
    return (
      (position === 0 || (before !== undefined && /[\s"'=]/.test(before))) &&
      (after === undefined || /[\\\s"'=]/.test(after))
    );
  });
  if (cwdMatches.length === 1) return cwdMatches[0];

  const processStartedAt = process.startedAt;
  if (processStartedAt === undefined) return undefined;

  const timeMatches = candidates.filter(
    (session) => Math.abs(session.startedAt - processStartedAt) <= 30_000
  );
  return timeMatches.length === 1 ? timeMatches[0] : undefined;
}
