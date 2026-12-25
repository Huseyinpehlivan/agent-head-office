import { describe, expect, it } from 'vitest';
import { TerminalManager } from '../src/server/terminalManager';

describe('TerminalManager', () => {
  const windowsTest = process.platform === 'win32' ? it : it.skip;

  windowsTest('runs shell input through an interactive pseudo-terminal', async () => {
    const manager = new TerminalManager();
    const terminal = manager.create('cmd');

    try {
      const output = await new Promise<string>((resolve, reject) => {
        let text = '';
        let subscription: { dispose: () => void } | undefined;
        const timeout = setTimeout(() => {
          subscription?.dispose();
          reject(new Error(`Timed out waiting for PTY output: ${text}`));
        }, 8_000);

        subscription = terminal.proc.onData((chunk) => {
          text += chunk;
          if (text.includes('PTY_INTERACTIVE_OK')) {
            clearTimeout(timeout);
            subscription?.dispose();
            resolve(text);
          }
        });

        if (!manager.write(terminal.id, 'echo PTY_INTERACTIVE_OK\r')) {
          clearTimeout(timeout);
          subscription?.dispose();
          reject(new Error('Terminal rejected shell input'));
        }
      });

      expect(output).toContain('PTY_INTERACTIVE_OK');
    } finally {
      manager.kill(terminal.id);
    }
  });
});
