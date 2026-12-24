import { describe, expect, it } from 'vitest';
import { LiveProcessScanner, matchAiProcess } from '../src/server/processScanner';

describe('CMD süreçleri: açılış sırası (müdür numarası)', () => {
  it('matchAiProcess işletim sistemi başlangıç zamanını taşır', () => {
    const m = matchAiProcess({ pid: 4242, name: 'hermes.exe', commandLine: 'hermes', startedAt: 1_000 });
    expect(m?.provider).toBe('hermes');
    expect(m?.startedAt).toBe(1_000);
  });

  it('reconcile, sonradan gelen başlangıç zamanını mevcut kayda işler', () => {
    const sc = new LiveProcessScanner();
    sc.reconcile([{ pid: 1, name: 'claude.exe', provider: 'claude', label: 'Claude Code', commandLine: 'claude.exe' }], 10);
    const list = sc.reconcile(
      [{ pid: 1, name: 'claude.exe', provider: 'claude', label: 'Claude Code', commandLine: 'claude.exe', startedAt: 5 }],
      20
    );
    expect(list[0].startedAt).toBe(5);
    expect(list[0].firstSeenAt).toBe(10);
  });

  it('önce açılan süreç önce sıralanır', () => {
    const procs = [
      { label: 'Claude Code', startedAt: 2_000, firstSeenAt: 100 },
      { label: 'Hermes Agent', startedAt: 1_000, firstSeenAt: 100 },
    ];
    const order = [...procs].sort((a, b) => (a.startedAt ?? a.firstSeenAt) - (b.startedAt ?? b.firstSeenAt));
    expect(order.map((p) => p.label)).toEqual(['Hermes Agent', 'Claude Code']);
  });
});
