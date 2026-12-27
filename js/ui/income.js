import { h } from '../dom.js';
import { icon } from '../icons.js';
import { formatMoney } from '../money.js';
import { monthSummary } from '../summary.js';
import { badge } from './parts.js';
import { monthSwitch, currencySwitch, dayList, percent } from './records.js';

// Надходження одного місяця: сума, джерела й самі записи
export function incomeScreen({ records, categories, month, main }, on) {
  const { income, incomeByCategory, records: all } = monthSummary(records, month, main);
  const list = all.filter((r) => r.kind === 'income');
  const cat = (id) => categories.find((c) => c.id === id);
  return h('main', { className: 'page' },
    h('header', { className: 'top top--income' },
      h('button', { className: 'icon-btn', 'aria-label': 'Назад', onclick: on.close }, icon('caret-left')),
      monthSwitch(month, on.month),
      currencySwitch(main, on.currency)),
    h('div', { className: 'income' }, h('h2', {}, 'Надходження'), h('strong', {}, formatMoney(income, main))),
    list.length === 0 && h('div', { className: 'empty' }, h('p', {}, 'У цьому місяці надходжень немає.')),
    incomeByCategory.length > 1 && h('section', { className: 'section' },
      h('div', { className: 'section__head' }, h('h2', {}, 'Категорії')),
      h('div', { className: 'card' }, incomeByCategory.map(({ id, sum, share }) => h('div', { className: 'row' }, badge(cat(id)),
        h('span', { className: 'row__main' }, h('span', { className: 'row__title' }, cat(id).name)),
        h('span', { className: 'row__end' }, h('b', {}, formatMoney(sum, main)), h('small', {}, percent(share))))))),
    list.length > 0 && h('section', { className: 'section' },
      h('div', { className: 'section__head' }, h('h2', {}, 'Записи')), dayList(list, { cat, main, onEdit: on.edit })),
    h('nav', { className: 'actions' }, h('button', { className: 'action action--income', onclick: on.add }, h('i', {}, icon('plus', 30)), 'Надходження')));
}
