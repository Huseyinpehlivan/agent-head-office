import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import type { AgentProvider, ServerWsMessage } from '../shared/types.js';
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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VERSION = '1.0.0';
const DEFAULT_PORT = Number(process.env.PORT ?? 1453);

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
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 2 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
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
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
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

  watcher.startPolling(3000);
  hermesWatcher.start(3000);
  quotaWatcher.start(2500);
  processScanner.start(2000);

  const server = http.createServer(async (req, res) => {
    const method = req.method ?? 'GET';
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
    const pathname = url.pathname;

    if (method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    // Health check
    if (method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        version: VERSION,
        uptimeMs: Date.now() - startedAt,
        sessions: store.getSessions().length,
      });
      return;
    }

    // Hook ingestion endpoint (supports Claude Code, Codex CLI, Hermes Agent via ?provider=)
    if (method === 'POST' && pathname === '/api/events') {
      try {
        const body = await readJsonBody(req);
        const providerParam = url.searchParams.get('provider') as AgentProvider | null;
        const normalized = normalizeHookPayload(body, providerParam ?? undefined);
        const { session, event } = store.ingest(normalized);
        sendJson(res, 200, { ok: true, sessionId: session.id, eventId: event.id });
      } catch (err) {
        sendJson(res, 400, {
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
      sendJson(res, 200, { sessions });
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
        'Content-Disposition': `attachment; filename="claude-pulse-export-${Date.now()}.json"`,
        'Access-Control-Allow-Origin': '*',
      });
      res.end(JSON.stringify({ exportedAt: Date.now(), version: VERSION, sessions }, null, 2));
      return;
    }

    // Clear all sessions
    if (method === 'POST' && pathname === '/api/sessions/clear') {
      simulator.stopAll();
      store.clear();
      broadcast({ type: 'cleared' });
      sendJson(res, 200, { ok: true });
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
          sendJson(res, 400, { ok: false, error: 'agentId is required' });
          return;
        }
        const ok = store.setAgentTask(sessionId, agentId, task, taskCompleted);
        if (!ok) {
          sendJson(res, 404, { ok: false, error: 'Session or agent not found' });
          return;
        }
        sendJson(res, 200, { ok: true, sessionId, agentId, task, taskCompleted });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : 'Invalid request' });
      }
      return;
    }

    // Start realistic multi-agent demo simulation
    if (method === 'POST' && pathname === '/api/simulate') {
      const sessionId = simulator.startDemoRun(store);
      sendJson(res, 200, { ok: true, sessionId });
      return;
    }

    // Import recent Claude Code, Codex & Hermes sessions
    if (method === 'POST' && pathname === '/api/transcripts/import') {
      const result = watcher.importRecent(6);
      const hermesEvents = await hermesWatcher.pollNow();
      sendJson(res, 200, {
        ok: true,
        ...result,
        eventsImported: result.eventsImported + hermesEvents,
      });
      return;
    }

    // Live Claude statusLine quota ingestion & read endpoints
    if (method === 'GET' && pathname === '/api/quota') {
      sendJson(res, 200, { liveQuota: quotaWatcher.getLatest() });
      return;
    }

    if (method === 'POST' && pathname === '/api/quota') {
      try {
        const body = await readJsonBody(req);
        const liveQuota = quotaWatcher.ingestPayload(body);
        sendJson(res, 200, { ok: Boolean(liveQuota), liveQuota });
      } catch (err) {
        sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : 'Invalid quota payload',
        });
      }
      return;
    }

    // List live auto-detected AI processes running in CMD/Terminal
    if (method === 'GET' && pathname === '/api/processes') {
      sendJson(res, 200, { processes: processScanner.getDetectedProcesses() });
      return;
    }

    if (method === 'POST' && pathname === '/api/processes/scan') {
      const processes = await processScanner.scanNow();
      sendJson(res, 200, { ok: true, processes });
      return;
    }

    // Hook status / install / uninstall
    if (method === 'GET' && pathname === '/api/hooks/status') {
      sendJson(res, 200, getHookStatus());
      return;
    }

    if (method === 'POST' && pathname === '/api/hooks/install') {
      try {
        const result = installHooks({ port });
        sendJson(res, 200, { ok: true, ...result, status: getHookStatus() });
      } catch (err) {
        sendJson(res, 500, {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to install hooks',
        });
      }
      return;
    }

    if (method === 'POST' && pathname === '/api/hooks/uninstall') {
      try {
        const result = uninstallHooks();
        sendJson(res, 200, { ok: true, ...result, status: getHookStatus() });
      } catch (err) {
        sendJson(res, 500, {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to uninstall hooks',
        });
      }
      return;
    }

    if (method === 'POST' && pathname === '/api/hooks/codex/install') {
      try {
        const result = installCodexHook({ port });
        sendJson(res, 200, { ok: true, ...result, status: getHookStatus() });
      } catch (err) {
        sendJson(res, 500, {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to install Codex hook',
        });
      }
      return;
    }

    if (method === 'POST' && pathname === '/api/hooks/codex/uninstall') {
      try {
        const result = uninstallCodexHook();
        sendJson(res, 200, { ok: true, ...result, status: getHookStatus() });
      } catch (err) {
        sendJson(res, 500, {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to uninstall Codex hook',
        });
      }
      return;
    }

    // List terminals
    if (method === 'GET' && pathname === '/api/terminals') {
      sendJson(res, 200, { terminals: terminalManager.list() });
      return;
    }

    // Create a new terminal
    if (method === 'POST' && pathname === '/api/terminals') {
      try {
        const body = await readJsonBody(req);
        const shell = body.shell === 'powershell' ? 'powershell' : 'cmd';
        const session = terminalManager.create(shell);
        sendJson(res, 201, { id: session.id, shell: session.shell });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : 'Failed to create terminal' });
      }
      return;
    }

    // Kill a terminal
    if (method === 'DELETE' && pathname.match(/^\/api\/terminals\/([^\/]+)$/)) {
      const id = pathname.split('/')[3];
      const ok = terminalManager.kill(id);
      sendJson(res, ok ? 200 : 404, { ok });
      return;
    }

    // Serve built frontend static files
    if (clientDistDir) {
      const safePath = pathname === '/' ? '/index.html' : pathname;
      const fullPath = path.join(clientDistDir, safePath);
      if (fullPath.startsWith(clientDistDir) && fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        const ext = path.extname(fullPath);
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
        fs.createReadStream(fullPath).pipe(res);
        return;
      }
      // SPA fallback
      const indexHtml = path.join(clientDistDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        fs.createReadStream(indexHtml).pipe(res);
        return;
      }
    }

    sendJson(res, 404, {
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
    const url = new URL(request.url ?? '', `http://127.0.0.1:${port}`);
    const terminalId = url.searchParams.get('terminalId');

    // Terminal WebSocket: forward process stdout/stderr to client, client input to process stdin
    if (terminalId) {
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

  server.listen(port, '127.0.0.1', () => {
    try {
      fs.mkdirSync(path.dirname(pidFilePath), { recursive: true });
      fs.writeFileSync(pidFilePath, String(process.pid), 'utf8');
    } catch {
      // ignore if home dir is read-only
    }
    console.log('');
    console.log('  ⚡ Arıtk Sanal Ofis — 3D Gerçek Zamanlı Ajan Ofisi');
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

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  const portArgIndex = process.argv.indexOf('--port');
  const port =
    portArgIndex !== -1 && process.argv[portArgIndex + 1]
      ? Number(process.argv[portArgIndex + 1])
      : DEFAULT_PORT;
  startServer(port);
}
