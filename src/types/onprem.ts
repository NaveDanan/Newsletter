import type { Locale } from '@/locales/messages';

/** "internet" also covers articles saved before editions existed. */
export type NewsletterEdition = 'internet' | 'onprem';

export const NEWSLETTER_EDITIONS: NewsletterEdition[] = ['internet', 'onprem'];

export type LocalizedName = Record<Locale, string>;

export interface EditionSettings {
  names: Record<NewsletterEdition, LocalizedName>;
  /** The accent On-Prem pages use; null keeps each visitor's own accent. */
  onpremAccent: string | null;
}

export type BadgeKind = 'division' | 'field';

/** A predefined division or field image authors can place on an On-Prem cover. */
export interface OnPremBadge {
  id: string;
  kind: BadgeKind;
  nameHe: string;
  nameEn: string;
  imageUrl: string;
  /** The division a field belongs to; always empty for divisions. */
  divisionId: string;
  hidden: boolean;
  order: number;
}

/** "custom" is reserved for the third page type, defined later. */
export type OnPremPageType = 'wiki' | 'media' | 'custom';

export interface OnPremMediaItem {
  id: string;
  title: string;
  description: string;
  /** A YouTube link, a direct video URL, or empty when `fileName` is set. */
  url: string;
  /** A video uploaded to the page record. */
  fileName?: string;
}

export interface OnPremPage {
  id: string;
  type: OnPremPageType;
  title: string;
  summary: string;
  content: string;
  coverImage: string;
  media: OnPremMediaItem[];
  /** Uploaded video file name → URL. */
  mediaFileUrls: Record<string, string>;
  status: 'draft' | 'published';
  createdById: string;
  created: string;
  updated: string;
}

export interface OnPremCard {
  id: string;
  titleHe: string;
  titleEn: string;
  descriptionHe: string;
  descriptionEn: string;
  pageId: string;
  icon: string;
  color: string;
  /** An uploaded background image (data URL). When set it replaces the icon and color. */
  image: string;
  hidden: boolean;
  order: number;
}
