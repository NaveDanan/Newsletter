import type { RecordModel } from 'pocketbase';
import { getPocketBase } from './client';
import { cachedRead, readCache, readScope } from './read-cache';
import { DEFAULT_EDITION_SETTINGS, normalizeEditionSettings } from '@/lib/editions';
import type {
  BadgeKind,
  EditionSettings,
  OnPremBadge,
  OnPremCard,
  OnPremMediaItem,
  OnPremPage,
  OnPremPageType,
} from '@/types/onprem';

export const SITE_SETTINGS_COLLECTION = 'site_settings';
export const ONPREM_BADGES_COLLECTION = 'onprem_badges';
export const ONPREM_PAGES_COLLECTION = 'onprem_pages';
export const ONPREM_CARDS_COLLECTION = 'onprem_cards';
const EDITIONS_SETTINGS_KEY = 'editions';
const CACHE_PREFIX = 'onprem:';

// Every On-Prem read is cached under one prefix, so a mutation drops them all
// and notifies mounted views to read again.
const listeners = new Set<() => void>();

export function subscribeToOnPremChanges(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function notifyOnPremChange(): void {
  readCache.invalidate(readScope() + CACHE_PREFIX);
  listeners.forEach((listener) => listener());
}

function fileUrl(record: RecordModel, fileName: string): string {
  return fileName ? getPocketBase().files.getURL(record, fileName) : '';
}

function isNotFound(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'status' in error && (error as { status?: number }).status === 404);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

// ---------------------------------------------------------------------------
// Edition settings
// ---------------------------------------------------------------------------

export function fetchEditionSettings(force = false): Promise<EditionSettings> {
  return cachedRead(`${CACHE_PREFIX}settings`, async () => {
    try {
      const record = await getPocketBase().collection(SITE_SETTINGS_COLLECTION)
        .getFirstListItem(`key = "${EDITIONS_SETTINGS_KEY}"`, { requestKey: null });
      return normalizeEditionSettings(record['value']);
    } catch (error) {
      // Before an admin saves anything there is no record, and a deployment
      // whose schema has not synced yet answers 404 for the collection too.
      if (isNotFound(error)) return DEFAULT_EDITION_SETTINGS;
      throw error;
    }
  }, { force, maxAge: 300_000 });
}

export async function saveEditionSettings(settings: EditionSettings): Promise<EditionSettings> {
  const collection = getPocketBase().collection(SITE_SETTINGS_COLLECTION);
  const value = normalizeEditionSettings(settings);
  try {
    const existing = await collection.getFirstListItem(`key = "${EDITIONS_SETTINGS_KEY}"`, { requestKey: null });
    await collection.update(existing.id, { value }, { requestKey: null });
  } catch (error) {
    if (!isNotFound(error)) throw error;
    await collection.create({ key: EDITIONS_SETTINGS_KEY, value }, { requestKey: null });
  }
  notifyOnPremChange();
  return value;
}

// ---------------------------------------------------------------------------
// Division & field badge library
// ---------------------------------------------------------------------------

function mapBadge(record: RecordModel): OnPremBadge {
  return {
    id: record.id,
    kind: record['kind'] === 'field' ? 'field' : 'division',
    nameHe: asString(record['nameHe']),
    nameEn: asString(record['nameEn']),
    imageUrl: fileUrl(record, asString(record['image'])),
    divisionId: record['kind'] === 'field' ? asString(record['divisionId']) : '',
    hidden: Boolean(record['hidden']),
    order: typeof record['order'] === 'number' ? record['order'] : 0,
  };
}

export function fetchBadges(force = false): Promise<OnPremBadge[]> {
  return cachedRead(`${CACHE_PREFIX}badges`, async () => {
    try {
      const records = await getPocketBase().collection(ONPREM_BADGES_COLLECTION)
        .getFullList({ sort: 'kind,order,created', requestKey: null });
      return records.map(mapBadge);
    } catch (error) {
      if (isNotFound(error)) return [];
      throw error;
    }
  }, { force, maxAge: 300_000 });
}

export interface BadgeInput {
  kind: BadgeKind;
  nameHe: string;
  nameEn: string;
  divisionId: string;
  hidden: boolean;
  order: number;
  image?: File | null;
}

function badgeFormData(input: Partial<BadgeInput>): FormData {
  const data = new FormData();
  if (input.kind) data.append('kind', input.kind);
  if (input.nameHe !== undefined) data.append('nameHe', input.nameHe.trim());
  if (input.nameEn !== undefined) data.append('nameEn', input.nameEn.trim());
  if (input.divisionId !== undefined) data.append('divisionId', input.divisionId);
  if (input.hidden !== undefined) data.append('hidden', String(input.hidden));
  if (input.order !== undefined) data.append('order', String(input.order));
  if (input.image) data.append('image', input.image);
  return data;
}

export async function createBadge(input: BadgeInput): Promise<OnPremBadge> {
  const record = await getPocketBase().collection(ONPREM_BADGES_COLLECTION).create(badgeFormData(input), { requestKey: null });
  notifyOnPremChange();
  return mapBadge(record);
}

export async function updateBadge(id: string, input: Partial<BadgeInput>): Promise<OnPremBadge> {
  const record = await getPocketBase().collection(ONPREM_BADGES_COLLECTION).update(id, badgeFormData(input), { requestKey: null });
  notifyOnPremChange();
  return mapBadge(record);
}

export async function deleteBadge(id: string): Promise<void> {
  await getPocketBase().collection(ONPREM_BADGES_COLLECTION).delete(id, { requestKey: null });
  notifyOnPremChange();
}

// ---------------------------------------------------------------------------
// Page Builder pages
// ---------------------------------------------------------------------------

export const ONPREM_PAGE_TYPES: OnPremPageType[] = ['wiki', 'media', 'custom'];

function normalizePageType(value: unknown): OnPremPageType {
  return value === 'media' || value === 'custom' ? value : 'wiki';
}

function normalizeMedia(raw: unknown): OnPremMediaItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item, index): OnPremMediaItem[] => {
    if (!item || typeof item !== 'object') return [];
    const value = item as Record<string, unknown>;
    const url = asString(value.url).trim();
    const fileName = asString(value.fileName).trim();
    if (!url && !fileName) return [];
    return [{
      id: asString(value.id) || `media-${index + 1}`,
      title: asString(value.title),
      description: asString(value.description),
      url,
      ...(fileName ? { fileName } : {}),
    }];
  });
}

