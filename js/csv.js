import { toISO } from './dates.js';
import { formatRate } from './money.js';

export function decodeText(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1251').decode(buffer);
  }
}

// Рядки: [{ line, cells }], порожні пропущено
export function parseCsv(text, delimiter = ',') {
  const src = text.replace(/^\uFEFF/, '');
  const rows = [];
  let cells = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let start = 1;
  const endRow = () => {
    cells.push(cell);
    if (cells.length > 1 || cells[0].trim()) rows.push({ line: start, cells });
    cells = [];
    cell = '';
  };
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (ch === '\n') line += 1;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === delimiter) { cells.push(cell); cell = ''; } else if (ch === '\n' || (ch === '\r' && src[i + 1] !== '\n')) { endRow(); start = line; } else if (ch !== '\r') cell += ch;
  }
  if (cell || cells.length) endRow();
  return rows;
}

export const DELIMITERS = [',', ';', '\t', '|'];

export function guessDelimiter(text) {
  const width = (d) => parseCsv(text.slice(0, 4000), d)[0]?.cells.length ?? 0;
  return DELIMITERS.reduce((best, d) => (width(d) > width(best) ? d : best));
}

const MONEFY = ['date', 'account', 'category', 'amount', 'currency', 'converted amount', 'currency', 'description'];

export const isMonefy = (rows) => {
  const head = rows[0]?.cells.map((c) => c.trim().toLowerCase()) ?? [];
  return MONEFY.every((name, i) => head[i] === name);
};

export const MONEFY_MAPPING = { date: 0, account: 1, category: 2, amount: 3, currency: 4, note: 7, dateFormat: 'dmy', header: true };

const GUESSES = {
  date: /^(date|дата)/, amount: /^(amount|sum|сума|сумма)/, currency: /^(currency|валюта)/,
  category: /^(category|категор)/, note: /^(description|note|comment|опис|комент|нотат|примітк)/,
};

// Здогад для чужого CSV; користувач може все змінити. currency: номер колонки, 'UAH' або 'EUR'; -1 — немає
export function guessMapping(rows) {
  const head = rows[0]?.cells.map((c) => c.trim().toLowerCase()) ?? [];
  const find = (re) => head.findIndex((c) => re.test(c));
  const mapping = Object.fromEntries(Object.entries(GUESSES).map(([k, re]) => [k, find(re)]));
  return {
    ...mapping, account: -1, header: true,
    currency: mapping.currency >= 0 ? mapping.currency : 'UAH',
    dateFormat: guessDateFormat(rows, mapping.date),
  };
}

// Формат, у якому читається найбільше дат; за рівності — день першим
export function guessDateFormat(rows, column) {
  const sample = rows.slice(1, 200).map((r) => r.cells[column] ?? '');
  const hits = (format) => sample.filter((d) => parseDate(d, format)).length;
  return ['dmy', 'ymd', 'mdy'].reduce((best, f) => (hits(f) > hits(best) ? f : best));
}

export function parseDate(text, format) {
  const m = /^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})(?:[ T,].*)?$/.exec(text.trim());
  if (!m) return null;
  const [a, b, c] = m.slice(1);
  const [y, mo, d] = { dmy: [c, b, a], mdy: [c, a, b], ymd: [a, b, c] }[format];
  if (y.length !== 4 || Number(y) < 1900) return null;
  const iso = `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  return toISO(new Date(Number(y), mo - 1, Number(d))) === iso ? iso : null;
}

const cleanNumber = (text) => text.replace(/[\s\u00A0\u202F]/g, '').replace(/^[−–]/, '-');

// Десятковий знак файлу за однозначними числами: «12,5», «1 234.50». null, якщо таких немає або вони різні
export function decimalSign(values) {
  const signs = new Set();
  for (const v of values.map(cleanNumber)) {
    const both = /[.,].*([.,])\d+$/.exec(v);
    const m = /^[-+]?\d+([.,])\d{1,2}$/.exec(v);
    if (m) signs.add(m[1]);
    else if (both && v.includes('.') && v.includes(',')) signs.add(both[1]);
  }
  return signs.size === 1 ? [...signs][0] : null;
}

// Копійки зі знаком або null, якщо число неоднозначне («1,234» без підказки з файлу)
export function parseAmount(text, sign) {
  let v = cleanNumber(text);
  const decimal = sign ?? /^[-+]?\d+([.,])\d{1,2}$/.exec(v)?.[1] ?? (v.includes('.') && v.includes(',') ? v[Math.max(v.lastIndexOf('.'), v.lastIndexOf(','))] : null);
  if (decimal) {
    const group = decimal === ',' ? '.' : ',';
    if (v.includes(group)) {
      const whole = v.split(decimal)[0].replace(/^[-+]/, '');
      if (!new RegExp(`^\\d{1,3}(\\${group}\\d{3})+$`).test(whole)) return null;
      v = v.split(group).join('');
    }
    v = v.replace(decimal, '.');
  }
  if (!/^[-+]?\d+(\.\d+)?$/.test(v) || (!decimal && /[.,]/.test(v))) return null;
  const minor = Math.sign(Number(v)) * Math.round(Number((Math.abs(Number(v)) * 100).toFixed(4)));
  return Number.isSafeInteger(minor) ? minor : null;
}

// Для Excel з українськими налаштуваннями: «;» і десяткова кома
export function exportCsv(records, categories) {
  const names = new Map(categories.map((c) => [c.id, c.name]));
  // Текст, що починається як формула, Excel виконав би
  const text = (s) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
  const quote = (s) => (/[";\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);
  const amount = (r) => `${r.kind === 'expense' ? '-' : ''}${Math.floor(r.amount / 100)},${String(r.amount % 100).padStart(2, '0')}`;
  const rows = [...records].sort((a, b) => a.date.localeCompare(b.date) || a.created - b.created).map((r) => [
    r.date, r.kind === 'expense' ? 'Витрата' : 'Надходження', quote(text(names.get(r.categoryId) ?? '')), amount(r),
    r.currency, r.rate ? formatRate(r.rate) : '', quote(text(r.note)),
  ].join(';'));
  return `\uFEFF${['Дата;Тип;Категорія;Сума;Валюта;Курс;Опис', ...rows].join('\r\n')}\r\n`;
}
