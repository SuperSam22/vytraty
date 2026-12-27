// Суми: цілі копійки або центи. Курс: гривень за 1 євро × 10000, теж ціле число.
export const SIGN = { UAH: '₴', EUR: '€' };
export const RATE_SCALE = 10000;
const NBSP = '\u00A0';

export function parseMinor(text) {
  const m = /^(\d+)(?:[.,](\d{0,2}))?$/.exec(String(text).trim());
  if (!m) return null;
  const minor = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(minor) ? minor : null;
}

export function formatNumber(minor) {
  const abs = Math.abs(minor);
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+$)/g, NBSP);
  const cents = abs % 100;
  return (minor < 0 ? '−' : '') + whole + (cents ? ',' + String(cents).padStart(2, '0') : '');
}

export const formatMoney = (minor, currency) => formatNumber(minor) + NBSP + SIGN[currency];

// null означає, що для перерахунку бракує курсу
export function convert(minor, from, to, rate) {
  if (from === to) return minor;
  if (!rate) return null;
  return from === 'EUR'
    ? Math.round((minor * rate) / RATE_SCALE)
    : Math.round((minor * RATE_SCALE) / rate);
}

export function parseRate(text) {
  const m = /^(\d{1,4})(?:[.,](\d{1,4}))?$/.exec(String(text).trim());
  if (!m) return null;
  return Number(m[1]) * RATE_SCALE + Number((m[2] ?? '').padEnd(4, '0')) || null;
}

export function formatRate(rate) {
  const cents = String(rate % RATE_SCALE).padStart(4, '0').replace(/0{1,2}$/, '');
  return `${Math.floor(rate / RATE_SCALE)},${cents}`;
}
