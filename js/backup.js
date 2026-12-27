import { isISODate } from './dates.js';
import { SIGN } from './money.js';
import { COLORS } from './categories.js';

import { fromBase64, toBase64 } from './photos.js';

export const SCHEMA = 2; // 2: додано фото
const APP = 'vytraty-expense-tracker';
const LOCAL = ['lastBackup', 'remindAfter', 'rateInfo', 'shown']; // стосуються цього телефона, а не даних

// Частини файлу: фото окремо, щоб не будувати один величезний рядок
export function makeBackup(data, photos, theme, now = new Date()) {
  const have = new Set(photos.map((p) => p.id));
  const records = data.records.map((r) => (r.photos ? withPhotos(r, r.photos.filter((id) => have.has(id))) : r));
  const head = JSON.stringify({
    app: APP, schema: SCHEMA, exportedAt: now.toISOString(), theme, records, categories: data.categories,
    settings: data.settings.filter((s) => !LOCAL.includes(s.key)), deletedImports: data.deletedImports,
  }, null, 1);
  return [head.slice(0, -2), ',\n "photos": [', ...photos.map((p, i) => `${i ? ',' : ''}\n${JSON.stringify({ id: p.id, type: p.type, data: toBase64(p.bytes) })}`), '\n]\n}'];
}

export function withPhotos(record, ids) {
  const { photos, ...rest } = record;
  return ids.length ? { ...rest, photos: ids } : rest;
}

const text = (v, max) => typeof v === 'string' && v.length <= max;
const positive = (v) => Number.isSafeInteger(v) && v > 0;
const kind = (v) => v === 'expense' || v === 'income';
const SETTINGS = { main: (v) => Object.hasOwn(SIGN, v), rate: positive, rateAuto: (v) => typeof v === 'boolean', helper: (v) => typeof v === 'boolean' };

function check(ok, message) { if (!ok) throw new Error(message); }

function unique(list, key, what) {
  check(new Set(list.map((x) => x[key])).size === list.length, `У копії повторюються ${what}.`);
}

// Повертає перевірені дані або кидає помилку з поясненням. Поточних даних не торкається
export function readBackup(source) {
  let raw;
  try { raw = JSON.parse(source.replace(/^\uFEFF/, '')); } catch { throw new Error('Файл пошкоджений або це не JSON.'); }
  check(raw && typeof raw === 'object' && raw.app === APP, 'Це не резервна копія цього застосунку.');
  check(positive(raw.schema), 'У копії немає версії.');
  check(raw.schema <= SCHEMA, 'Копію зроблено новішою версією застосунку. Спершу онови його.');
  for (const k of ['records', 'categories', 'settings', 'deletedImports']) check(Array.isArray(raw[k]) && raw[k].every((x) => x && typeof x === 'object'), 'Копія неповна.');

  const categories = raw.categories.map((c) => {
    check(text(c.id, 80) && c.id && kind(c.kind) && text(c.name, 40) && c.name.trim() && text(c.icon, 40) && Object.hasOwn(COLORS, c.color), 'У копії є пошкоджена категорія.');
    return { id: c.id, kind: c.kind, name: c.name, icon: c.icon, color: c.color };
  });
  unique(categories, 'id', 'категорії');
  for (const k of ['expense', 'income']) check(categories.some((c) => c.kind === k), 'У копії бракує категорій.');
  const kinds = new Map(categories.map((c) => [c.id, c.kind]));

  // У копіях першої версії фото ще не було
  const list = raw.schema < 2 ? [] : raw.photos;
  check(Array.isArray(list), 'Копія неповна.');
  const photos = list.map((p) => {
    check(p && text(p.id, 80) && p.id && p.type === 'image/jpeg' && typeof p.data === 'string', 'У копії пошкоджене фото.');
    let bytes;
    try { bytes = fromBase64(p.data); } catch { throw new Error('У копії пошкоджене фото.'); }
    const start = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
    check(start[0] === 0xFF && start[1] === 0xD8, 'У копії пошкоджене фото.');
    return { id: p.id, type: p.type, bytes };
  });
  unique(photos, 'id', 'фото');
  const free = new Set(photos.map((p) => p.id)); // кожне фото належить рівно одному запису

  const records = raw.records.map((r, i) => {
    const ok = text(r.id, 80) && r.id && kind(r.kind) && positive(r.amount) && Object.hasOwn(SIGN, r.currency)
      && (r.rate === null || positive(r.rate)) && typeof r.date === 'string' && isISODate(r.date)
      && kinds.get(r.categoryId) === r.kind && typeof r.note === 'string' && Number.isFinite(r.created)
      && (r.photos === undefined || (Array.isArray(r.photos) && r.photos.length > 0 && r.photos.every((id) => free.delete(id))))
      && (r.importKey === undefined || typeof r.importKey === 'string');
    check(ok, `У копії пошкоджений запис № ${i + 1}.`);
    const { id, amount, currency, rate, date, categoryId, note, created, importKey } = r;
    return { id, kind: r.kind, amount, currency, rate, date, categoryId, note, created, ...(importKey === undefined ? {} : { importKey }), ...(r.photos ? { photos: r.photos } : {}) };
  });
  unique(records, 'id', 'записи');
  check(free.size === 0, 'У копії є фото без запису.');

  const settings = raw.settings.filter((s) => Object.hasOwn(SETTINGS, s.key)).map((s) => {
    check(SETTINGS[s.key](s.value), 'У копії пошкоджені налаштування.');
    return { key: s.key, value: s.value };
  });
  unique(settings, 'key', 'налаштування');
  const deletedImports = raw.deletedImports.map((x) => {
    check(typeof x.key === 'string' && positive(x.count), 'У копії пошкоджена історія імпорту.');
    return { key: x.key, count: x.count };
  });
  unique(deletedImports, 'key', 'дані імпорту');
  const theme = ['light', 'dark', 'system'].includes(raw.theme) ? raw.theme : 'system';
  return { theme, photos, data: { records, categories, settings, deletedImports } };
}