function mapPage(record: RecordModel): OnPremPage {
  const files = Array.isArray(record['mediaFiles']) ? record['mediaFiles'] as string[] : [];
  return {
    id: record.id,
    type: normalizePageType(record['type']),
    title: asString(record['title']),
    summary: asString(record['summary']),
    content: asString(record['content']),
    coverImage: asString(record['coverImage']),
    media: normalizeMedia(record['media']),
    mediaFileUrls: Object.fromEntries(files.map((name) => [name, fileUrl(record, name)])),
    status: record['status'] === 'published' ? 'published' : 'draft',
    createdById: asString(record['createdById']),
    created: asString(record['created']),
    updated: asString(record['updated']),
  };
}

export function fetchPages(force = false): Promise<OnPremPage[]> {
  return cachedRead(`${CACHE_PREFIX}pages`, async () => {
    try {
      const records = await getPocketBase().collection(ONPREM_PAGES_COLLECTION)
        .getFullList({ sort: '-updated', fields: 'id,collectionId,collectionName,type,title,summary,coverImage,status,createdById,created,updated', requestKey: null });
      return records.map(mapPage);
    } catch (error) {
      if (isNotFound(error)) return [];
      throw error;
    }
  }, { force, maxAge: 120_000 });
}

export function fetchPage(id: string, force = false): Promise<OnPremPage> {
  return cachedRead(`${CACHE_PREFIX}page:${id}`, async () => {
    const record = await getPocketBase().collection(ONPREM_PAGES_COLLECTION).getOne(id, { requestKey: null });
    return mapPage(record);
  }, { force, maxAge: 120_000 });
}

