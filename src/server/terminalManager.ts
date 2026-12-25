import { spawn } from 'node:child_process';

/** Terminal çıktısını dinleyen istemci geri çağrısı */
type DataListener = (chunk: string) => void;
type ExitListener = (exitCode: number | null) => void;

/** Aktif bir terminal oturumu */
export interface TerminalSession {
  id: string;
  shell: 'cmd' | 'powershell';
  proc: ReturnType<typeof spawn>;
  createdAt: number;
  lastActive: number;
  cols: number;
  rows: number;
  /** Son çıktılar (yeniden bağlanan istemci için ring buffer) */
  buffer: string;
  exited: boolean;
  exitCode: number | null;
  listeners: Set<DataListener>;
  exitListeners: Set<ExitListener>;
}

/** Buffer üst sınırı (karakter) — eski çıktılar baştan kırpılır */
const MAX_BUFFER = 80_000;

export class TerminalManager {
  private terminals = new Map<string, TerminalSession>();
  private nextId = 1;

  /** Yeni bir terminal açar: 'cmd' veya 'powershell' */
  create(shell: 'cmd' | 'powershell' = 'cmd'): TerminalSession {
    const id = `term-${this.nextId++}`;
    const isWindows = process.platform === 'win32';
    const cmd = shell === 'powershell' ? 'powershell.exe' : 'cmd.exe';
    // cmd.exe: UTF-8 kod sayfasına geç (Türkçe karakterler bozulmasın).
    // /K ile komut sonrası pencere açık kalır.
    const args =
      shell === 'powershell'
        ? ['-NoLogo']
        : isWindows
          ? ['/K', 'chcp 65001>nul']
          : [];

    const proc = spawn(cmd, args, {
      cwd: process.cwd(),
      env: { ...process.env },
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: false,
    });

    const session: TerminalSession = {
      id,
      shell,
      proc,
      createdAt: Date.now(),
      lastActive: Date.now(),
      cols: 100,
      rows: 30,
      buffer: '',
      exited: false,
      exitCode: null,
      listeners: new Set(),
      exitListeners: new Set(),
    };
    this.terminals.set(id, session);

    // Çıktıyı TEK yerde dinle: buffer'a yaz + bağlı istemcilere dağıt.
    // (Her WS bağlantısında tekrar listener eklemek çıktıyı çoğaltır.)
    const handleData = (data: Buffer) => {
      const chunk = data.toString('utf8');
      session.lastActive = Date.now();
      session.buffer += chunk;
      if (session.buffer.length > MAX_BUFFER) {
        session.buffer = session.buffer.slice(session.buffer.length - MAX_BUFFER);
      }
      for (const listener of session.listeners) {
        try {
          listener(chunk);
        } catch {
          // ignore listener errors
        }
      }
    };

    proc.stdout?.on('data', handleData);
    proc.stderr?.on('data', handleData);

    proc.on('exit', (code) => {
      session.exited = true;
      session.exitCode = code ?? null;
      for (const listener of session.exitListeners) {
        try {
          listener(session.exitCode);
        } catch {
          // ignore
        }
      }
      this.terminals.delete(id);
    });

    return session;
  }

  /** Tüm aktif terminalleri listeler (proc nesnesi hariç) */
  list(): Array<Omit<TerminalSession, 'proc' | 'listeners' | 'exitListeners' | 'buffer'>> {
    return Array.from(this.terminals.values()).map(
      ({ proc, listeners, exitListeners, buffer, ...rest }) => rest
    );
  }

  /** Terminal ID'sine göre oturumu döndürür */
  get(id: string): TerminalSession | undefined {
    return this.terminals.get(id);
  }

  /** Terminal çıktısına abone olur; abonelikten çıkma fonksiyonu döner */
  subscribe(
    id: string,
    onData: DataListener,
    onExit: ExitListener
  ): (() => void) | null {
    const session = this.terminals.get(id);
    if (!session) return null;
    session.listeners.add(onData);
    session.exitListeners.add(onExit);
    return () => {
      session.listeners.delete(onData);
      session.exitListeners.delete(onExit);
    };
  }

  /** Birikmiş çıktıyı döndürür (yeniden bağlanan istemci geri yükler) */
  getBuffer(id: string): string {
    return this.terminals.get(id)?.buffer ?? '';
  }

  /** Terminal'e veri yazar (klavye girişi) */
  write(id: string, data: string): boolean {
    const session = this.terminals.get(id);
    if (!session || session.exited) return false;
    try {
      session.proc.stdin!.write(data);
      session.lastActive = Date.now();
      return true;
    } catch {
      return false;
    }
  }

  /** Terminal boyutunu değiştirir (pipe tabanlıda sadece takip edilir) */
  resize(id: string, cols: number, rows: number): boolean {
    const session = this.terminals.get(id);
    if (!session) return false;
    session.cols = cols;
    session.rows = rows;
    return true;
  }

  /** Terminali kapatır */
  kill(id: string): boolean {
    const session = this.terminals.get(id);
    if (!session) return false;
    try {
      session.proc.kill();
    } catch {
      // ignore
    }
    return this.terminals.delete(id);
  }

  /** Tüm terminalleri kapatır */
  killAll(): void {
    for (const id of Array.from(this.terminals.keys())) {
      this.kill(id);
    }
  }
}

export const terminalManager = new TerminalManager();
