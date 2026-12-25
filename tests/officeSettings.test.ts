import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_OFFICE_SETTINGS,
  DEFAULT_TEAM_SECTIONS,
  getDefaultDeskName,
  getDeskName,
  LEAD_DESK_KEYS,
  loadOfficeSettings,
  managerDeskKey,
  saveOfficeSettings,
  teamDeskKey,
} from '../src/client/types/officeSettings';

describe('Office sections and desk names', () => {
  it('uses universal English default office name, leadership sections, and team sections', () => {
    expect(DEFAULT_OFFICE_SETTINGS.officeName).toBe('PehlivanCore HeadOffice');
    expect(DEFAULT_OFFICE_SETTINGS.bossName).toBe('Boss');
    expect(DEFAULT_OFFICE_SETTINGS.locale).toBe('en');
    expect(DEFAULT_OFFICE_SETTINGS.mgmtSectionName).toBe('Boss');
    expect(DEFAULT_OFFICE_SETTINGS.mgrSectionName).toBe('Team Managers');
    expect(DEFAULT_TEAM_SECTIONS.length).toBeGreaterThanOrEqual(2);
    for (const s of DEFAULT_TEAM_SECTIONS) {
      expect(s.name.startsWith('Agent Team:')).toBe(true);
    }
  });

  describe('Shared subtitle & legacy settings migration', () => {
    const storageKey = 'claude-pulse-office-settings-v2';
    const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    let values: Map<string, string>;

    beforeEach(() => {
      values = new Map();
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
          getItem: (key: string) => values.get(key) ?? null,
          setItem: (key: string, value: string) => values.set(key, value),
          removeItem: (key: string) => values.delete(key),
        },
      });
    });

    afterEach(() => {
      if (previousStorage) {
        Object.defineProperty(globalThis, 'localStorage', previousStorage);
      } else {
        Reflect.deleteProperty(globalThis, 'localStorage');
      }
    });

    it('prioritizes officeSubtitle and strips legacy signboardSubtitle on save', () => {
      values.set(
        storageKey,
        JSON.stringify({ officeSubtitle: 'Shared subtitle', signboardSubtitle: 'Legacy sign text' })
      );

      const settings = loadOfficeSettings();

      expect(settings.officeSubtitle).toBe('Shared subtitle');
      expect('signboardSubtitle' in settings).toBe(false);

      saveOfficeSettings(settings);
      const saved = JSON.parse(values.get(storageKey) ?? '{}') as Record<string, unknown>;
      expect(saved.officeSubtitle).toBe('Shared subtitle');
      expect(saved).not.toHaveProperty('signboardSubtitle');
    });

    it('migrates legacy signboardSubtitle when officeSubtitle is blank', () => {
      values.set(
        storageKey,
        JSON.stringify({ officeSubtitle: '  ', signboardSubtitle: 'Legacy sign text' })
      );

      expect(loadOfficeSettings().officeSubtitle).toBe('Legacy sign text');
    });

    it('migrates legacy brand and Turkish role defaults to PehlivanCore HeadOffice universal labels', () => {
      values.set(
        storageKey,
        JSON.stringify({
          officeName: 'Artık Sanal Ofis',
          bossName: 'Patron Hüseyin',
          mgmtSectionName: 'Patron',
          mgrSectionName: 'Ekip Müdürleri',
          teamSections: [{ id: 'team-dev', name: 'Ajan Ekibi: Geliştirme', color: '#34d399' }],
        })
      );

      const settings = loadOfficeSettings();
      expect(settings.officeName).toBe('PehlivanCore HeadOffice');
      expect(settings.bossName).toBe('Boss');
      expect(settings.mgmtSectionName).toBe('Boss');
      expect(settings.mgrSectionName).toBe('Team Managers');
      expect(settings.teamSections[0].name).toBe('Agent Team: Engineering');
    });
  });

  it('names worker desks Desk 1..n and manager desks Team Manager 1..n', () => {
    expect(teamDeskKey('team-design', 1)).toBe('team-design#1');
    expect(getDefaultDeskName('team-design#1')).toBe('Desk 1');
    expect(getDefaultDeskName('team-design#4')).toBe('Desk 4');
    expect(getDefaultDeskName('team-design#6')).toBe('Desk 6');
    expect(managerDeskKey(0)).toBe('mgr#0');
    expect(getDefaultDeskName(managerDeskKey(0))).toBe('Team Manager 1');
    expect(getDefaultDeskName(managerDeskKey(2))).toBe('Team Manager 3');
  });

  it('has a single Boss Desk at leadership level', () => {
    expect(Object.keys(LEAD_DESK_KEYS)).toEqual(['patron']);
    expect(getDefaultDeskName(LEAD_DESK_KEYS.patron)).toBe('Boss Desk');
  });

  it('returns custom desk name when set, otherwise falls back to default', () => {
    const settings = { deskNames: { 'team-dev#2': 'Backend Desk', 'team-dev#3': '   ' } };
    expect(getDeskName(settings, 'team-dev#2')).toBe('Backend Desk');
    expect(getDeskName(settings, 'team-dev#3')).toBe('Desk 3');
    expect(getDeskName(settings, LEAD_DESK_KEYS.patron)).toBe('Boss Desk');
  });
});
