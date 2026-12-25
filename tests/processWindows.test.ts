import { describe, expect, it } from 'vitest';
import { classifyByAncestry, type ProcessTree } from '../src/server/processScanner';
import type { AgentProvider } from '../src/shared/types';

// Gerçek makinede görülen zincirler
const tree: ProcessTree = new Map([
  [54584, { ppid: 43500, name: 'codex.exe' }],
  [43500, { ppid: 51404, name: 'ChatGPT.exe' }],
  [51404, { ppid: 43040, name: 'ChatGPT.exe' }],
  [43040, { ppid: 2628, name: 'sihost.exe' }],
  [9796, { ppid: 34772, name: 'hermes.exe' }],
  [34772, { ppid: 1000, name: 'cmd.exe' }],
  [63276, { ppid: 36396, name: 'claude.exe' }],
  [36396, { ppid: 1000, name: 'cmd.exe' }],
  [41272, { ppid: 63276, name: 'claude.exe' }],
  [1000, { ppid: 900, name: 'explorer.exe' }],
]);
const matched = new Map<number, AgentProvider>([
  [54584, 'codex'],
  [9796, 'hermes'],
  [63276, 'claude'],
  [41272, 'claude'],
]);

describe('CMD penceresi tespiti (süreç ağacı)', () => {
  it('cmd.exe altında açılan Hermes ve Claude terminal penceresidir', () => {
    expect(classifyByAncestry(9796, 'hermes', tree, matched)).toEqual({ terminal: 'cmd', childOfSameAi: false });
    expect(classifyByAncestry(63276, 'claude', tree, matched)).toEqual({ terminal: 'cmd', childOfSameAi: false });
  });

  it('ChatGPT masaüstü uygulamasının codex arka plan süreci pencere değildir', () => {
    expect(classifyByAncestry(54584, 'codex', tree, matched).terminal).toBeNull();
  });

  it('claude.exe içinden açılan claude.exe alt süreçtir, ayrı müdür olmaz', () => {
    expect(classifyByAncestry(41272, 'claude', tree, matched).childOfSameAi).toBe(true);
  });
});
