import type { AgentRole, CharacterStyle, CharacterType } from '@shared/types';
export type { AgentRole, CharacterStyle, CharacterType };
import type { Locale } from '../i18n';

export type ThemeMode = 'dark' | 'light';

export type CountryFlagCode = 'TR' | 'AZ' | 'KKTC' | 'DE' | 'GB' | 'US' | 'JP' | 'NONE';

export interface CharacterAssignment {
  agentId: string;
  characterType: CharacterType;
  roleTitle: AgentRole;
  customName: string | null;
  task?: string | null;
  taskCompleted?: boolean;
  /** Görünüm stili: classic (varsayılan) / matrix / jedi / trooper */
  characterStyle?: CharacterStyle;
}

/** Görev odaklı ajan ekibi bölümü (3D ofiste 4 masalık birleşik ada) */
export interface TeamSection {
  id: string;
  name: string;
  color: string;
}

export const DEFAULT_TEAM_SECTIONS: TeamSection[] = [
  { id: 'team-design', name: 'Agent Team: Design', color: '#a78bfa' },
  { id: 'team-dev', name: 'Agent Team: Engineering', color: '#34d399' },
  { id: 'team-test', name: 'Agent Team: QA & Testing', color: '#38bdf8' },
  { id: 'team-research', name: 'Agent Team: Research', color: '#f472b6' },
];

const LEGACY_TEAM_NAME_MAP: Record<string, string> = {
  'Ajan Ekibi: Tasarım': 'Agent Team: Design',
  'Ajan Ekibi: Geliştirme': 'Agent Team: Engineering',
  'Ajan Ekibi: Test & Kalite': 'Agent Team: QA & Testing',
  'Ajan Ekibi: Araştırma': 'Agent Team: Research',
};

export const SECTION_COLOR_PALETTE = ['#a78bfa', '#34d399', '#38bdf8', '#f472b6', '#fb923c', '#facc15', '#22d3ee', '#f87171'];

/** Sabit yönetim masalarının anahtarları */
export const LEAD_DESK_KEYS = {
  patron: 'desk-patron',
} as const;

/** Müdür masası anahtarı: k. açık CMD penceresinin (0 tabanlı) masası */
export function managerDeskKey(k: number): string {
  return `mgr#${k}`;
}

/** Ekip masası anahtarı: "<bölümId>#<masaNo>" (masa adı bölümle birlikte taşınır) */
export function teamDeskKey(sectionId: string, deskNo: number): string {
  return `${sectionId}#${deskNo}`;
}

/**
 * Default desk name:
 *  "desk-patron" → "Boss Desk", "mgr#k" → "Team Manager (k+1)", "<team>#n" → "Desk n"
 */
export function getDefaultDeskName(key: string, _slotIndex?: number): string {
  if (key === LEAD_DESK_KEYS.patron) return 'Boss Desk';
  const [prefix, rest] = key.split('#');
  const no = Number(rest);
  if (prefix === 'mgr' && Number.isFinite(no)) return `Team Manager ${no + 1}`;
  if (!no) return 'Desk';
  return `Desk ${no}`;
}

export function getDeskName(settings: Pick<OfficeSettings, 'deskNames'>, key: string, slotIndex?: number): string {
  const v = settings.deskNames?.[key];
  return v && v.trim() ? v.trim() : getDefaultDeskName(key, slotIndex);
}

/** Müdür adı + bölüm eşlemesi kalıcı slotu (pencere kapansa da ad/bölüm korunur) */
export interface ManagerProfile {
  name: string;
  sectionId?: string;
  /** Müdür karakter cinsiyeti (erkek / kadın) */
  gender?: CharacterType;
  /** Müdür karakter stili (klasik / matrix / jedi / trooper) */
  style?: CharacterStyle;
}

