import { parseDate, parseAmount, decimalSign } from './csv.js';
import { DEFAULT_CATEGORIES, findCategory, newCategory, newId, normalizeText } from './categories.js';
import { SIGN } from './money.js';

const MONEFY_NAMES = {
  food: 'Продукти', house: 'Дім', bills: 'Рахунки', communications: 'Зв\u02BCязок', transport: 'Транспорт', car: 'Авто', taxi: 'Таксі',
  health: 'Здоров\u02BCя', sports: 'Спорт', clothes: 'Одяг', entertainment: 'Розваги', 'eating out': 'Кафе', gifts: 'Подарунки',
  salary: 'Зарплата', deposits: 'Депозити',
};

// Рядок файлу → { row } або { error }
function readRow({ line, cells }, map, sign) {
  const cell = (i) => (i >= 0 ? (cells[i] ?? '').trim() : '');
  const fail = (reason) => ({ error: { line, reason } });
  const date = parseDate(cell(map.date), map.dateFormat);
  if (!date) return fail(cell(map.date) ? `незрозуміла дата «${cell(map.date)}»` : 'немає дати');
  const minor = parseAmount(cell(map.amount), sign);
  if (minor === null) return fail(cell(map.amount) ? `незрозуміла сума «${cell(map.amount)}»` : 'немає суми');
  if (minor === 0) return fail('сума дорівнює нулю');
  const code = typeof map.currency === 'number' ? cell(map.currency).toUpperCase() : map.currency;
  const currency = { '₴': 'UAH', 'ГРН': 'UAH', '€': 'EUR' }[code] ?? code;
  if (!Object.hasOwn(SIGN, currency)) return fail(code ? `валюта «${code}» не підтримується` : 'немає валюти');
  const category = cell(map.category) || 'Без категорії';
  const note = cell(map.note);
  return {
    row: {
      line, date, currency, category, note, amount: Math.abs(minor), kind: minor < 0 ? 'expense' : 'income',
      // Оригінальні поля файлу: зміни в застосунку на ключ не впливають
      importKey: JSON.stringify([date, cell(map.account), category, minor, currency, note]),
    },
  };
}

// Що зміниться після імпорту. Нічого не записує
export function planImport(rows, map, data) {
  const body = map.header ? rows.slice(1) : rows;
  const sign = decimalSign(body.map((r) => (r.cells[map.amount] ?? '').trim()));
  const fresh = [];
  const errors = [];
  let existing = 0;
  // Скільки однакових рядків уже було імпортовано, разом із видаленими
  const known = new Map(data.deletedImports.map((x) => [x.key, x.count]));
  for (const r of data.records) if (r.importKey) known.set(r.importKey, (known.get(r.importKey) ?? 0) + 1);
  for (const item of body) {
    const { row, error } = readRow(item, map, sign);
    if (error) { errors.push(error); continue; }
    const left = known.get(row.importKey) ?? 0;
    if (left > 0) { known.set(row.importKey, left - 1); existing += 1; } else fresh.push(row);
  }
  return { fresh, existing, errors, newCategories: namesToCreate(fresh, data.categories) };
}

function resolveCategory(categories, kind, original) {
  const name = MONEFY_NAMES[original.toLowerCase()] ?? original;
  const byName = findCategory(categories, kind, name);
  if (byName) return byName;
  // Стандартну категорію могли перейменувати: шукаємо її за незмінним id
  const standard = findCategory(DEFAULT_CATEGORIES, kind, name);
  return standard && categories.find((c) => c.id === standard.id);
}

function namesToCreate(rows, categories) {
  const names = new Map();
  for (const r of rows) {
    if (resolveCategory(categories, r.kind, r.category)) continue;
    const name = MONEFY_NAMES[r.category.toLowerCase()] ?? r.category;
    names.set(`${r.kind} ${normalizeText(name.slice(0, 40))}`, name.slice(0, 40));
  }
  return [...names.values()];
}

export function buildImport(plan, data, rate, now = Date.now()) {
  const categories = [...data.categories];
  const added = [];
  const records = plan.fresh.map((row, i) => {
    let c = resolveCategory(categories, row.kind, row.category) ?? findCategory(categories, row.kind, row.category.slice(0, 40));
    if (!c) {
      const name = MONEFY_NAMES[row.category.toLowerCase()] ?? row.category;
      const standard = findCategory(DEFAULT_CATEGORIES, row.kind, name);
      c = standard ? { ...standard } : newCategory(categories, row.kind, name);
      categories.push(c);
      added.push(c);
    }
    return {
      id: newId(), kind: row.kind, amount: row.amount, currency: row.currency, rate: rate ?? null, date: row.date,
      categoryId: c.id, note: row.note, created: now + i, importKey: row.importKey,
    };
  });
  return { put: { records, categories: added } };
}

const CRYPTO = /фюч|дроп|прокрут|скальп|стейкінг|бінанс|binance|(^|[^\p{L}])(окх|okx)/u;

export const looksLikeCrypto = (note) => CRYPTO.test(normalizeText(note));

const isCrypto = (c) => normalizeText(c.name) === 'крипто' || c.id.endsWith('-crypto');

export function cryptoCandidates(records, categories) {
  const crypto = new Set(categories.filter(isCrypto).map((c) => c.id));
  return records.filter((r) => looksLikeCrypto(r.note) && !crypto.has(r.categoryId));
}

export function moveToCrypto(records, categories) {
  const added = [];
  const target = (kind) => {
    let c = [...categories, ...added].find((x) => x.kind === kind && isCrypto(x));
    if (!c) { c = DEFAULT_CATEGORIES.find((x) => x.id === `${kind}-crypto`); added.push(c); }
    return c.id;
  };
  return { put: { records: records.map((r) => ({ ...r, categoryId: target(r.kind) })), categories: added } };
}
