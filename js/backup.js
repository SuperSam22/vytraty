import { isISODate } from './dates.js';
import { SIGN } from './money.js';
import { COLORS } from './categories.js';

export const SCHEMA = 1;
const APP = 'vytraty-expense-tracker';
const LOCAL = ['lastBackup', 'remindAfter']; // стосуються цього телефона, а не даних

export const makeBackup = (data, theme, now = new Date()) => JSON.stringify({
  app: APP, schema: SCHEMA, exportedAt: now.toISOString(), theme,
  records: data.records, categories: data.categories,
  settings: data.settings.filter((s) => !LOCAL.includes(s.key)), deletedImports: data.deletedImports,
}, null, 1);

const text = (v, max) => typeof v === 'string' && v.length <= max;
const positive = (v) => Number.isSafeInteger(v) && v > 0;
const kind = (v) => v === 'expense' || v === 'income';
const SETTINGS = { main: (v) => Object.hasOwn(SIGN, v), rate: positive, helper: (v) => typeof v === 'boolean' };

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

  const records = raw.records.map((r, i) => {
    const ok = text(r.id, 80) && r.id && kind(r.kind) && positive(r.amount) && Object.hasOwn(SIGN, r.currency)
      && (r.rate === null || positive(r.rate)) && typeof r.date === 'string' && isISODate(r.date)
      && kinds.get(r.categoryId) === r.kind && typeof r.note === 'string' && Number.isFinite(r.created)
      && (r.importKey === undefined || typeof r.importKey === 'string');
    check(ok, `У копії пошкоджений запис № ${i + 1}.`);
    const { id, amount, currency, rate, date, categoryId, note, created, importKey } = r;
    return { id, kind: r.kind, amount, currency, rate, date, categoryId, note, created, ...(importKey === undefined ? {} : { importKey }) };
  });
  unique(records, 'id', 'записи');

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
  return { theme, data: { records, categories, settings, deletedImports } };
}
