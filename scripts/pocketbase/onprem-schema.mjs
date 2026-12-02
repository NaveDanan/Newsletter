import { autodate, bool, file, json, number, text } from './schema-fields.mjs';

// The On-Prem edition shares the newsletters collection (see its `edition`
// field). These collections hold what only that edition has: the edition
// names and accent, the division/field image library, the homepage link
// cards, and the pages those cards open.

const IS_ADMIN = '@request.auth.role = "admin"';
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/svg+xml', 'image/webp'];
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'];

// One record per key. "editions" stores both edition names in Hebrew and
// English plus the On-Prem default accent; everyone reads it, admins write.
export const SITE_SETTINGS_SCHEMA = {
  name: 'site_settings',
  type: 'base',
  fields: [
    autodate('created', true, false),
    autodate('updated', true, true),
    text('key', 255, { required: true }),
    json('value'),
  ],
  indexes: ['CREATE UNIQUE INDEX idx_site_settings_key ON site_settings (key)'],
  listRule: '',
  viewRule: '',
  createRule: IS_ADMIN,
  updateRule: IS_ADMIN,
  deleteRule: IS_ADMIN,
};

// Authors choose article badges only from this admin-managed library.
export const ONPREM_BADGES_SCHEMA = {
  name: 'onprem_badges',
  type: 'base',
  fields: [
    autodate('created', true, false),
    autodate('updated', true, true),
    text('kind', 20),
    text('nameHe', 500),
    text('nameEn', 500),
    file('image', 1, 5242880, IMAGE_TYPES),
    // Every field belongs to one division; empty for divisions themselves.
    text('divisionId', 255),
    bool('hidden'),
    number('order'),
  ],
  listRule: '',
  viewRule: '',
  createRule: IS_ADMIN,
  updateRule: IS_ADMIN,
  deleteRule: IS_ADMIN,
};

// Page Builder pages. `type` is wiki, media, or custom (reserved for a page
// type that is not defined yet). Drafts are visible only to admins.
export const ONPREM_PAGES_SCHEMA = {
  name: 'onprem_pages',
  type: 'base',
  fields: [
    autodate('created', true, false),
    autodate('updated', true, true),
    text('type', 20),
    text('title', 2000),
    text('summary', 10000),
    text('content', 20000000),
    text('coverImage', 20000000),
    json('media'),
    file('mediaFiles', 50, 524288000, VIDEO_TYPES),
    text('status', 20),
    text('createdById', 255),
  ],
  listRule: `status = "published" || ${IS_ADMIN}`,
  viewRule: `status = "published" || ${IS_ADMIN}`,
  createRule: IS_ADMIN,
  updateRule: IS_ADMIN,
  deleteRule: IS_ADMIN,
};

// Homepage hyperlink cards that open Page Builder pages.
export const ONPREM_CARDS_SCHEMA = {
  name: 'onprem_cards',
  type: 'base',
  fields: [
    autodate('created', true, false),
    autodate('updated', true, true),
    text('titleHe', 1000),
    text('titleEn', 1000),
    text('descriptionHe', 5000),
    text('descriptionEn', 5000),
    text('pageId', 255),
    text('icon', 50),
    text('color', 20),
    // A background image (data URL) that replaces the icon and color.
    text('image', 20000000),
    bool('hidden'),
    number('order'),
  ],
  listRule: '',
  viewRule: '',
  createRule: IS_ADMIN,
  updateRule: IS_ADMIN,
  deleteRule: IS_ADMIN,
};

export const ONPREM_COLLECTION_SCHEMAS = [
  SITE_SETTINGS_SCHEMA,
  ONPREM_BADGES_SCHEMA,
  ONPREM_PAGES_SCHEMA,
  ONPREM_CARDS_SCHEMA,
];
