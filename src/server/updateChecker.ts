import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { UpdateCheckInfo } from '../shared/types.js';

const execFileAsync = promisify(execFile);

const REPO_SLUG = 'Huseyinpehlivan/agent-head-office';
const DEFAULT_RELEASE_URL = `https://github.com/${REPO_SLUG}/releases`;
const LATEST_RELEASE_API = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;
const CACHE_TTL_MS = 15 * 60 * 1000;

export function parseSemver(raw: string | null | undefined): [number, number, number] | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^v/i, '').split('-')[0];
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function isNewerVersion(current: string, candidate: string | null | undefined): boolean {
  const cur = parseSemver(current);
  const next = parseSemver(candidate);
  if (!cur || !next) return false;
  for (let i = 0; i < 3; i++) {
    if (next[i] > cur[i]) return true;
    if (next[i] < cur[i]) return false;
  }
  return false;
}

export function parseLatestReleasePayload(
  payload: Record<string, unknown> | null | undefined,
  currentVersion: string,
  canSelfUpdate: boolean,
  checkedAt = Date.now()
): UpdateCheckInfo {
  const tagName = typeof payload?.tag_name === 'string' ? payload.tag_name.trim() : null;
  const isDraft = Boolean(payload?.draft);
  const isPrerelease = Boolean(payload?.prerelease);
  const latestVersion = !isDraft && !isPrerelease && tagName ? tagName.replace(/^v/i, '') : null;
  const releaseUrl =
    typeof payload?.html_url === 'string' && payload.html_url.startsWith('https://github.com/')
      ? payload.html_url
      : DEFAULT_RELEASE_URL;

  return {
    currentVersion,
    latestVersion,
    updateAvailable: isNewerVersion(currentVersion, latestVersion),
    releaseUrl,
    releaseName: typeof payload?.name === 'string' ? payload.name : undefined,
    publishedAt: typeof payload?.published_at === 'string' ? payload.published_at : undefined,
    checkedAt,
    canSelfUpdate,
  };
}

export class UpdateManager {
  private cache: UpdateCheckInfo | null = null;
  private updating = false;

  constructor(
    private currentVersion: string,
    private projectRoot: string
  ) {}

  private canSelfUpdate(): boolean {
    return fs.existsSync(path.join(this.projectRoot, '.git'));
  }

  private readDiskVersion(): string {
    try {
      const pkgPath = path.join(this.projectRoot, 'package.json');
      const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
      if (typeof parsed.version === 'string' && parsed.version.trim()) {
        return parsed.version.trim();
      }
    } catch {
      // fallback to startup version
    }
    return this.currentVersion;
  }

  async checkForUpdates(force = false): Promise<UpdateCheckInfo> {
    const canSelfUpdate = this.canSelfUpdate();
    const disabled =
      process.env.DISABLE_UPDATE_CHECK?.trim().toLowerCase() === 'true' ||
      process.env.DISABLE_UPDATE_CHECK?.trim() === '1';

    if (disabled) {
      return {
        currentVersion: this.currentVersion,
        latestVersion: null,
        updateAvailable: false,
        releaseUrl: DEFAULT_RELEASE_URL,
        checkedAt: Date.now(),
        canSelfUpdate,
        updating: this.updating,
      };
    }

    if (!force && this.cache && Date.now() - this.cache.checkedAt < CACHE_TTL_MS) {
      return { ...this.cache, updating: this.updating };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(LATEST_RELEASE_API, {
        headers: {
          Accept: 'application/vnd.github+json',
          'Cache-Control': 'no-cache',
          'User-Agent': `agent-head-office/${this.currentVersion}`,
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        return (
          this.cache ?? {
            currentVersion: this.currentVersion,
            latestVersion: null,
            updateAvailable: false,
            releaseUrl: DEFAULT_RELEASE_URL,
            checkedAt: Date.now(),
            canSelfUpdate,
            updating: this.updating,
          }
        );
      }
      const data = (await res.json()) as Record<string, unknown>;
      const info = parseLatestReleasePayload(data, this.currentVersion, canSelfUpdate);
      this.cache = info;
      return { ...info, updating: this.updating };
    } catch {
      return (
        this.cache ?? {
          currentVersion: this.currentVersion,
          latestVersion: null,
          updateAvailable: false,
          releaseUrl: DEFAULT_RELEASE_URL,
          checkedAt: Date.now(),
          canSelfUpdate,
          updating: this.updating,
        }
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async performSelfUpdate(port: number): Promise<{
    ok: boolean;
    message: string;
    newVersion?: string;
    restartRequired?: boolean;
    releaseUrl: string;
  }> {
    const releaseUrl = this.cache?.releaseUrl ?? DEFAULT_RELEASE_URL;
    if (this.updating) {
      return { ok: false, message: 'Update is already in progress.', releaseUrl };
    }
    if (!this.canSelfUpdate()) {
      return {
        ok: false,
        message: 'This installation is not a git clone. Please download the latest release from GitHub.',
        releaseUrl,
      };
    }

    this.updating = true;
    try {
      // Refuse to overwrite uncommitted local modifications
      const { stdout: statusOut } = await execFileAsync('git', ['status', '--porcelain'], {
        cwd: this.projectRoot,
        timeout: 10_000,
      });
      if (statusOut.trim()) {
        return {
          ok: false,
          message:
            'Local uncommitted changes detected. Please commit or stash them before 1-click updating.',
          releaseUrl,
        };
      }

      const prevLock = fs.existsSync(path.join(this.projectRoot, 'package-lock.json'))
        ? fs.readFileSync(path.join(this.projectRoot, 'package-lock.json'), 'utf8')
        : '';

      await execFileAsync('git', ['fetch', '--tags', 'origin'], {
        cwd: this.projectRoot,
        timeout: 30_000,
      });
      await execFileAsync('git', ['pull', '--ff-only', 'origin', 'main'], {
        cwd: this.projectRoot,
        timeout: 30_000,
      });

      const nextLock = fs.existsSync(path.join(this.projectRoot, 'package-lock.json'))
        ? fs.readFileSync(path.join(this.projectRoot, 'package-lock.json'), 'utf8')
        : '';

      const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
      if (nextLock !== prevLock || !fs.existsSync(path.join(this.projectRoot, 'node_modules'))) {
        await execFileAsync(npmBin, ['install', '--no-audit', '--no-fund'], {
          cwd: this.projectRoot,
          timeout: 180_000,
          shell: process.platform === 'win32',
        });
      }

      await execFileAsync(npmBin, ['run', 'build'], {
        cwd: this.projectRoot,
        timeout: 120_000,
        shell: process.platform === 'win32',
      });

      const newVersion = this.readDiskVersion();
      this.cache = null;

      // Schedule a clean detached restart so the updated server takes over seamlessly
      const serverEntry = path.join(this.projectRoot, 'dist', 'server', 'server', 'index.js');
      if (fs.existsSync(serverEntry)) {
        setTimeout(() => {
          try {
            const child = spawn(process.execPath, [serverEntry, '--port', String(port)], {
              cwd: this.projectRoot,
              detached: true,
              stdio: 'ignore',
              env: { ...process.env, PORT: String(port) },
            });
            child.unref();
          } catch {
            // ignore restart error
          }
          process.exit(0);
        }, 900);
      }

      return {
        ok: true,
        message: `Updated to v${newVersion}. Restarting server...`,
        newVersion,
        restartRequired: true,
        releaseUrl,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Update failed',
        releaseUrl,
      };
    } finally {
      this.updating = false;
    }
  }
}
