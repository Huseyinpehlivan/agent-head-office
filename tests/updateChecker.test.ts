import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  isNewerVersion,
  parseLatestReleasePayload,
  parseSemver,
  UpdateManager,
} from '../src/server/updateChecker.js';

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.DISABLE_UPDATE_CHECK;
});

describe('Update Checker & SemVer Comparison', () => {
  it('parses valid semver strings with or without leading v', () => {
    expect(parseSemver('1.0.0')).toEqual([1, 0, 0]);
    expect(parseSemver('v1.2.15')).toEqual([1, 2, 15]);
    expect(parseSemver('v2.0.0-beta.1')).toEqual([2, 0, 0]);
    expect(parseSemver('invalid')).toBeNull();
  });

  it('accurately detects newer versions', () => {
    expect(isNewerVersion('1.0.0', 'v1.0.1')).toBe(true);
    expect(isNewerVersion('1.0.2', 'v1.0.10')).toBe(true);
    expect(isNewerVersion('1.0.9', 'v1.1.0')).toBe(true);
    expect(isNewerVersion('1.9.9', 'v2.0.0')).toBe(true);
    expect(isNewerVersion('1.0.0', 'v1.0.0')).toBe(false);
    expect(isNewerVersion('1.0.2', 'v1.0.1')).toBe(false);
    expect(isNewerVersion('1.0.0', null)).toBe(false);
  });

  it('parses GitHub latest release payload and ignores drafts/prereleases', () => {
    const info = parseLatestReleasePayload(
      {
        tag_name: 'v1.0.1',
        name: 'Agent Head Office v1.0.1',
        html_url: 'https://github.com/Huseyinpehlivan/agent-head-office/releases/tag/v1.0.1',
        draft: false,
        prerelease: false,
      },
      '1.0.0',
      true,
      123456
    );
    expect(info.updateAvailable).toBe(true);
    expect(info.latestVersion).toBe('1.0.1');
    expect(info.canSelfUpdate).toBe(true);

    const draftInfo = parseLatestReleasePayload(
      { tag_name: 'v1.0.2', draft: true, prerelease: false },
      '1.0.0',
      true
    );
    expect(draftInfo.updateAvailable).toBe(false);
    expect(draftInfo.latestVersion).toBeNull();
  });

  it('bypasses cache when checkForUpdates(true) is called on startup/open', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          tag_name: 'v1.1.0',
          html_url: 'https://github.com/Huseyinpehlivan/agent-head-office/releases/tag/v1.1.0',
          draft: false,
          prerelease: false,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          tag_name: 'v1.1.1',
          html_url: 'https://github.com/Huseyinpehlivan/agent-head-office/releases/tag/v1.1.1',
          draft: false,
          prerelease: false,
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const manager = new UpdateManager('1.1.0', process.cwd());

    const first = await manager.checkForUpdates(false);
    expect(first.latestVersion).toBe('1.1.0');
    expect(first.updateAvailable).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Non-forced call reuses cache
    const cached = await manager.checkForUpdates(false);
    expect(cached.latestVersion).toBe('1.1.0');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Forced startup/open call bypasses cache and picks up the new release immediately
    const forced = await manager.checkForUpdates(true);
    expect(forced.latestVersion).toBe('1.1.1');
    expect(forced.updateAvailable).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
