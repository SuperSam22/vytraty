import { h } from '../dom.js';
import { icon } from '../icons.js';
import { SIGN, parseMinor, formatNumber, formatMoney, formatRate, convert } from '../money.js';
import { today, shiftDay, dayTitle } from '../dates.js';
import { photoImage } from '../photos.js';
import { badge, segmented } from './parts.js';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'];
const TITLES = { expense: 'Витрата', income: 'Надходження' };

// record є лише під час редагування
export const newDraft = (kind, currency, category = null) => ({ kind, category, text: '', currency, note: '', date: today(), photos: [], record: null });

export const editDraft = (record, category, photos) => ({
  kind: record.kind, category, text: minorToText(record.amount), currency: record.currency, note: record.note, date: record.date, photos, record,
});

const minorToText = (minor) => `${Math.floor(minor / 100)}${minor % 100 ? `,${String(minor % 100).padStart(2, '0')}` : ''}`;

export const draftAmount = (draft) => parseMinor(draft.text) ?? 0;

export function pressKey(text, key) {
  if (key === 'del') return text.slice(0, -1);
  if (key === ',') return text.includes(',') ? text : (text || '0') + ',';
  if (/,\d\d$/.test(text)) return text;
  if (!text.includes(',') && text.length >= 9) return text;
  return text === '0' ? key : text + key;
}

function shownAmount(text) {
  const [whole, cents] = text.split(',');
  return formatNumber(Number(whole || 0) * 100) + (cents == null ? '' : `,${cents}`);
}

export function amountScreen(draft, { main, rate }, on) {
  const amount = h('div', { className: 'add__amount' });
  const currency = h('div', { className: 'add__currency' });
  const submit = h('button', { className: 'btn btn--main', onclick: () => (draft.category ? on.save() : on.pick()) });
  const usedRate = draft.record?.rate ?? rate;
  const update = () => {
    const shown = `${shownAmount(draft.text)}\u00A0${SIGN[draft.currency]}`;
    const other = draft.currency !== main ? convert(draftAmount(draft), draft.currency, main, usedRate) : null;
    amount.replaceChildren(
      h('output', { className: draft.text ? '' : 'zero', style: { '--len': Math.max(shown.length, 5) }, 'aria-live': 'polite' }, shown),
      h('small', {}, other ? `${formatMoney(other, main)} за курсом ${formatRate(usedRate)}` : ''));
    currency.replaceChildren(segmented('Валюта', [['UAH', '₴', 'Гривня'], ['EUR', '€', 'Євро']], draft.currency, (c) => { draft.currency = c; update(); }));
    submit.disabled = draftAmount(draft) === 0;
    submit.textContent = draft.record ? 'Зберегти зміни' : draft.category ? `Додати в «${draft.category.name}»` : 'Вибрати категорію';
  };
  const press = (key) => { draft.text = pressKey(draft.text, key); update(); };
  update();

  const dateText = h('span', {}, dateLabel(draft.date));
  return h('main', {
    className: `add kind-${draft.kind}`,
    onkeydown: (e) => { // фізична клавіатура на комп'ютері
      if (e.target.matches('input') || e.ctrlKey || e.metaKey) return;
      const key = { Backspace: 'del', '.': ',' }[e.key] ?? e.key;
      if (KEYS.includes(key)) { e.preventDefault(); press(key); }
    },
  },
  h('header', { className: 'add__top' },
    h('button', { className: 'icon-btn', 'aria-label': 'Закрити', onclick: on.close }, icon('x')),
    h('h1', {}, TITLES[draft.kind]),
    draft.record && h('button', { className: 'icon-btn icon-btn--danger', 'aria-label': 'Видалити запис', onclick: on.remove }, icon('trash')),
    h('label', { className: 'date' }, icon('calendar-blank', 18), dateText,
      h('input', { type: 'date', value: draft.date, min: '1900-01-01', max: '2999-12-31', 'aria-label': 'Дата', onclick: (e) => { try { e.target.showPicker(); } catch { /* відкриється сам */ } }, onchange: (e) => { if (e.target.value) draft.date = e.target.value; dateText.textContent = dateLabel(draft.date); } }))),
  amount,
  h('div', { className: 'chips' }, draft.category && h('button', { className: 'chip', 'aria-label': `Категорія ${draft.category.name}. Змінити`, onclick: on.pick }, badge(draft.category), h('span', { className: 'cut' }, draft.category.name), icon('caret-down', 18)), photoButton(draft, on.photos)),
  h('div', { className: 'add__fields' }, currency,
    h('input', { className: 'text', type: 'text', value: draft.note, placeholder: 'Опис', 'aria-label': 'Опис', maxLength: 500, enterKeyHint: 'done', oninput: (e) => { draft.note = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } })),
  h('div', { className: 'keys' }, KEYS.map((k) => h('button', { 'aria-label': k === 'del' ? 'Стерти' : k === ',' ? 'Кома' : k, onclick: () => press(k) }, k === 'del' ? icon('backspace', 26) : k))),
  submit);
}

function photoButton({ photos, category }, onclick) {
  if (!photos.length) {
    return h('button', { className: `chip chip--photo${category ? ' chip--round' : ''}`, 'aria-label': 'Додати фото', onclick }, icon('camera', 22), !category && 'Додати фото');
  }
  return h('button', { className: 'chip chip--thumb', 'aria-label': `Переглянути фото, усього ${photos.length}`, onclick }, photoImage(photos[0], ''), photos.length > 1 && h('b', {}, photos.length));
}

export function pickScreen(draft, { categories, saves }, on) {
  const value = draftAmount(draft);
  return h('main', { className: `add kind-${draft.kind}` },
    h('header', { className: 'add__top' },
      h('button', { className: 'icon-btn', 'aria-label': 'Назад', onclick: on.close }, icon('caret-left')), h('h1', {}, 'Категорія')),
    h('p', { className: 'pick__sum' }, saves ? `${TITLES[draft.kind]} ${formatMoney(value, draft.currency)}. Торкнись категорії, щоб зберегти.` : value ? 'Вибери іншу категорію.' : 'Вибери категорію, потім введи суму.'),
    h('div', { className: 'pick' }, categories.filter((c) => c.kind === draft.kind).map((c) => h('button', {
      'aria-pressed': draft.category ? String(draft.category.id === c.id) : null, onclick: () => on.choose(c),
    }, badge(c, 31), h('span', { className: 'cut' }, c.name)))));
}

function dateLabel(iso) {
  const now = today();
  return iso === now ? 'Сьогодні' : iso === shiftDay(now, -1) ? 'Учора' : dayTitle(iso, now);
}
