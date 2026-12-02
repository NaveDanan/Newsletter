import { autodate, bool, email, file, json, number, text } from './schema-fields.mjs';
import { COMMUNITY_COLLECTION_SCHEMAS } from './community-schema.mjs';
import { ACCESS_TOKENS_SCHEMA } from './access-token-schema.mjs';
import { NOTIFICATION_COLLECTION_SCHEMAS } from './notification-schema.mjs';
import { ONPREM_COLLECTION_SCHEMAS } from './onprem-schema.mjs';

export const PROJECTS_SCHEMA = {
  name: 'projects',
  type: 'base',
  fields: [
    autodate('created', true, false),
    autodate('updated', true, true),
    text('title', 10000),
    text('description', 20000000),
    text('department'),
    text('devision'),
    text('field'),
    text('status'),
    bool('isVisibleInGantt'),
    json('gantt'),
    text('createdBy'),
    json('allowedUserIds'),
  ],
  listRule: '@request.auth.role = "admin" || @request.auth.role = "general_manager" || createdBy = @request.auth.id || allowedUserIds ~ @request.auth.id',
  viewRule: '@request.auth.role = "admin" || @request.auth.role = "general_manager" || createdBy = @request.auth.id || allowedUserIds ~ @request.auth.id',
  createRule: '@request.auth.id != ""',
  updateRule: '@request.auth.role = "admin" || @request.auth.role = "general_manager" || createdBy = @request.auth.id || allowedUserIds ~ @request.auth.id',
  deleteRule: '@request.auth.role = "admin" || @request.auth.role = "general_manager" || createdBy = @request.auth.id || allowedUserIds ~ @request.auth.id',
};

// Collection API writes follow the same policy as /api/newsletters: authoring
// roles create, an admin or the owning author updates, only an admin deletes.
// pb_hooks also limits non-superuser engagement edits to the caller's own id.
const HAS_NEWSLETTER_AUTHOR_ROLE = `(${['author', 'manager', 'general_manager', 'admin']
  .map((role) => `@request.auth.role = "${role}"`)
  .join(' || ')})`;
const CAN_READ_NEWSLETTER = `status = "published" || @request.auth.role = "admin" || (createdById = @request.auth.id && ${HAS_NEWSLETTER_AUTHOR_ROLE})`;

export const NEWSLETTERS_SCHEMA = {
  name: 'newsletters',
  type: 'base',
  fields: [
    autodate('created', true, false),
    autodate('updated', true, true),
    text('title', 10000),
    text('subtitle', 10000),
    text('content', 20000000),
    text('searchText', 20000000, { hidden: true }),
    text('excerpt', 20000000),
    text('author'),
    text('authorAvatar', 20000000),
    text('textAlignment', 20),
    // "" or "internet" is the Internet edition; "onprem" is the On-Prem edition.
    text('edition', 20),
    // Up to two onprem_badges ids shown over an On-Prem article cover.
    json('badges'),
    text('createdById'),
    text('publishedAt'),
    text('readTime'),
    text('coverImage', 20000000),
    file('presentationFiles', 25, 104857600, [
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.ms-powerpoint',
    ]),
    file('presentationPreviewFiles', 250, 20971520, [
      'image/png',
      'image/webp',
    ]),
    json('presentationPreviewManifest'),
    bool('hasAudio'),
    text('audioDuration'),
    number('likes'),
    number('comments'),
    number('shares'),
    text('status'),
    json('tags'),
    json('likedByUserIds'),
    json('bookmarkedByUserIds'),
    json('commentItems'),
    json('poll'),
    json('event'),
    text('notificationSentAt', 255, { hidden: true }),
    number('notificationRecipientCount', 0, { hidden: true, onlyInt: true }),
  ],
  listRule: CAN_READ_NEWSLETTER,
  viewRule: CAN_READ_NEWSLETTER,
  createRule: HAS_NEWSLETTER_AUTHOR_ROLE,
  updateRule: `@request.auth.role = "admin" || (createdById = @request.auth.id && ${HAS_NEWSLETTER_AUTHOR_ROLE})`,
  deleteRule: '@request.auth.role = "admin"',
};

export const NAVIGATION_LINKS_SCHEMA = {
  name: 'navigation_links',
  type: 'base',
  fields: [
    autodate('created', true, false),
    autodate('updated', true, true),
    text('dropdownId', 500),
    text('name', 1000),
    text('description', 5000),
    text('url', 200000),
    text('iconUrl', 200000),
    file('icon', 1, 10485760, [
      'image/png', 'image/jpeg', 'image/gif', 'image/svg+xml', 'image/webp',
    ]),
    bool('hidden'),
    number('order'),
  ],
  listRule: '',
  viewRule: '',
  createRule: '@request.auth.role = "admin"',
  updateRule: '@request.auth.role = "admin"',
  deleteRule: '@request.auth.role = "admin"',
};

export const NAV_DROPDOWNS_SCHEMA = {
  name: 'nav_dropdowns',
  type: 'base',
  fields: [
    autodate('created', true, false),
    autodate('updated', true, true),
    text('label', 1000),
    text('dotColor', 50),
    bool('hidden'),
    number('order'),
  ],
  listRule: '',
  viewRule: '',
  createRule: '@request.auth.role = "admin"',
  updateRule: '@request.auth.role = "admin"',
  deleteRule: '@request.auth.role = "admin"',
};

