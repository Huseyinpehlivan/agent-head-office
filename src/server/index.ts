import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { WebSocket, WebSocketServer } from 'ws';

const execFileAsync = promisify(execFile);
import type { AgentProvider, ServerWsMessage } from '../shared/types.js';
import {
  addCustomExecutable,
  loadCustomExecutables,
  removeCustomExecutable,
} from './customExecutables.js';
import {
  getHookStatus,
  installCodexHook,
  installHooks,
  uninstallCodexHook,
  uninstallHooks,
} from './hooksInstaller.js';
import { HermesSqliteWatcher } from './hermesWatcher.js';
import { LiveProcessScanner } from './processScanner.js';
import { QuotaWatcher } from './quotaWatcher.js';
import { MultiAgentSimulator } from './simulator.js';
import { computeSessionMetrics, normalizeHookPayload, TelemetryStore } from './store.js';
import { TranscriptWatcher } from './transcriptWatcher.js';
import { terminalManager } from './terminalManager.js';
import { UpdateManager } from './updateChecker.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readPackageVersion(): string {
  const candidates = [
    path.resolve(__dirname, '../../../package.json'),
    path.resolve(__dirname, '../../package.json'),
    path.resolve(process.cwd(), 'package.json'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as { version?: string };
        if (typeof parsed.version === 'string' && parsed.version.trim()) {
          return parsed.version.trim();
        }
      }
    } catch {
      // ignore
    }
  }
  return '1.0.0';
}

const VERSION = readPackageVersion();
const DEFAULT_PORT = Number(process.env.PORT ?? 1453);
const DEFAULT_HOST = process.env.HOST?.trim() || '127.0.0.1';

function isTerminalEnabled(): boolean {
  const raw = process.env.ENABLE_TERMINAL?.trim().toLowerCase();
  return raw !== 'false' && raw !== '0';
}

function getExtraAllowedOrigins(): string[] {
  return (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Validates HTTP/WebSocket Origin headers to prevent cross-site requests (CSRF / CSWSH)
 * from external websites against the local dashboard and embedded PTY endpoints.
 * Non-browser local clients (hook relays, curl, CLI) omit Origin and are allowed.
 */
export function isAllowedOrigin(
  origin: string | undefined,
  port: number,
  extraAllowedOrigins: string[] = getExtraAllowedOrigins()
): boolean {
  if (!origin) return true;
  if (extraAllowedOrigins.includes(origin)) return true;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const isLoopback =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]';
    if (!isLoopback) return false;
    const allowedPorts = new Set([String(port), '5173', '4173']);
    return allowedPorts.has(parsed.port);
  } catch {
    return false;
  }
}

function buildSecurityHeaders(origin: string | undefined, port: number): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'no-referrer',
    Vary: 'Origin',
  };
  if (origin && isAllowedOrigin(origin, port)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, DELETE, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
  }
  return headers;
}