export type PageInput = Pick<OnPremPage, 'type' | 'title' | 'summary' | 'content' | 'coverImage' | 'media' | 'status'>;

export async function createPage(input: PageInput, createdById: string): Promise<OnPremPage> {
  const record = await getPocketBase().collection(ONPREM_PAGES_COLLECTION).create({ ...input, createdById }, { requestKey: null });
  notifyOnPremChange();
  return mapPage(record);
}

export async function updatePage(id: string, input: Partial<PageInput>): Promise<OnPremPage> {
  const record = await getPocketBase().collection(ONPREM_PAGES_COLLECTION).update(id, input, { requestKey: null });
  notifyOnPremChange();
  return mapPage(record);
}

export async function deletePage(id: string): Promise<void> {
  await getPocketBase().collection(ONPREM_PAGES_COLLECTION).delete(id, { requestKey: null });
  notifyOnPremChange();
}

/** Uploads one video to the page and returns the stored file name. */
export async function uploadPageVideo(id: string, file: File): Promise<{ page: OnPremPage; fileName: string }> {
  const collection = getPocketBase().collection(ONPREM_PAGES_COLLECTION);
  const before = await collection.getOne(id, { fields: 'mediaFiles', requestKey: null });
  const known = new Set(Array.isArray(before['mediaFiles']) ? before['mediaFiles'] as string[] : []);
  const data = new FormData();
  data.append('mediaFiles+', file);
  const record = await collection.update(id, data, { requestKey: null });
  const fileName = (record['mediaFiles'] as string[] | undefined ?? []).find((name) => !known.has(name));
  if (!fileName) throw new Error('The uploaded video was not stored.');
  notifyOnPremChange();
  return { page: mapPage(record), fileName };
}

// ---------------------------------------------------------------------------
// Homepage link cards
// ---------------------------------------------------------------------------

function mapCard(record: RecordModel): OnPremCard {
  return {
    id: record.id,
    titleHe: asString(record['titleHe']),
    titleEn: asString(record['titleEn']),
    descriptionHe: asString(record['descriptionHe']),
    descriptionEn: asString(record['descriptionEn']),
    pageId: asString(record['pageId']),
    icon: asString(record['icon']),
    color: asString(record['color']),
    image: asString(record['image']),
    hidden: Boolean(record['hidden']),
    order: typeof record['order'] === 'number' ? record['order'] : 0,
  };
}

export function fetchCards(force = false): Promise<OnPremCard[]> {
  return cachedRead(`${CACHE_PREFIX}cards`, async () => {
    try {
      const records = await getPocketBase().collection(ONPREM_CARDS_COLLECTION)
        .getFullList({ sort: 'order,created', requestKey: null });
      return records.map(mapCard);
    } catch (error) {
      if (isNotFound(error)) return [];
      throw error;
    }
  }, { force, maxAge: 300_000 });
}

export type CardInput = Omit<OnPremCard, 'id'>;

export async function createCard(input: CardInput): Promise<OnPremCard> {
  const record = await getPocketBase().collection(ONPREM_CARDS_COLLECTION).create(input, { requestKey: null });
  notifyOnPremChange();
  return mapCard(record);
}

export async function updateCard(id: string, input: Partial<CardInput>): Promise<OnPremCard> {
  const record = await getPocketBase().collection(ONPREM_CARDS_COLLECTION).update(id, input, { requestKey: null });
  notifyOnPremChange();
  return mapCard(record);
}

export async function deleteCard(id: string): Promise<void> {
  await getPocketBase().collection(ONPREM_CARDS_COLLECTION).delete(id, { requestKey: null });
  notifyOnPremChange();
}
