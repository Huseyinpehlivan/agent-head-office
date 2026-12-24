import type { AgentRole, CharacterType } from '@shared/types';
export type { AgentRole, CharacterType };
import type { Locale } from '../i18n';

export type ThemeMode = 'dark' | 'light';

export type CountryFlagCode = 'TR' | 'AZ' | 'KKTC' | 'DE' | 'GB' | 'US' | 'JP' | 'NONE';

export interface CharacterAssignment {
  agentId: string;
  characterType: CharacterType;
  roleTitle: AgentRole;
  customName: string | null;
  task?: string | null;
}

export interface OfficeSettings {
  officeName: string;
  bossName: string;
  countryFlag: CountryFlagCode;
  bannerColor1: string;
  bannerColor2: string;
  theme: ThemeMode;
  locale: Locale;
  hourlyLimitUsd: number;
  weeklyLimitUsd: number;
  contextLimitTokens: number;
  /** Ajan bazlı karakter ve rol atamaları */
  characterAssignments: CharacterAssignment[];
}

export const DEFAULT_CHARACTER_ASSIGNMENTS: CharacterAssignment[] = [
  {
    agentId: 'unified:main',
    characterType: 'male',
    roleTitle: 'generalManager',
    customName: 'Hüseyin',
  },
  {
    agentId: 'hermes-director',
    characterType: 'female',
    roleTitle: 'director',
    customName: 'Hermes Büşra',
  },
];

export const DEFAULT_OFFICE_SETTINGS: OfficeSettings = {
  officeName: 'PehlivanCore',
  bossName: 'Patron Hüseyin',
  countryFlag: 'TR',
  bannerColor1: '#FDB912', // Sarı
  bannerColor2: '#A90432', // Kırmızı
  theme: 'dark',
  locale: 'tr',
  hourlyLimitUsd: 5,
  weeklyLimitUsd: 40,
  contextLimitTokens: 200_000,
  characterAssignments: [...DEFAULT_CHARACTER_ASSIGNMENTS],
};

export const COUNTRY_FLAG_OPTIONS: Array<{ code: CountryFlagCode; labelTr: string; labelEn: string }> = [
  { code: 'TR', labelTr: '🇹🇷 Türkiye', labelEn: '🇹🇷 Türkiye' },
  { code: 'AZ', labelTr: '🇦🇿 Azerbaycan', labelEn: '🇦🇿 Azerbaijan' },
  { code: 'KKTC', labelTr: '🇨🇾 KKTC', labelEn: 'Northern Cyprus' },
  { code: 'DE', labelTr: '🇩🇪 Almanya', labelEn: '🇩🇪 Germany' },
  { code: 'GB', labelTr: '🇬🇧 Birleşik Krallık', labelEn: '🇬🇧 United Kingdom' },
  { code: 'US', labelTr: '🇺🇸 ABD', labelEn: '🇺🇸 United States' },
  { code: 'JP', labelTr: '🇯🇵 Japonya', labelEn: '🇯🇵 Japan' },
  { code: 'NONE', labelTr: 'Bayrak Gizle', labelEn: 'Hide Flag' },
];

export const BANNER_PRESETS: Array<{ nameTr: string; nameEn: string; c1: string; c2: string }> = [
  { nameTr: 'Sarı - Kırmızı', nameEn: 'Yellow - Red', c1: '#FDB912', c2: '#A90432' },
  { nameTr: 'Sarı - Lacivert', nameEn: 'Yellow - Navy', c1: '#FFED00', c2: '#00205B' },
  { nameTr: 'Siyah - Beyaz', nameEn: 'Black - White', c1: '#111827', c2: '#F8FAFC' },
  { nameTr: 'Bordo - Mavi', nameEn: 'Claret - Blue', c1: '#800020', c2: '#38BDF8' },
  { nameTr: 'Camgöbeği - İndigo', nameEn: 'Cyan - Indigo', c1: '#22D3EE', c2: '#4F46E5' },
  { nameTr: 'Zümrüt - Altın', nameEn: 'Emerald - Gold', c1: '#10B981', c2: '#F59E0B' },
];

const STORAGE_KEY = 'claude-pulse-office-settings-v2';

export function isValidHexColor(val: string): boolean {
  return /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(val.trim());
}

export function normalizeHex(val: string, fallback: string): string {
  const cleaned = val.trim().startsWith('#') ? val.trim() : `#${val.trim()}`;
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [, r, g, b] = cleaned;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function loadOfficeSettings(): OfficeSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_OFFICE_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<OfficeSettings>;
    return {
      officeName:
        typeof parsed.officeName === 'string' && parsed.officeName.trim()
          ? parsed.officeName
          : DEFAULT_OFFICE_SETTINGS.officeName,
      bossName:
        typeof parsed.bossName === 'string' && parsed.bossName.trim()
          ? parsed.bossName
          : DEFAULT_OFFICE_SETTINGS.bossName,
      countryFlag: parsed.countryFlag ?? DEFAULT_OFFICE_SETTINGS.countryFlag,
      bannerColor1: normalizeHex(parsed.bannerColor1 ?? '', DEFAULT_OFFICE_SETTINGS.bannerColor1),
      bannerColor2: normalizeHex(parsed.bannerColor2 ?? '', DEFAULT_OFFICE_SETTINGS.bannerColor2),
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      locale: parsed.locale === 'en' ? 'en' : 'tr',
      hourlyLimitUsd:
        typeof parsed.hourlyLimitUsd === 'number' && parsed.hourlyLimitUsd > 0
          ? parsed.hourlyLimitUsd
          : DEFAULT_OFFICE_SETTINGS.hourlyLimitUsd,
      weeklyLimitUsd:
        typeof parsed.weeklyLimitUsd === 'number' && parsed.weeklyLimitUsd > 0
          ? parsed.weeklyLimitUsd
          : DEFAULT_OFFICE_SETTINGS.weeklyLimitUsd,
      contextLimitTokens:
        typeof parsed.contextLimitTokens === 'number' && parsed.contextLimitTokens >= 32_000
          ? parsed.contextLimitTokens
          : DEFAULT_OFFICE_SETTINGS.contextLimitTokens,
      characterAssignments: Array.isArray(parsed.characterAssignments)
        ? parsed.characterAssignments.filter(
            (a): a is CharacterAssignment =>
              typeof a.agentId === 'string' &&
              ['male', 'female', 'neutral'].includes(a.characterType) &&
              ['director', 'generalManager', 'manager', 'agent', 'subagent'].includes(
                a.roleTitle,
              ),
          )
        : DEFAULT_OFFICE_SETTINGS.characterAssignments,
    };
  } catch {
    return { ...DEFAULT_OFFICE_SETTINGS };
  }
}

export function saveOfficeSettings(settings: OfficeSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}