/** Resolves a URL path safely inside clientDistDir without sibling-prefix or traversal bypasses. */
export function resolveStaticPath(baseDir: string, requestPathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(requestPathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const relRequest = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const resolvedBase = path.resolve(baseDir);
  const fullPath = path.resolve(resolvedBase, relRequest);
  const rel = path.relative(resolvedBase, fullPath);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return fullPath;
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function findClientDistDir(): string | null {
  const candidates = [
    path.resolve(__dirname, '../../client'),
    path.resolve(__dirname, '../../../dist/client'),
    path.resolve(process.cwd(), 'dist/client'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let body = '';
    let settled = false;
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      if (settled) return;
      body += chunk;
      if (body.length > 2 * 1024 * 1024) {
        settled = true;
        req.destroy();
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      if (!body.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body) as Record<string, unknown>);
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function sendJson(
  res: http.ServerResponse,
  status: number,
  payload: unknown,
  origin?: string,
  port = DEFAULT_PORT
): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...buildSecurityHeaders(origin, port),
  });
  res.end(JSON.stringify(payload));
}

export function startServer(port = DEFAULT_PORT): {
  server: http.Server;
  store: TelemetryStore;
  close: () => Promise<void>;
} {
  const startedAt = Date.now();
  const store = new TelemetryStore();
  const simulator = new MultiAgentSimulator();
  const watcher = new TranscriptWatcher(store);
  const hermesWatcher = new HermesSqliteWatcher(store);
  const quotaWatcher = new QuotaWatcher();
  const processScanner = new LiveProcessScanner();
  const clientDistDir = findClientDistDir();
  const projectRoot = fs.existsSync(path.resolve(__dirname, '../../../package.json'))
    ? path.resolve(__dirname, '../../../')
    : process.cwd();
  const updateManager = new UpdateManager(VERSION, projectRoot);

  watcher.startPolling(3000);
  hermesWatcher.start(3000);
  quotaWatcher.start(2500);
  processScanner.start(2000);
  // Check GitHub Releases automatically on every server startup (non-blocking; respects DISABLE_UPDATE_CHECK)
  void updateManager.checkForUpdates(true).then((info) => {
    if (info.updateAvailable && info.latestVersion) {
      console.log(
        `  ⬆ Update available: v${info.currentVersion} → v${info.latestVersion} (${info.releaseUrl})`
      );
    }
  });

  const server = http.createServer(async (req, res) => {
    const method = req.method ?? 'GET';
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
    const pathname = url.pathname;
    const respondJson = (status: number, payload: unknown) => sendJson(res, status, payload, origin, port);

    if (origin && !isAllowedOrigin(origin, port)) {
      respondJson(403, { ok: false, error: 'Forbidden origin' });
      return;
    }

    if (method === 'OPTIONS') {
      res.writeHead(204, buildSecurityHeaders(origin, port));
      res.end();
      return;
    }

    // Health check
    if (method === 'GET' && pathname === '/api/health') {
      respondJson(200, {
        ok: true,
        version: VERSION,
        uptimeMs: Date.now() - startedAt,
        sessions: store.getSessions().length,
      });
      return;
    }

    // Check GitHub Releases for newer version & trigger 1-click self-update
    if (method === 'GET' && pathname === '/api/version/check') {
      const force = url.searchParams.get('force') === '1' || url.searchParams.get('force') === 'true';
      const info = await updateManager.checkForUpdates(force);
      respondJson(200, info);
      return;
    }

    if (method === 'POST' && pathname === '/api/version/update') {
      const result = await updateManager.performSelfUpdate(port);
      respondJson(result.ok ? 200 : 400, result);
      return;
    }

    // Hook ingestion endpoint (supports Claude Code, Codex CLI, Hermes Agent via ?provider=)
    if (method === 'POST' && pathname === '/api/events') {
      try {
        const body = await readJsonBody(req);
        const providerParam = url.searchParams.get('provider') as AgentProvider | null;
        const normalized = normalizeHookPayload(body, providerParam ?? undefined);
        const { session, event } = store.ingest(normalized);
        respondJson(200, { ok: true, sessionId: session.id, eventId: event.id });
      } catch (err) {
        respondJson(400, {
          ok: false,
          error: err instanceof Error ? err.message : 'Invalid JSON payload',
        });
      }
      return;
    }

    // List sessions
    if (method === 'GET' && pathname === '/api/sessions') {
      const sessions = store.getSessions().map((s) => ({
        ...s,
        metrics: computeSessionMetrics(s),
      }));
      respondJson(200, { sessions });
      return;
    }

    // Export all sessions as JSON (downloadable telemetry backup)
    if (method === 'GET' && pathname === '/api/sessions/export') {
      const sessions = store.getSessions().map((s) => ({
        ...s,
        metrics: computeSessionMetrics(s),
      }));
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="agent-head-office-export-${Date.now()}.json"`,
        ...buildSecurityHeaders(origin, port),
      });
      res.end(JSON.stringify({ exportedAt: Date.now(), version: VERSION, sessions }, null, 2));
      return;
    }

    // Clear all sessions
    if (method === 'POST' && pathname === '/api/sessions/clear') {
      simulator.stopAll();
      store.clear();
      broadcast({ type: 'cleared' });
      respondJson(200, { ok: true });
      return;
    }

    // Set/clear an agent's task and completion flag (body: { agentId, task, taskCompleted })
    if (method === 'POST' && pathname.match(/^\/api\/sessions\/([^\/]+)\/agent-task$/)) {
      const sessionId = pathname.split('/')[3];
      try {
        const body = await readJsonBody(req);
        const agentId = typeof body.agentId === 'string' ? body.agentId : undefined;
        const task = typeof body.task === 'string' ? body.task : null;
        const taskCompleted = Boolean(body.taskCompleted);
        if (!agentId) {
          respondJson(400, { ok: false, error: 'agentId is required' });
          return;
        }
        const ok = store.setAgentTask(sessionId, agentId, task, taskCompleted);
        if (!ok) {
          respondJson(404, { ok: false, error: 'Session or agent not found' });
          return;
        }
        respondJson(200, { ok: true, sessionId, agentId, task, taskCompleted });
      } catch (err) {
        respondJson(400, { ok: false, error: err instanceof Error ? err.message : 'Invalid request' });
      }
      return;
    }

    // Start realistic multi-agent demo simulation
    if (method === 'POST' && pathname === '/api/simulate') {
      const sessionId = simulator.startDemoRun(store);
      respondJson(200, { ok: true, sessionId });
      return;
    }

    // Import recent Claude Code, Codex & Hermes sessions
    if (method === 'POST' && pathname === '/api/transcripts/import') {
      const result = watcher.importRecent(6);
      const hermesEvents = await hermesWatcher.pollNow();
      respondJson(200, {
        ok: true,
        ...result,
        eventsImported: result.eventsImported + hermesEvents,
      });
      return;
    }

    // Live Claude statusLine quota ingestion & read endpoints
    if (method === 'GET' && pathname === '/api/quota') {
      respondJson(200, { liveQuota: quotaWatcher.getLatest() });
      return;
    }

    if (method === 'POST' && pathname === '/api/quota') {
      try {
        const body = await readJsonBody(req);
        const liveQuota = quotaWatcher.ingestPayload(body);
        respondJson(200, { ok: Boolean(liveQuota), liveQuota });
      } catch (err) {
        respondJson(400, {
          ok: false,
          error: err instanceof Error ? err.message : 'Invalid quota payload',
        });
      }
      return;
    }

    // List live auto-detected AI processes running in CMD/Terminal
    if (method === 'GET' && pathname === '/api/processes') {
      respondJson(200, { processes: processScanner.getDetectedProcesses() });
      return;
    }

    if (method === 'POST' && pathname === '/api/processes/scan') {
      const processes = await processScanner.scanNow();
      respondJson(200, { ok: true, processes });
      return;
    }

    // Custom user-registered AI executables (.exe / binary paths) stored in ~/.claude-pulse/custom-executables.json
    if (method === 'GET' && pathname === '/api/custom-executables') {
      const executables = loadCustomExecutables();
      processScanner.setCustomExecutables(executables);
      respondJson(200, { executables });
      return;
    }

    if (method === 'POST' && pathname === '/api/custom-executables') {
      try {
        const body = await readJsonBody(req);
        const executablePath = typeof body.executablePath === 'string' ? body.executablePath : '';
        const label = typeof body.label === 'string' ? body.label : undefined;
        const provider = typeof body.provider === 'string' ? (body.provider as AgentProvider) : undefined;
        const { executable, list } = addCustomExecutable({ label, executablePath, provider });
        processScanner.setCustomExecutables(list);
        void processScanner.scanNow(true);
        respondJson(201, { ok: true, executable, executables: list });
      } catch (err) {
        respondJson(400, {
          ok: false,
          error: err instanceof Error ? err.message : 'Invalid executable entry',
        });
      }
      return;
    }

    if (method === 'DELETE' && pathname.match(/^\/api\/custom-executables\/([^\/]+)$/)) {
      const id = decodeURIComponent(pathname.split('/')[3]);
      const { removed, list } = removeCustomExecutable(id);
      processScanner.setCustomExecutables(list);
      void processScanner.scanNow(true);
      respondJson(removed ? 200 : 404, { ok: removed, executables: list });
      return;
    }

    // Install / uninstall Desktop "HeadOffice" Start/Stop shortcut
    if (method === 'POST' && (pathname === '/api/shortcut/install' || pathname === '/api/shortcut/uninstall')) {
      const action = pathname.endsWith('uninstall') ? 'uninstall' : 'install';
      const scriptPath = path.resolve(__dirname, '../../../scripts/install-shortcut.mjs');
      const fallbackPath = path.resolve(process.cwd(), 'scripts/install-shortcut.mjs');
      const targetScript = fs.existsSync(scriptPath) ? scriptPath : fallbackPath;
      if (!fs.existsSync(targetScript)) {
        respondJson(404, { ok: false, error: 'Shortcut installer script not found' });
        return;
      }
      try {
        const { stdout } = await execFileAsync(process.execPath, [targetScript, action], {
          timeout: 10_000,
        });
        respondJson(200, { ok: true, message: stdout.trim() });
      } catch (err) {
        respondJson(500, {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to update Desktop shortcut',
        });
      }
      return;
    }

    // Hook status / install / uninstall
    if (method === 'GET' && pathname === '/api/hooks/status') {
      respondJson(200, getHookStatus());
      return;
    }

    if (method === 'POST' && pathname === '/api/hooks/install') {
      try {
        const result = installHooks({ port });
        respondJson(200, { ok: true, ...result, status: getHookStatus() });
      } catch (err) {
        respondJson(500, {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to install hooks',
        });
      }
      return;
    }

    if (method === 'POST' && pathname === '/api/hooks/uninstall') {
      try {
        const result = uninstallHooks();
        respondJson(200, { ok: true, ...result, status: getHookStatus() });
      } catch (err) {
        respondJson(500, {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to uninstall hooks',
        });
      }
      return;
    }

    if (method === 'POST' && pathname === '/api/hooks/codex/install') {
      try {
        const result = installCodexHook({ port });
        respondJson(200, { ok: true, ...result, status: getHookStatus() });
      } catch (err) {
        respondJson(500, {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to install Codex hook',
        });
      }
      return;
    }

    if (method === 'POST' && pathname === '/api/hooks/codex/uninstall') {
      try {
        const result = uninstallCodexHook();
        respondJson(200, { ok: true, ...result, status: getHookStatus() });
      } catch (err) {
        respondJson(500, {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to uninstall Codex hook',
        });
      }
      return;
    }

    // List terminals
    if (method === 'GET' && pathname === '/api/terminals') {
      if (!isTerminalEnabled()) {
        respondJson(403, { ok: false, error: 'Embedded terminal is disabled (ENABLE_TERMINAL=false)' });
        return;
      }
      respondJson(200, { terminals: terminalManager.list() });
      return;
    }

    // Create a new terminal
    if (method === 'POST' && pathname === '/api/terminals') {
      if (!isTerminalEnabled()) {
        respondJson(403, { ok: false, error: 'Embedded terminal is disabled (ENABLE_TERMINAL=false)' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const shell = body.shell === 'powershell' ? 'powershell' : 'cmd';
        const session = terminalManager.create(shell);
        respondJson(201, { id: session.id, shell: session.shell });
      } catch (err) {
        respondJson(400, { ok: false, error: err instanceof Error ? err.message : 'Failed to create terminal' });
      }
      return;
    }

    // Kill a terminal
    if (method === 'DELETE' && pathname.match(/^\/api\/terminals\/([^\/]+)$/)) {
      if (!isTerminalEnabled()) {
        respondJson(403, { ok: false, error: 'Embedded terminal is disabled (ENABLE_TERMINAL=false)' });
        return;
      }
      const id = pathname.split('/')[3];
      const ok = terminalManager.kill(id);
      respondJson(ok ? 200 : 404, { ok });
      return;
    }

    // Serve built frontend static files
    if (clientDistDir) {
      const fullPath = resolveStaticPath(clientDistDir, pathname);
      if (fullPath && fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        const ext = path.extname(fullPath);
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
          ...(ext === '.html' ? { 'Cache-Control': 'no-cache' } : {}),
          ...buildSecurityHeaders(origin, port),
        });
        fs.createReadStream(fullPath).pipe(res);
        return;
      }
      // SPA fallback
      const indexHtml = path.join(clientDistDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
          ...buildSecurityHeaders(origin, port),
        });
        fs.createReadStream(indexHtml).pipe(res);
        return;
      }
    }

    respondJson(404, {
      error: 'Not found',
      hint: 'Run "npm run build" or "npm run dev" to serve the dashboard UI.',
    });
  });

  const wss = new WebSocketServer({ server, path: '/ws' });

  // Terminal WebSocket'leri telemetri yayınlarını almaz (boşa trafik/bellek olmasın)
  const terminalSockets = new Set<import('ws').WebSocket>();

  // Oturum güncellemelerini toplayıp 150 ms'de bir tek seferde yayınla
  const pendingSessionUpdates = new Map<
    string,
    { session: import('../shared/types.js').SessionState; latestEvent: import('../shared/types.js').TelemetryEvent }
  >();
  let sessionFlushTimer: NodeJS.Timeout | null = null;

  const broadcast = (message: ServerWsMessage) => {
    const serialized = JSON.stringify(message);
    for (const client of wss.clients) {
      if (terminalSockets.has(client)) continue;
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  };

  store.onUpdate((session, latestEvent) => {
    // Aynı oturum için güncellemeleri 150 ms'de bir toplu yayınla:
    // her mesaj/olay için tüm oturumu JSON'lamak bellek ve trafiği şişiriyordu.
    pendingSessionUpdates.set(session.id, { session, latestEvent });
    if (!sessionFlushTimer) {
      sessionFlushTimer = setTimeout(() => {
        sessionFlushTimer = null;
        const batch = Array.from(pendingSessionUpdates.values());
        pendingSessionUpdates.clear();
        for (const item of batch) {
          broadcast({ type: 'session_update', session: item.session, latestEvent: item.latestEvent });
        }
      }, 150);
    }
  });

  processScanner.onChange((detectedProcesses) => {
    broadcast({ type: 'processes_update', detectedProcesses });
  });

  quotaWatcher.onChange((liveQuota) => {
    broadcast({ type: 'quota_update', liveQuota });
  });

  // Automatically flip idle sessions (no new events for 90s) from running -> completed
  const staleTimer = setInterval(() => {
    const updated = store.reconcileStaleSessions(90_000);
    for (const sess of updated) {
      broadcast({ type: 'session_update', session: sess });
    }
  }, 15_000);
  staleTimer.unref();

  wss.on('connection', (ws, request) => {
    const wsOrigin = typeof request.headers.origin === 'string' ? request.headers.origin : undefined;
    if (wsOrigin && !isAllowedOrigin(wsOrigin, port)) {
      ws.close(1008, 'Forbidden origin');
      return;
    }

    const url = new URL(request.url ?? '', `http://127.0.0.1:${port}`);
    const terminalId = url.searchParams.get('terminalId');

    // Terminal WebSocket: forward process stdout/stderr to client, client input to process stdin
    if (terminalId) {
      if (!isTerminalEnabled()) {
        ws.close(1008, 'Embedded terminal is disabled');
        return;
      }
      const session = terminalManager.get(terminalId);
      if (!session) {
        ws.close(1008, 'Terminal not found');
        return;
      }

      terminalSockets.add(ws);

      const send = (payload: unknown) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(payload));
        }
      };

      // İstemci ilk bağlantıda geçmiş çıktıyı ister (backlog=1); yeniden
      // bağlanmalarda istemci zaten kendi ekranını koruduğu için tekrar gönderilmez.
      const wantBacklog = url.searchParams.get('backlog');
      if (wantBacklog === '1' || wantBacklog === 'true') {
        const buffered = terminalManager.getBuffer(terminalId);
        if (buffered) {
          send({ type: 'terminal:data', terminalId, data: buffered });
        }
      }

      // Çıktı tek noktadan dinlenir (terminalManager) ve abonelere dağıtılır.
      const unsubscribe = terminalManager.subscribe(
        terminalId,
        (chunk) => send({ type: 'terminal:data', terminalId, data: chunk }),
        (exitCode) => {
          send({ type: 'terminal:exit', terminalId, exitCode });
          ws.close();
        }
      );

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString());
          if (msg.type === 'terminal:input' && msg.data) {
            terminalManager.write(terminalId, msg.data);
          } else if (msg.type === 'terminal:resize' && msg.cols && msg.rows) {
            terminalManager.resize(terminalId, Number(msg.cols), Number(msg.rows));
          }
        } catch {
          // ignore malformed messages
        }
      });

      ws.on('close', () => {
        unsubscribe?.();
        terminalSockets.delete(ws);
        // Don't kill the terminal on disconnect; just stop forwarding
      });
      return;
    }

    // Regular dashboard connection
    const snapshot: ServerWsMessage = {
      type: 'snapshot',
      sessions: store.getSessions(),
      hookStatus: getHookStatus(),
      detectedProcesses: processScanner.getDetectedProcesses(),
      liveQuota: quotaWatcher.getLatest(),
      serverInfo: {
        port,
        version: VERSION,
        startedAt,
      },
    };
    ws.send(JSON.stringify(snapshot));
  });

  const pidFilePath = path.join(os.homedir(), '.claude-pulse', 'server.pid');

  server.listen(port, DEFAULT_HOST, () => {
    try {
      fs.mkdirSync(path.dirname(pidFilePath), { recursive: true });
      fs.writeFileSync(pidFilePath, String(process.pid), 'utf8');
    } catch {
      // ignore if home dir is read-only
    }
    console.log('');
    console.log('  ⚡ Agent Head Office — 3D Real-Time AI Agent Office');
    console.log(`  ➜ Dashboard:  http://localhost:${port}`);
    console.log(`  ➜ Hook API:   http://localhost:${port}/api/events`);
    console.log(`  ➜ WebSocket:  ws://localhost:${port}/ws`);
    console.log('');
  });

  const cleanupPid = () => {
    try {
      if (fs.existsSync(pidFilePath) && fs.readFileSync(pidFilePath, 'utf8').trim() === String(process.pid)) {
        fs.unlinkSync(pidFilePath);
      }
    } catch {
      // ignore
    }
  };

  process.once('SIGINT', cleanupPid);
  process.once('SIGTERM', cleanupPid);

  const close = () =>
    new Promise<void>((resolve) => {
      cleanupPid();
      clearInterval(staleTimer);
      if (sessionFlushTimer) clearTimeout(sessionFlushTimer);
      simulator.stopAll();
      watcher.stop();
      hermesWatcher.stop();
      quotaWatcher.stop();
      processScanner.stop();
      terminalManager.killAll();
      wss.close(() => {
        server.close(() => resolve());
      });
    });

  return { server, store, close };
}

