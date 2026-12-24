import { describe, expect, it } from 'vitest';
import {
  DEFAULT_OFFICE_SETTINGS,
  DEFAULT_TEAM_SECTIONS,
  getDefaultDeskName,
  getDeskName,
  LEAD_DESK_KEYS,
  managerDeskKey,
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
