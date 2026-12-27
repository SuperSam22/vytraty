// Дати: локальні рядки YYYY-MM-DD, без переходу через UTC.
const MONTHS = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];
const MONTHS_OF = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
const pad = (n) => String(n).padStart(2, '0');

export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toISO(new Date());
export const monthOf = (iso) => iso.slice(0, 7);

export function shiftDay(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  return toISO(new Date(y, m - 1, d + days));
}

export function shiftMonth(month, step) {
  const [y, m] = month.split('-').map(Number);
  return toISO(new Date(y, m - 1 + step, 1)).slice(0, 7);
}

export function monthTitle(month) {
  const [y, m] = month.split('-');
  return { name: MONTHS[m - 1], year: y };
}

export function dayTitle(iso, now = today()) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = `${d} ${MONTHS_OF[m - 1]}`;
  if (iso === now) return `Сьогодні, ${date}`;
  if (iso === shiftDay(now, -1)) return `Учора, ${date}`;
  return String(y) === now.slice(0, 4) ? date : `${date} ${y}`;
}

export function isISODate(text) {
  if (!/^\d{4}-\d\d-\d\d$/.test(text)) return false;
  const [y, m, d] = text.split('-').map(Number);
  return y >= 1900 && toISO(new Date(y, m - 1, d)) === text;
}

export const daysBetween = (a, b) => {
  const [x, y] = [a, b].map((iso) => { const [yy, m, d] = iso.split('-').map(Number); return Date.UTC(yy, m - 1, d); });
  return Math.round((y - x) / 86400000);
};
