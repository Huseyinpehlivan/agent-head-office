import { describe, expect, it } from 'vitest';
import {
  DEFAULT_OFFICE_SETTINGS,
  DEFAULT_TEAM_SECTIONS,
  getDefaultDeskName,
  getDeskName,
  LEAD_DESK_KEYS,
  teamDeskKey,
} from '../src/client/types/officeSettings';

describe('Ofis bölümleri ve masa adları', () => {
  it('varsayılan ekip bölümleri göreve göre adlandırılır', () => {
    expect(DEFAULT_TEAM_SECTIONS.length).toBeGreaterThanOrEqual(2);
    for (const s of DEFAULT_TEAM_SECTIONS) {
      expect(s.name.startsWith('Ajan Ekibi:')).toBe(true);
    }
    expect(DEFAULT_OFFICE_SETTINGS.mgmtSectionName).toBe('Yönetim');
  });

  it('ekip masası anahtarı bölüm kimliği ve masa numarasından oluşur', () => {
    expect(teamDeskKey('team-design', 1)).toBe('team-design#1');
    // 1. koltuk ekip müdürüne aittir, diğerleri Masa 1..3
    expect(getDefaultDeskName('team-design#1', 0)).toBe('1. Ekip Müdürü');
    expect(getDefaultDeskName('team-dev#1', 1)).toBe('2. Ekip Müdürü');
    expect(getDefaultDeskName('team-design#2')).toBe('Masa 1');
    expect(getDefaultDeskName('team-design#4')).toBe('Masa 3');
  });

  it('yönetim masalarının varsayılan adları doğru (direktör yok)', () => {
    expect('director' in LEAD_DESK_KEYS).toBe(false);
    expect(getDefaultDeskName(LEAD_DESK_KEYS.patron)).toBe('Patron Masası');
    expect(getDefaultDeskName(LEAD_DESK_KEYS.gm)).toBe('Genel Müdür Masası');
  });

  it('özel masa adı varsa onu, boşsa varsayılanı döndürür', () => {
    const settings = { deskNames: { 'team-dev#2': 'Backend Masası', 'team-dev#3': '   ' } };
    expect(getDeskName(settings, 'team-dev#2')).toBe('Backend Masası');
    expect(getDeskName(settings, 'team-dev#3')).toBe('Masa 2');
    expect(getDeskName(settings, LEAD_DESK_KEYS.patron)).toBe('Patron Masası');
  });
});
