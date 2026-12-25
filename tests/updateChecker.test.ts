import { describe, expect, it } from 'vitest';
import { isNewerVersion, parseLatestReleasePayload, parseSemver } from '../src/server/updateChecker.js';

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
});