function resolveComparablePath(filePath: string): string {
  try {
    return fs.realpathSync(filePath);
  } catch {
    return path.resolve(filePath);
  }
}

function parseCliPort(argv: string[]): number {
  let rawPort: string | undefined;
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--port') {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('-')) {
        console.error('Missing value for --port. Expected an integer between 1 and 65535.');
        process.exit(1);
      }
      rawPort = next;
      break;
    }
    if (argv[i].startsWith('--port=')) {
      rawPort = argv[i].slice('--port='.length);
      if (!rawPort) {
        console.error('Missing value for --port. Expected an integer between 1 and 65535.');
        process.exit(1);
      }
      break;
    }
  }
  if (rawPort === undefined) return DEFAULT_PORT;
  const parsed = Number(rawPort);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    console.error(`Invalid port "${rawPort}". Expected an integer between 1 and 65535.`);
    process.exit(1);
  }
  return parsed;
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  resolveComparablePath(process.argv[1]) === resolveComparablePath(__filename);

if (isDirectExecution) {
  const port = parseCliPort(process.argv);
  const instance = startServer(port);
  let shuttingDown = false;
  const gracefulShutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    const forceExit = setTimeout(() => process.exit(0), 3000);
    forceExit.unref();
    void instance.close().finally(() => process.exit(0));
  };
  process.once('SIGINT', gracefulShutdown);
  process.once('SIGTERM', gracefulShutdown);
}
