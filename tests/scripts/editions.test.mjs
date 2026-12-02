import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function load(file, context = {}) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, require: () => ({}), URL, ...context });
  return exports;
}

function memoryStorage() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), values };
}

test('edition settings keep both languages and fall back per missing name', () => {
  const { normalizeEditionSettings, DEFAULT_EDITION_SETTINGS } = load('src/lib/editions.ts');
  const settings = normalizeEditionSettings({ names: { onprem: { he: 'פנימי', en: '  ' } }, onpremAccent: '#123abc' });
  assert.equal(settings.names.onprem.he, 'פנימי');
  assert.equal(settings.names.onprem.en, DEFAULT_EDITION_SETTINGS.names.onprem.en, 'a blank name keeps the default');
  assert.deepEqual({ ...settings.names.internet }, { ...DEFAULT_EDITION_SETTINGS.names.internet });
  assert.equal(settings.onpremAccent, '#123abc');
  assert.equal(normalizeEditionSettings({ onpremAccent: null }).onpremAccent, null, 'null keeps visitor accents');
  assert.equal(normalizeEditionSettings({ onpremAccent: 'red' }).onpremAccent, DEFAULT_EDITION_SETTINGS.onpremAccent);
  assert.equal(normalizeEditionSettings(undefined).names.internet.en, DEFAULT_EDITION_SETTINGS.names.internet.en);
});

test('legacy articles without an edition belong to Internet', () => {
  const { normalizeEdition } = load('src/lib/editions.ts');
  assert.equal(normalizeEdition(''), 'internet');
  assert.equal(normalizeEdition(undefined), 'internet');
  assert.equal(normalizeEdition('onprem'), 'onprem');
  assert.equal(normalizeEdition('ONPREM'), 'internet');
});

test('the announcement returns each session until "Do not show this again"', () => {
  const localStorage = memoryStorage(), sessionStorage = memoryStorage();
  const editions = load('src/lib/editions.ts', { localStorage, sessionStorage });
  assert.equal(editions.shouldShowEditionAnnouncement(), true);
  editions.dismissEditionAnnouncement(false);
  assert.equal(editions.shouldShowEditionAnnouncement(), false, 'hidden for the rest of the session');
  sessionStorage.values.clear();
  assert.equal(editions.shouldShowEditionAnnouncement(), true, 'shown again in a new session');
  editions.dismissEditionAnnouncement(true);
  sessionStorage.values.clear();
  assert.equal(editions.shouldShowEditionAnnouncement(), false, 'never shown again once opted out');
});

test('media entries play uploads, YouTube links, and direct video URLs', () => {
  const { youtubeId, mediaEmbed } = load('src/lib/onprem-media.ts');
  assert.equal(youtubeId('https://www.youtube.com/watch?v=aircAruvnKk&t=10'), 'aircAruvnKk');
  assert.equal(youtubeId('https://youtu.be/aircAruvnKk'), 'aircAruvnKk');
  assert.equal(youtubeId('https://www.youtube.com/shorts/aircAruvnKk'), 'aircAruvnKk');
  assert.equal(youtubeId('https://example.com/watch?v=aircAruvnKk'), '');
  assert.equal(mediaEmbed({ url: 'https://youtu.be/aircAruvnKk' }, {}).kind, 'youtube');
  assert.equal(mediaEmbed({ url: 'https://videos.internal/intro.mp4' }, {}).src, 'https://videos.internal/intro.mp4');
  assert.equal(mediaEmbed({ url: '', fileName: 'a.mp4' }, { 'a.mp4': '/api/files/x/a.mp4' }).src, '/api/files/x/a.mp4');
  assert.equal(mediaEmbed({ url: 'javascript:alert(1)' }, {}).kind, 'none');
});

test('fields are listed under their division, unassigned fields last', () => {
  const { groupFieldsByDivision } = load('src/lib/editions.ts');
  const badge = (id, kind, divisionId = '') => ({ id, kind, divisionId, nameHe: id, nameEn: id, imageUrl: '', hidden: false, order: 0 });
  const groups = groupFieldsByDivision([
    badge('air', 'division'), badge('sea', 'division'), badge('land', 'division'),
    badge('ai', 'field', 'sea'), badge('cyber', 'field', 'air'), badge('infra', 'field', 'sea'),
    badge('legacy', 'field'), badge('orphan', 'field', 'deleted-division'),
  ]);
  // Arrays built inside the vm context fail strict equality, so copy them out.
  assert.deepEqual(Array.from(groups, (group) => group.division?.id ?? null), ['air', 'sea', null], 'divisions without fields are left out');
  assert.deepEqual(Array.from(groups[1].fields, (field) => field.id), ['ai', 'infra']);
  assert.deepEqual(Array.from(groups[2].fields, (field) => field.id), ['legacy', 'orphan']);
});
