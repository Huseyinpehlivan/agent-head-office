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

describe('Ofis bölümleri ve masa adları', () => {
  it('varsayılan ekip bölümleri göreve göre adlandırılır', () => {
    expect(DEFAULT_TEAM_SECTIONS.length).toBeGreaterThanOrEqual(2);
    for (const s of DEFAULT_TEAM_SECTIONS) {
      expect(s.name.startsWith('Ajan Ekibi:')).toBe(true);
    }
    expect(DEFAULT_OFFICE_SETTINGS.mgmtSectionName).toBe('Patron');
    expect(DEFAULT_OFFICE_SETTINGS.mgrSectionName).toBe('Ekip Müdürleri');
  });

  describe('Ortak ofis alt başlığı geçişi', () => {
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

    it('mevcut ofis alt başlığını önceliklendirir ve eski alanı kayıttan kaldırır', () => {
      values.set(
        storageKey,
        JSON.stringify({ officeSubtitle: 'Ortak alt başlık', signboardSubtitle: 'Eski tabela yazısı' })
      );

      const settings = loadOfficeSettings();

      expect(settings.officeSubtitle).toBe('Ortak alt başlık');
      expect('signboardSubtitle' in settings).toBe(false);

      saveOfficeSettings(settings);
      const saved = JSON.parse(values.get(storageKey) ?? '{}') as Record<string, unknown>;
      expect(saved.officeSubtitle).toBe('Ortak alt başlık');
      expect(saved).not.toHaveProperty('signboardSubtitle');
    });

    it('boş ortak alt başlık varsa eski tabela yazısını taşır', () => {
      values.set(
        storageKey,
        JSON.stringify({ officeSubtitle: '  ', signboardSubtitle: 'Eski tabela yazısı' })
      );

      expect(loadOfficeSettings().officeSubtitle).toBe('Eski tabela yazısı');
    });
  });

  it('işçi masaları Masa 1..n, müdür masaları N. Ekip Müdürü olarak adlanır', () => {
    expect(teamDeskKey('team-design', 1)).toBe('team-design#1');
    expect(getDefaultDeskName('team-design#1')).toBe('Masa 1');
    expect(getDefaultDeskName('team-design#4')).toBe('Masa 4');
    expect(getDefaultDeskName('team-design#6')).toBe('Masa 6');
    expect(managerDeskKey(0)).toBe('mgr#0');
    expect(getDefaultDeskName(managerDeskKey(0))).toBe('1. Ekip Müdürü');
    expect(getDefaultDeskName(managerDeskKey(2))).toBe('3. Ekip Müdürü');
  });

  it('tek patron masası var (genel müdür / direktör yok)', () => {
    expect(Object.keys(LEAD_DESK_KEYS)).toEqual(['patron']);
    expect(getDefaultDeskName(LEAD_DESK_KEYS.patron)).toBe('Patron Masası');
  });

  it('özel masa adı varsa onu, boşsa varsayılanı döndürür', () => {
    const settings = { deskNames: { 'team-dev#2': 'Backend Masası', 'team-dev#3': '   ' } };
    expect(getDeskName(settings, 'team-dev#2')).toBe('Backend Masası');
    expect(getDeskName(settings, 'team-dev#3')).toBe('Masa 3');
    expect(getDeskName(settings, LEAD_DESK_KEYS.patron)).toBe('Patron Masası');
  });
});