export interface OfficeSettings {
  officeName: string;
  /** Üst çubuk, sekme başlığı ve 3D tabela için ortak alt başlık */
  officeSubtitle: string;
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
  /** Patron bölümünün adı */
  mgmtSectionName: string;
  /** Ekip müdürleri bölümünün adı */
  mgrSectionName: string;
  /** Görev odaklı ekip bölümleri — dizideki sıra = 3D ofisteki yer */
  teamSections: TeamSection[];
  /** Masa adları (anahtar → ad) */
  deskNames: Record<string, string>;
  /** Ekip müdürü adları (CMD oturum kimliği → ad) */
  managerNames: Record<string, string>;
  /** Ekip müdürü (CMD oturum kimliği) → ekip bölümü sabit eşleme (pencere kapalıyaldı renk/numara değişmesin) */
  managerTeams: Record<string, string>;
  /** Kalıcı müdür slotları: kapanan pencerenin adı ve bölümü yeni pencereye geri verilir */
  managerProfiles: ManagerProfile[];
}

export const DEFAULT_CHARACTER_ASSIGNMENTS: CharacterAssignment[] = [
  {
    agentId: 'unified:main',
    characterType: 'male',
    roleTitle: 'generalManager',
    customName: 'Boss',
  },
];

export const DEFAULT_OFFICE_SETTINGS: OfficeSettings = {
  officeName: 'PehlivanCore HeadOffice',
  officeSubtitle: '',
  bossName: 'Boss',
  countryFlag: 'TR',
  bannerColor1: '#FDB912', // Gold
  bannerColor2: '#A90432', // Crimson
  theme: 'dark',
  locale: 'en',
  hourlyLimitUsd: 5,
  weeklyLimitUsd: 40,
  contextLimitTokens: 200_000,
  characterAssignments: [...DEFAULT_CHARACTER_ASSIGNMENTS],
  mgmtSectionName: 'Boss',
  mgrSectionName: 'Team Managers',
  teamSections: DEFAULT_TEAM_SECTIONS.map((s) => ({ ...s })),
  deskNames: {},
  managerNames: {},
  managerTeams: {},
  managerProfiles: [],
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

/** Oturum kimliğinden sabit, sıraya bağımlı olmayan bir renk indeksi üretir. */
export function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash = hash & hash; // 32-bit signed integer
  }
  return Math.abs(hash);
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
    const parsed = JSON.parse(raw) as Partial<OfficeSettings> & { signboardSubtitle?: unknown };
    const officeSubtitle =
      typeof parsed.officeSubtitle === 'string' && parsed.officeSubtitle.trim()
        ? parsed.officeSubtitle
        : typeof parsed.signboardSubtitle === 'string' && parsed.signboardSubtitle.trim()
          ? parsed.signboardSubtitle
          : '';
    const LEGACY_OFFICE_NAME_RE = /^(?:pehlivancore(?:-office)?|ar[ıi]tk\s+sanal\s+ofis|art[ıi]k\s+sanal\s+ofis)$/i;
    const LEGACY_BOSS_NAME_RE = /^(?:patron(?:\s+h[üu]seyin)?)$/i;
    const LEGACY_MGR_SECTION_RE = /^ekip\s+m[üu]d[üu]rleri$/i;

    return {
      officeName:
        typeof parsed.officeName === 'string' &&
        parsed.officeName.trim() &&
        !LEGACY_OFFICE_NAME_RE.test(parsed.officeName.trim())
          ? parsed.officeName
          : DEFAULT_OFFICE_SETTINGS.officeName,
      officeSubtitle,
      bossName:
        typeof parsed.bossName === 'string' &&
        parsed.bossName.trim() &&
        !LEGACY_BOSS_NAME_RE.test(parsed.bossName.trim())
          ? parsed.bossName
          : DEFAULT_OFFICE_SETTINGS.bossName,
      countryFlag: parsed.countryFlag ?? DEFAULT_OFFICE_SETTINGS.countryFlag,
      bannerColor1: normalizeHex(parsed.bannerColor1 ?? '', DEFAULT_OFFICE_SETTINGS.bannerColor1),
      bannerColor2: normalizeHex(parsed.bannerColor2 ?? '', DEFAULT_OFFICE_SETTINGS.bannerColor2),
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      locale: parsed.locale === 'tr' ? 'tr' : 'en',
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
        ? parsed.characterAssignments
            // Legacy "director" role migrated to manager; legacy personal default boss name migrated to Boss
            .map((a) => {
              let next =
                (a as { roleTitle?: string }).roleTitle === 'director'
                  ? { ...a, roleTitle: 'manager' as AgentRole }
                  : a;
              if (next.agentId === 'unified:main' && (next.customName === 'Hüseyin' || next.customName === 'Patron Hüseyin')) {
                next = { ...next, customName: 'Boss' };
              }
              return next;
            })
            .filter(
              (a): a is CharacterAssignment =>
                typeof a.agentId === 'string' &&
                a.agentId !== 'hermes-director' &&
                ['male', 'female', 'neutral'].includes(a.characterType) &&
                ['generalManager', 'manager', 'agent', 'subagent'].includes(a.roleTitle),
            )
        : DEFAULT_OFFICE_SETTINGS.characterAssignments,
      mgmtSectionName:
        typeof parsed.mgmtSectionName === 'string' &&
        parsed.mgmtSectionName.trim() &&
        !LEGACY_BOSS_NAME_RE.test(parsed.mgmtSectionName.trim())
          ? parsed.mgmtSectionName
          : DEFAULT_OFFICE_SETTINGS.mgmtSectionName,
      mgrSectionName:
        typeof parsed.mgrSectionName === 'string' &&
        parsed.mgrSectionName.trim() &&
        !LEGACY_MGR_SECTION_RE.test(parsed.mgrSectionName.trim())
          ? parsed.mgrSectionName
          : DEFAULT_OFFICE_SETTINGS.mgrSectionName,
      teamSections: (() => {
        const list = Array.isArray(parsed.teamSections)
          ? parsed.teamSections
              .filter(
                (s): s is TeamSection =>
                  !!s && typeof s.id === 'string' && typeof s.name === 'string' && typeof s.color === 'string'
              )
              .map((s) => ({
                ...s,
                name: LEGACY_TEAM_NAME_MAP[s.name.trim()] ?? s.name,
              }))
          : [];
        return list.length > 0 ? list : DEFAULT_TEAM_SECTIONS.map((s) => ({ ...s }));
      })(),
      deskNames:
        parsed.deskNames && typeof parsed.deskNames === 'object'
          ? Object.fromEntries(
              Object.entries(parsed.deskNames).filter(([, v]) => typeof v === 'string')
            ) as Record<string, string>
          : {},
      managerNames:
        parsed.managerNames && typeof parsed.managerNames === 'object'
          ? (Object.fromEntries(
              Object.entries(parsed.managerNames).filter(([, v]) => typeof v === 'string')
            ) as Record<string, string>)
          : {},
      managerTeams:
        parsed.managerTeams && typeof parsed.managerTeams === 'object'
          ? (Object.fromEntries(
              Object.entries(parsed.managerTeams).filter(([, v]) => typeof v === 'string')
            ) as Record<string, string>)
          : {},
      managerProfiles: Array.isArray(parsed.managerProfiles)
        ? (parsed.managerProfiles
            .filter(
              (p): p is ManagerProfile =>
                !!p && typeof p === 'object' && typeof (p as ManagerProfile).name === 'string'
            )
            .map((p) => ({
              name: p.name,
              ...(typeof p.sectionId === 'string' && p.sectionId ? { sectionId: p.sectionId } : {}),
              ...(p.gender === 'male' || p.gender === 'female' || p.gender === 'neutral'
                ? { gender: p.gender }
                : {}),
              ...(p.style === 'classic' || p.style === 'matrix' || p.style === 'jedi' || p.style === 'trooper'
                ? { style: p.style }
                : {}),
            })) as ManagerProfile[])
        : [],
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
