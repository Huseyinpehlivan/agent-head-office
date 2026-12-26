import { describe, expect, it } from 'vitest';
import type { DetectedAiProcess, SessionState } from '../src/shared/types';
import {
  findDetectedProcessForCommand,
  findSessionForProcess,
  isOfficeProcess,
} from '../src/client/utils/processSessions';

const process = (startedAt: number, commandLine: string): DetectedAiProcess => ({
  pid: 42,
  name: 'claude.exe',
  provider: 'claude',
  label: 'Claude Code',
  commandLine,
  firstSeenAt: startedAt,
  lastSeenAt: startedAt + 1_000,
  active: true,
  terminal: 'cmd',
  startedAt,
});

const session = (
  id: string,
  cwd: string,
  startedAt: number,
  updatedAt: number
): SessionState => ({
  id,
  projectName: id,
  cwd,
  source: 'hook',
  provider: 'claude',
  status: 'running',
  startedAt,
  updatedAt,
  contextTokens: 0,
  prompts: [],
  agents: {},
  tools: {},
  events: [],
});

describe('process to session matching', () => {
  it('routes an exact hermes command to the most recently detected active Hermes process', () => {
    const older: DetectedAiProcess = {
      ...process(1_000, 'hermes'),
      pid: 11,
      provider: 'hermes',
      label: 'Hermes',
      lastSeenAt: 3_000,
    };
    const newest = {
      ...older,
      pid: 12,
      lastSeenAt: 4_000,
    };

    expect(findDetectedProcessForCommand(' Hermes ', [older, newest])).toBe(newest);
    expect(findDetectedProcessForCommand('hermes --help', [older, newest])).toBeUndefined();
  });

  it('does not route the Hermes shortcut to an inactive process', () => {
    const inactive: DetectedAiProcess = {
      ...process(1_000, 'hermes'),
      provider: 'hermes',
      active: false,
    };

    expect(findDetectedProcessForCommand('hermes', [inactive])).toBeUndefined();
  });

  it('uses an exact working-directory match when same-provider sessions overlap', () => {
    const selected = session('selected', String.raw`C:\workspace\beta`, 100_000, 1_900_000);
    const other = session('other', String.raw`C:\workspace\alpha`, 200_000, 1_800_000);

    expect(
      findSessionForProcess(
        process(1_000_000, String.raw`claude --cwd "C:\workspace\beta"`),
        [other, selected],
        2_000_000
      )
    ).toBe(selected);
  });

  it('does not guess when multiple recent sessions lack a strong process match', () => {
    const first = session('first', String.raw`C:\workspace\alpha`, 100_000, 1_900_000);
    const second = session('second', String.raw`C:\workspace\beta`, 200_000, 1_800_000);

    expect(
      findSessionForProcess(process(1_000_000, 'claude --model opus'), [first, second], 2_000_000)
    ).toBeUndefined();
  });

  it('only uses a narrow timestamp match when the operating system supplied the process start time', () => {
    const recent = session('recent', String.raw`C:\workspace\alpha`, 1_020_000, 1_025_000);
    const processWithoutStartTime = { ...process(1_000_000, 'hermes'), startedAt: undefined };

    expect(findSessionForProcess(process(1_000_000, 'hermes'), [recent], 1_025_000)).toBe(recent);
    expect(findSessionForProcess(processWithoutStartTime, [recent], 1_025_000)).toBeUndefined();
    expect(
      findSessionForProcess(
        process(1_000_000, 'hermes'),
        [session('too-late', String.raw`C:\workspace\alpha`, 1_040_000, 1_045_000)],
        1_045_000
      )
    ).toBeUndefined();
  });

  it('does not treat a path prefix as a working-directory match', () => {
    const candidate = session('alpha', String.raw`C:\workspace\alpha`, 100_000, 1_900_000);

    expect(
      findSessionForProcess(
        process(1_000_000, String.raw`claude --cwd "C:\workspace\alpha-tools"`),
        [candidate],
        2_000_000
      )
    ).toBeUndefined();
  });

  it('treats active desktop AI .exe and user-registered custom .exe processes as office terminals', () => {
    const customExe: DetectedAiProcess = {
      ...process(1_000, '"D:\\AI\\goose.exe"'),
      pid: 201,
      name: 'goose.exe',
      provider: 'custom',
      label: 'Goose Agent',
      terminal: 'Goose Agent',
    };
    const chatgptExe: DetectedAiProcess = {
      ...process(2_000, '"C:\\Apps\\ChatGPT.exe"'),
      pid: 202,
      name: 'ChatGPT.exe',
      provider: 'codex',
      label: 'ChatGPT',
      terminal: 'ChatGPT',
    };
    const backgroundChild: DetectedAiProcess = {
      ...process(3_000, 'codex.exe'),
      pid: 203,
      name: 'codex.exe',
      provider: 'codex',
      label: 'OpenAI Codex',
      terminal: null,
    };
    const streamWorker: DetectedAiProcess = {
      ...process(4_000, 'claude --output-format stream-json'),
      pid: 204,
      terminal: 'cmd',
    };

    expect(isOfficeProcess(customExe)).toBe(true);
    expect(isOfficeProcess(chatgptExe)).toBe(true);
    expect(isOfficeProcess(backgroundChild)).toBe(false);
    expect(isOfficeProcess(streamWorker)).toBe(false);
  });
});
