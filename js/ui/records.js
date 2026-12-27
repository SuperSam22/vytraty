import { h } from '../dom.js';
import { icon } from '../icons.js';
import { SIGN, formatMoney, convert } from '../money.js';
import { dayTitle, monthTitle } from '../dates.js';
import { badge } from './parts.js';

export const percent = (share) => (share > 0 && share < 0.01 ? '<1 %' : `${Math.round(share * 100)} %`);

export function monthSwitch(month, onMonth) {
  const title = monthTitle(month);
  return h('div', { className: 'month' },
    h('button', { className: 'icon-btn', 'aria-label': 'Попередній місяць', onclick: () => onMonth(-1) }, icon('caret-left')),
    h('h1', { 'aria-live': 'polite' }, title.name, ' ', h('span', {}, title.year)),
    h('button', { className: 'icon-btn', 'aria-label': 'Наступний місяць', onclick: () => onMonth(1) }, icon('caret-right')));
}

// Лише показ: записи лишаються у своїй валюті
export const currencySwitch = (shown, onSwitch) => h('button', { className: 'money-switch', 'aria-label': shown === 'UAH' ? 'Показати суми в євро' : 'Показати суми у гривні', onclick: onSwitch },
  h('span', {}, Object.entries(SIGN).map(([key, sign]) => h('i', { className: key === shown ? 'on' : '' }, sign))));

// Записи за днями, найновіші зверху
export function dayList(records, { cat, main, onEdit }) {
  const days = new Map();
  for (const r of [...records].sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created)) {
    if (days.has(r.date)) days.get(r.date).push(r); else days.set(r.date, [r]);
  }
  return [...days].map(([date, items]) => [
    h('h3', { className: 'day' }, dayTitle(date)),
    h('div', { className: 'card' }, items.map((r) => recordRow(r, cat(r.categoryId), main, onEdit))),
  ]);
}

function recordRow(r, c, main, onEdit) {
  const income = r.kind === 'income';
  const inMain = r.currency !== main ? convert(r.amount, r.currency, main, r.rate) : null;
  return h('button', { className: 'row', onclick: () => onEdit(r) }, badge(c),
    h('span', { className: 'row__main' }, h('span', { className: 'row__title' }, r.note || c.name), (r.note || r.photos) && h('small', { className: 'row__note' }, r.note && h('span', {}, c.name), r.photos && h('span', { className: 'row__photo', role: 'img', 'aria-label': `Фото: ${r.photos.length}` }, icon('image', 16), r.photos.length > 1 && r.photos.length))),
    h('span', { className: 'row__end' },
      h('b', { className: income ? 'in' : '' }, (income ? '+' : '−') + formatMoney(r.amount, r.currency)),
      inMain != null && h('small', {}, formatMoney(inMain, main))));
}
