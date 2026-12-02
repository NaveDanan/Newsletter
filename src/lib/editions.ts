import type { Locale } from '@/locales/messages';
import type { EditionSettings, LocalizedName, NewsletterEdition, OnPremBadge, OnPremCard } from '@/types/onprem';

export const DEFAULT_EDITION_SETTINGS: EditionSettings = {
  names: {
    internet: { en: 'Newsletter Internet', he: 'ניוזלטר אינטרנט' },
    onprem: { en: 'Newsletter On-Prem', he: 'ניוזלטר On-Prem' },
  },
  onpremAccent: '#00a3c4',
};

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function normalizeEdition(value: unknown): NewsletterEdition {
  return value === 'onprem' ? 'onprem' : 'internet';
}

function normalizeName(value: unknown, fallback: LocalizedName): LocalizedName {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const pick = (locale: Locale) => {
    const name = typeof source[locale] === 'string' ? (source[locale] as string).trim() : '';
    return name || fallback[locale];
  };
  return { en: pick('en'), he: pick('he') };
}

/** Stored settings may be partial or come from an older release. */
export function normalizeEditionSettings(raw: unknown): EditionSettings {
  const source = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const names = source.names && typeof source.names === 'object' ? source.names as Record<string, unknown> : {};
  const accent = source.onpremAccent;
  return {
    names: {
      internet: normalizeName(names.internet, DEFAULT_EDITION_SETTINGS.names.internet),
      onprem: normalizeName(names.onprem, DEFAULT_EDITION_SETTINGS.names.onprem),
    },
    onpremAccent: accent === null ? null : typeof accent === 'string' && HEX_COLOR.test(accent) ? accent : DEFAULT_EDITION_SETTINGS.onpremAccent,
  };
}

export function editionName(settings: EditionSettings, edition: NewsletterEdition, locale: Locale): string {
  return settings.names[edition][locale];
}

// Bilingual library content falls back to the other language when one is blank.
export function badgeName(badge: OnPremBadge, locale: Locale): string {
  return (locale === 'he' ? badge.nameHe : badge.nameEn) || badge.nameEn || badge.nameHe;
}

export interface DivisionFieldGroup {
  /** null collects fields whose division is missing or was deleted. */
  division: OnPremBadge | null;
  fields: OnPremBadge[];
}

/**
 * Fields grouped under their division, in library order. Divisions without
 * fields are left out; unassigned fields come last.
 */
export function groupFieldsByDivision(badges: OnPremBadge[]): DivisionFieldGroup[] {
  const divisions = badges.filter((badge) => badge.kind === 'division');
  const fields = badges.filter((badge) => badge.kind === 'field');
  const known = new Set(divisions.map((division) => division.id));
  const groups: DivisionFieldGroup[] = divisions
    .map((division) => ({ division, fields: fields.filter((field) => field.divisionId === division.id) }))
    .filter((group) => group.fields.length > 0);
  const unassigned = fields.filter((field) => !known.has(field.divisionId));
  return unassigned.length > 0 ? [...groups, { division: null, fields: unassigned }] : groups;
}

export function cardTitle(card: OnPremCard, locale: Locale): string {
  return (locale === 'he' ? card.titleHe : card.titleEn) || card.titleEn || card.titleHe;
}

export function cardDescription(card: OnPremCard, locale: Locale): string {
  return (locale === 'he' ? card.descriptionHe : card.descriptionEn) || card.descriptionEn || card.descriptionHe;
}

export function editionHomePath(edition: NewsletterEdition): string {
  return edition === 'onprem' ? '/onprem' : '/internet';
}

// Per-browser preferences. Storage can be unavailable (private mode, blocked
// site data); the defaults then apply for the visit.
const DEFAULT_EDITION_KEY = 'newsletter:default-edition';
const ANNOUNCEMENT_KEY = 'newsletter:editions-announcement:dismissed';
const ANNOUNCEMENT_SESSION_KEY = 'newsletter:editions-announcement:seen';
const listeners = new Set<() => void>();

export function readDefaultEdition(): NewsletterEdition {
  try { return normalizeEdition(localStorage.getItem(DEFAULT_EDITION_KEY)); } catch { return 'internet'; }
}

export function writeDefaultEdition(edition: NewsletterEdition): void {
  try { localStorage.setItem(DEFAULT_EDITION_KEY, edition); } catch { /* Applies for this visit only. */ }
  listeners.forEach((listener) => listener());
}

export function subscribeToDefaultEdition(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === DEFAULT_EDITION_KEY) listener(); };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(listener); window.removeEventListener('storage', onStorage); };
}

/** Shown once per session until the visitor ticks "Do not show this again". */
export function shouldShowEditionAnnouncement(): boolean {
  try {
    return localStorage.getItem(ANNOUNCEMENT_KEY) !== '1' && sessionStorage.getItem(ANNOUNCEMENT_SESSION_KEY) !== '1';
  } catch {
    return false;
  }
}

export function dismissEditionAnnouncement(permanently: boolean): void {
  try {
    sessionStorage.setItem(ANNOUNCEMENT_SESSION_KEY, '1');
    if (permanently) localStorage.setItem(ANNOUNCEMENT_KEY, '1');
  } catch { /* Storage is optional. */ }
}
