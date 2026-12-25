import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  addCustomExecutable,
  loadCustomExecutables,
  matchCustomExecutable,
  removeCustomExecutable,
  toSafeWindowsExeName,
} from '../src/server/customExecutables.js';
import { matchAiProcess } from '../src/server/processScanner.js';

describe('Custom AI Executable Registry & Matching', () => {
  it('persists, reloads, deduplicates, and removes custom .exe entries in ~/.claude-pulse', () => {
    const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-head-office-exe-'));
    try {
      const dummyExe = path.join(tmpHome, 'goose.exe');
      fs.writeFileSync(dummyExe, 'mock');

      const added = addCustomExecutable(
        { label: 'Goose AI', executablePath: dummyExe, provider: 'custom' },
        tmpHome
      );
      expect(added.executable.label).toBe('Goose AI');
      expect(added.executable.exists).toBe(true);
      expect(added.list).toHaveLength(1);

      // Re-adding the same path updates rather than duplicating
      const updated = addCustomExecutable(
        { label: 'Goose Pro', executablePath: dummyExe, provider: 'gemini' },
        tmpHome
      );
      expect(updated.list).toHaveLength(1);
      expect(updated.executable.label).toBe('Goose Pro');
      expect(updated.executable.provider).toBe('gemini');

      const loaded = loadCustomExecutables(tmpHome);
      expect(loaded).toHaveLength(1);
      expect(loaded[0].label).toBe('Goose Pro');

      const removed = removeCustomExecutable(loaded[0].id, tmpHome);
      expect(removed.removed).toBe(true);
      expect(removed.list).toHaveLength(0);
    } finally {
      fs.rmSync(tmpHome, { recursive: true, force: true });
    }
  });

  it('matches running processes by exact full path or bare filename (case-insensitive)', () => {
    const list = [
      {
        id: 'exe-1',
        label: 'Goose Agent',
        executablePath: 'D:\\AI\\Tools\\goose.exe',
        provider: 'custom' as const,
        addedAt: 1000,
      },
      {
        id: 'exe-2',
        label: 'Qwen Code',
        executablePath: 'qwen-code.exe',
        provider: 'custom' as const,
        addedAt: 1000,
      },
    ];

    // Full path match via matchAiProcess
    const fullMatch = matchAiProcess(
      { pid: 4001, name: 'goose.exe', commandLine: '"D:\\AI\\Tools\\goose.exe" --session dev' },
      list
    );
    expect(fullMatch?.label).toBe('Goose Agent');
    expect(fullMatch?.provider).toBe('custom');

    // Different directory with same name should NOT match when user pinned full path
    const wrongFolder = matchCustomExecutable(
      'goose.exe',
      '"C:\\Other\\goose.exe" --run',
      list
    );
    expect(wrongFolder).toBeNull();

    // Bare executable filename match
    const bareMatch = matchAiProcess(
      { pid: 4002, name: 'qwen-code.exe', commandLine: 'qwen-code.exe --workspace .' },
      list
    );
    expect(bareMatch?.label).toBe('Qwen Code');
  });

  it('rejects shell metacharacters in toSafeWindowsExeName to prevent command injection', () => {
    expect(toSafeWindowsExeName('D:\\AI\\my-agent_v2.exe')).toBe('my-agent_v2.exe');
    expect(toSafeWindowsExeName('/usr/local/bin/goose')).toBe('goose.exe');
    expect(toSafeWindowsExeName('evil;calc.exe')).toBeNull();
    expect(toSafeWindowsExeName('$(whoami).exe')).toBeNull();
    expect(toSafeWindowsExeName('bad"quote.exe')).toBeNull();
  });

  it('rejects paths containing newlines or null bytes', () => {
    const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-head-office-bad-'));
    try {
      expect(() =>
        addCustomExecutable({ executablePath: 'C:\\AI\\a.exe\nwhoami' }, tmpHome)
      ).toThrow();
      expect(() =>
        addCustomExecutable({ executablePath: 'C:\\AI\\a.exe\0' }, tmpHome)
      ).toThrow();
    } finally {
      fs.rmSync(tmpHome, { recursive: true, force: true });
    }
  });
});
