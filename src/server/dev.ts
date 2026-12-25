import { spawn } from 'node:child_process';
import { startServer } from './index.js';

const port = Number(process.env.PORT ?? 1453);
const { close } = startServer(port);

const isWindows = process.platform === 'win32';
const viteBin = isWindows ? 'npx.cmd' : 'npx';
const viteProc = spawn(viteBin, ['vite', '--host', '127.0.0.1'], {
  stdio: 'inherit',
  shell: isWindows,
});

const shutdown = async () => {
  viteProc.kill();
  await close();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
viteProc.on('exit', async (code) => {
  await close();
  process.exit(code ?? 0);
});