export const NEWSLETTER_SUBSCRIBERS_SCHEMA = {
  name: 'newsletter_subscribers',
  type: 'base',
  fields: [
    autodate('created', true, false),
    autodate('updated', true, true),
    email('email'),
    text('locale', 10),
    bool('isActive'),
    text('source', 100),
  ],
  indexes: [
    'CREATE UNIQUE INDEX idx_newsletter_subscribers_email ON newsletter_subscribers (LOWER(email))',
  ],
  listRule: '@request.auth.role = "manager" || @request.auth.role = "general_manager" || @request.auth.role = "admin"',
  viewRule: '@request.auth.role = "manager" || @request.auth.role = "general_manager" || @request.auth.role = "admin"',
  createRule: '@request.auth.role = "admin"',
  updateRule: '@request.auth.role = "admin"',
  deleteRule: '@request.auth.role = "admin"',
};

export const VALID_EMAIL_DOMAINS_SCHEMA = {
  name: 'valid_emails_domains',
  type: 'base',
  fields: [
    autodate('created', true, false),
    autodate('updated', true, true),
    text('domain', 255, { required: true }),
  ],
  indexes: [
    'CREATE UNIQUE INDEX idx_valid_emails_domains_domain ON valid_emails_domains (LOWER(domain))',
  ],
  listRule: '@request.auth.role = "admin"',
  viewRule: '@request.auth.role = "admin"',
  createRule: '@request.auth.role = "admin"',
  updateRule: '@request.auth.role = "admin"',
  deleteRule: '@request.auth.role = "admin"',
};

export const NEWSLETTER_UNSUBSCRIBES_SCHEMA = {
  name: 'newsletter_unsubscribes',
  type: 'base',
  fields: [
    autodate('created', true, false),
    autodate('updated', true, true),
    email('email'),
  ],
  indexes: [
    'CREATE UNIQUE INDEX idx_newsletter_unsubscribes_email ON newsletter_unsubscribes (LOWER(email))',
  ],
  listRule: '@request.auth.role = "admin"',
  viewRule: '@request.auth.role = "admin"',
  createRule: '@request.auth.role = "admin"',
  updateRule: '@request.auth.role = "admin"',
  deleteRule: '@request.auth.role = "admin"',
};

export const LINKS_SCHEMA = {
  name: 'links',
  type: 'base',
  fields: [
    autodate('created', true, false),
    autodate('updated', true, true),
    text('title', 1000, { required: true }),
    text('url', 200000, { required: true }),
    text('description', 10000),
    text('category', 500),
    text('iconUrl', 200000),
    file('icon', 1, 10485760, [
      'image/png', 'image/jpeg', 'image/gif', 'image/svg+xml', 'image/webp',
    ]),
    bool('hidden'),
    number('order'),
  ],
  listRule: '',
  viewRule: '',
  createRule: '@request.auth.role = "admin"',
  updateRule: '@request.auth.role = "admin"',
  deleteRule: '@request.auth.role = "admin"',
};

export const SCHEDULED_JOBS_SCHEMA = {
  name: 'scheduled_jobs',
  type: 'base',
  fields: [
    autodate('created', true, false),
    autodate('updated', true, true),
    text('key', 255, { required: true }),
    bool('enabled'),
    number('intervalMinutes', 60, { onlyInt: true }),
    number('maxNewsletters', 1, { onlyInt: true }),
    text('lastRunAt', 255),
    text('lastSuccessAt', 255),
    text('lastError', 2000000),
    json('lastResult'),
    text('updatedBy', 255),
  ],
  indexes: [
    'CREATE UNIQUE INDEX idx_scheduled_jobs_key ON scheduled_jobs (key)',
  ],
  listRule: '@request.auth.role = "admin"',
  viewRule: '@request.auth.role = "admin"',
  createRule: '@request.auth.role = "admin"',
  updateRule: '@request.auth.role = "admin"',
  deleteRule: '@request.auth.role = "admin"',
};

// Credentials and import checkpoints are only accessible through the admin-only hooks.
export const NEWSLETTER_IMPORT_JOBS_SCHEMA = {
  name: 'newsletter_import_jobs', type: 'base',
  fields: [
    autodate('created'), autodate('updated', true, true),
    text('key', 255, { required: true }), bool('enabled'), bool('autoPublish'),
    text('repositoryUrl', 4000), text('username', 1000), text('token', 10000, { hidden: true }),
    number('intervalMinutes', 60, { onlyInt: true }), text('updatedBy', 255),
    text('lastRunAt', 255), text('lastSuccessAt', 255), text('lastError', 10000), json('lastResult'),
    text('lockedUntil', 255),
  ],
  indexes: ['CREATE UNIQUE INDEX idx_newsletter_import_jobs_key ON newsletter_import_jobs (key)'],
  listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
};

export const NEWSLETTER_IMPORTS_SCHEMA = {
  name: 'newsletter_imports', type: 'base',
  fields: [autodate('created'), text('sourceKey', 64, { required: true }), text('sourceUrl', 8000), text('checksum', 64), json('newsletterIds')],
  indexes: ['CREATE UNIQUE INDEX idx_newsletter_imports_source_key ON newsletter_imports (sourceKey)'],
  listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
};

export const APP_COLLECTION_SCHEMAS = [
  ACCESS_TOKENS_SCHEMA,
  ...NOTIFICATION_COLLECTION_SCHEMAS,
  PROJECTS_SCHEMA,
  NEWSLETTERS_SCHEMA,
  NAVIGATION_LINKS_SCHEMA,
  NAV_DROPDOWNS_SCHEMA,
  NEWSLETTER_SUBSCRIBERS_SCHEMA,
  VALID_EMAIL_DOMAINS_SCHEMA,
  NEWSLETTER_UNSUBSCRIBES_SCHEMA,
  LINKS_SCHEMA,
  SCHEDULED_JOBS_SCHEMA,
  NEWSLETTER_IMPORT_JOBS_SCHEMA,
  NEWSLETTER_IMPORTS_SCHEMA,
  ...COMMUNITY_COLLECTION_SCHEMAS,
  ...ONPREM_COLLECTION_SCHEMAS,
];
