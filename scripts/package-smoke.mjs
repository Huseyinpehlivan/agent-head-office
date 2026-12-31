#!/usr/bin/env node
/**
 * Isolated npm package & CLI smoke test.
 * Packs the project tarball via `npm pack` (running `prepack`), verifies archive
 * contents, extracts into an isolated temp directory, and validates CLI commands
 * (`--version`, `--help`, and `start` -> `/api/health` + `/` static HTML).
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));

const REQUIRED_ARCHIVE_ENTRIES = [
  'package/package.json',
  'package/bin/agent-head-office.mjs',
  'package/dist/client/index.html',
  'package/dist/server/server/index.js',
  'package/README.md',
  'package/LICENSE',
];

const FORBIDDEN_ARCHIVE_PATTERNS = [
  /^package\/\.env($|\.(?!example$))/i,
  /^package\/src\//,
  /^package\/tests\//,
  /^package\/scripts\/(package-smoke|security-check)\.mjs$/,
  /\.(bak|db|db-wal|db-shm|sqlite|sqlite3|jsonl|pem|key)$/i,
];

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close(() => reject(new Error('Failed to allocate ephemeral port')));
        return;
      }
      const { port } = addr;
      srv.close(() => resolve(port));
    });
  });
}

function runNpmPack(packDir) {
  const npmCacheDir = path.join(packDir, 'npm-cache');
  fs.mkdirSync(npmCacheDir, { recursive: true });
  const env = { ...process.env, npm_config_cache: npmCacheDir };

  if (process.env.npm_execpath && fs.existsSync(process.env.npm_execpath)) {
    execFileSync(process.execPath, [process.env.npm_execpath, 'pack', '--pack-destination', packDir], {
      cwd: repoRoot,
      env,
      stdio: 'pipe',
      encoding: 'utf8',
    });
  } else {
    execFileSync('npm', ['pack', '--pack-destination', packDir], {
      cwd: repoRoot,
      env,
      shell: process.platform === 'win32',
      stdio: 'pipe',
      encoding: 'utf8',
    });
  }
  const tarballs = fs.readdirSync(packDir).filter((name) => name.endsWith('.tgz'));
  if (tarballs.length !== 1) {
    throw new Error(`Expected exactly 1 packed tarball in ${packDir}, found ${tarballs.length}`);
  }
  return path.join(packDir, tarballs[0]);
}

async function waitForHealth(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = 'Server did not respond';
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (res.ok) {
        return await res.json();
      }
      lastError = `HTTP ${res.status}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for /api/health on port ${port}: ${lastError}`);
}

async function stopChild(child) {
  if (child.exitCode !== null) return;
  if (process.platform === 'win32' && child.pid) {
    await new Promise((resolve) => {
      const done = () => resolve();
      child.once('exit', done);
      try {
        execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      } catch {
        try {
          child.kill('SIGTERM');
        } catch {
          // ignore
        }
      }
      setTimeout(done, 2000).unref();
    });
    return;
  }
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
      resolve();
    }, 4000);
    timer.unref();
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    try {
      child.kill('SIGTERM');
    } catch {
      clearTimeout(timer);
      resolve();
    }
  });
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aho-pack-smoke-'));
const unpackedDir = path.join(tmpDir, 'unpacked');
const linkedNodeModules = path.join(unpackedDir, 'package', 'node_modules');

try {
  console.log('📦 Packing npm tarball (runs prepack build)...');
  const tarballPath = runNpmPack(tmpDir);
  console.log(`   Packed: ${path.basename(tarballPath)}`);

  const tarEntries = execFileSync('tar', ['-tzf', tarballPath], { encoding: 'utf8' })
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const required of REQUIRED_ARCHIVE_ENTRIES) {
    if (!tarEntries.includes(required)) {
      throw new Error(`Missing required file in tarball: ${required}`);
    }
  }

  for (const entry of tarEntries) {
    for (const forbidden of FORBIDDEN_ARCHIVE_PATTERNS) {
      if (forbidden.test(entry)) {
        throw new Error(`Forbidden file included in tarball: ${entry}`);
      }
    }
  }
  console.log(`✅ Archive contents verified (${tarEntries.length} files, 0 forbidden entries).`);

  fs.mkdirSync(unpackedDir, { recursive: true });
  execFileSync('tar', ['-xzf', tarballPath, '-C', unpackedDir], { stdio: 'pipe' });

  const unpackedPkgRoot = path.join(unpackedDir, 'package');
  const repoNodeModules = path.join(repoRoot, 'node_modules');
  try {
    fs.symlinkSync(
      repoNodeModules,
      linkedNodeModules,
      process.platform === 'win32' ? 'junction' : 'dir'
    );
  } catch (err) {
    if (!err || (err.code !== 'EPERM' && err.code !== 'EACCES')) {
      throw err;
    }
    // Fallback for restricted Windows environments that disallow directory junctions
    fs.mkdirSync(linkedNodeModules, { recursive: true });
    for (const runtimeDep of ['ws', 'node-pty']) {
      const srcDep = path.join(repoNodeModules, runtimeDep);
      if (fs.existsSync(srcDep)) {
        // Node 24's native cpSync directory copy can fail with EIO on restricted Windows hosts.
        await fs.promises.cp(srcDep, path.join(linkedNodeModules, runtimeDep), { recursive: true });
      }
    }
  }

  const cliEntry = path.join(unpackedPkgRoot, 'bin', 'agent-head-office.mjs');

  const versionOut = execFileSync(process.execPath, [cliEntry, '--version'], {
    cwd: tmpDir,
    encoding: 'utf8',
  }).trim();
  if (versionOut !== pkg.version) {
    throw new Error(`CLI --version mismatch: expected "${pkg.version}", got "${versionOut}"`);
  }

  const helpOut = execFileSync(process.execPath, [cliEntry, '--help'], {
    cwd: tmpDir,
    encoding: 'utf8',
  });
  if (!helpOut.includes('agent-head-office start')) {
    throw new Error('CLI --help output did not include expected usage text.');
  }
  console.log(`✅ CLI --version (${versionOut}) and --help verified from isolated tarball.`);

  const isolatedHome = path.join(tmpDir, 'home');
  fs.mkdirSync(isolatedHome, { recursive: true });

  const port = await getFreePort();
  const child = spawn(process.execPath, [cliEntry, 'start', '--port', String(port)], {
    cwd: tmpDir,
    env: {
      ...process.env,
      HOME: isolatedHome,
      USERPROFILE: isolatedHome,
      HOST: '127.0.0.1',
      ENABLE_TERMINAL: 'false',
      DISABLE_UPDATE_CHECK: 'true',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderrBuf = '';
  child.stderr.on('data', (chunk) => {
    stderrBuf += chunk.toString();
  });

  try {
    const health = await waitForHealth(port);
    if (!health?.ok || health.version !== pkg.version) {
      throw new Error(`Unexpected /api/health payload: ${JSON.stringify(health)}`);
    }

    const htmlRes = await fetch(`http://127.0.0.1:${port}/`);
    const htmlBody = await htmlRes.text();
    if (!htmlRes.ok || !/<html/i.test(htmlBody)) {
      throw new Error(`Expected 200 HTML from /, got status ${htmlRes.status}`);
    }
    console.log(`✅ Isolated server boot verified on 127.0.0.1:${port} (/api/health & /).`);
  } catch (err) {
    if (stderrBuf.trim()) {
      console.error('Server stderr:\n' + stderrBuf);
    }
    throw err;
  } finally {
    await stopChild(child);
  }

  console.log('🎉 Package smoke test passed!');
} finally {
  // Always unlink node_modules junction/symlink BEFORE recursive cleanup
  try {
    if (fs.lstatSync(linkedNodeModules).isSymbolicLink()) {
      fs.unlinkSync(linkedNodeModules);
    }
  } catch {
    // ignore
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
