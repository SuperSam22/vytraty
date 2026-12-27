import { h } from '../dom.js';
import { icon } from '../icons.js';
import { formatMoney } from '../money.js';
import { monthSummary } from '../summary.js';
import { isDark } from '../theme.js';
import { orbit } from './ring.js';
import { helper } from './helper.js';
import { helperTips } from '../helper.js';
import { badge } from './parts.js';
import { monthSwitch, currencySwitch, dayList, percent } from './records.js';

export function home(state, on) {
  const { records, categories, month, main, filter } = state;
  const summary = monthSummary(records, month, main);
  const cat = (id) => categories.find((c) => c.id === id);
  const colorOf = (id) => (id ? `--c-${cat(id).color}` : '--other');

  const top = h('header', { className: 'top' },
    h('button', { className: 'icon-btn', 'aria-label': 'Налаштування', onclick: on.settings }, icon('gear-six')),
    monthSwitch(month, on.month),
    h('button', { className: 'icon-btn', 'aria-label': isDark() ? 'Увімкнути світлу тему' : 'Увімкнути темну тему', onclick: on.theme }, icon(isDark() ? 'sun' : 'moon')));

  const totals = h('div', { className: 'totals' },
    h('div', {}, h('span', {}, 'Залишок'), h('b', {}, formatMoney(summary.balance, main))),
    h('button', { onclick: on.income }, h('span', {}, 'Надходження', icon('caret-right', 14)), h('b', {}, formatMoney(summary.income, main))));

  const categoryList = summary.byCategory.length > 0 && h('section', { className: 'section' },
    h('div', { className: 'section__head' }, h('h2', {}, 'Категорії')),
    h('div', { className: 'card' }, summary.byCategory.map(({ id, sum, share }) => h('button', { className: 'row', onclick: () => on.filter(id) },
      badge(cat(id)),
      h('span', { className: 'row__main' }, h('span', { className: 'row__title' }, cat(id).name)),
      h('span', { className: 'row__end' }, h('b', {}, formatMoney(sum, main)), h('small', {}, percent(share)))))));

  return h('div', {},
    h('main', { className: 'page' }, top,
      state.updateReady && banner('Є нова версія застосунку.', ['Оновити', on.update]),
      currencySwitch(main, on.currency),
      orbit({ summary, categories, records, main, colorOf, onCategory: (c) => on.add('expense', c), onMore: on.more, onRing: () => on.filter(null) }),
      totals,
      banners(),
      state.helper && helper({
        tip: state.tip, saved: state.saved, onNext: on.tip,
        tips: helperTips({ summary, records, month, main, nameOf: (id) => cat(id).name }),
      }),
      records.length === 0 ? emptyState(on) : [categoryList, recordList()]),
    h('nav', { className: 'actions', 'aria-label': 'Додати запис' }, action('expense', 'minus', 'Витрата'), action('income', 'plus', 'Надходження')));

  function banner(text, ...buttons) {
    return h('div', { className: 'banner' }, h('p', {}, text), h('div', {}, buttons.map(([label, run]) => h('button', { className: 'link', onclick: run }, label))));
  }

  function banners() {
    return [
      summary.missing > 0 && banner(`Без курсу не можу перерахувати записів: ${summary.missing}. Їх немає в підсумку.`, ['Вказати курс', on.rate]),
      state.backupDue && banner('Копії не було понад 30 днів.', ['Зробити копію', on.backup], ['Пізніше', on.snooze]),
    ];
  }

  function action(kind, name, label) {
    return h('button', { className: `action action--${kind}`, onclick: () => on.add(kind) }, h('i', {}, icon(name, 30)), label);
  }

  function recordList() {
    const list = summary.records.filter((r) => !filter || r.categoryId === filter);
    return h('section', { className: 'section', id: 'records' },
      h('div', { className: 'section__head' },
        h('h2', {}, filter ? `Записи: ${cat(filter).name}` : 'Записи'),
        filter && h('button', { className: 'link', onclick: () => on.filter(null) }, 'Показати всі')),
      list.length === 0 && h('div', { className: 'empty' }, h('p', {}, 'У цьому місяці записів немає.')),
      dayList(list, { cat, main, onEdit: on.edit }));
  }
}

function emptyState(on) {
  return h('section', { className: 'empty' },
    h('button', { className: 'btn btn--expense', onclick: () => on.add('expense') }, 'Додати запис'),
    h('button', { className: 'btn', onclick: on.import }, 'Імпортувати з Monefy'));
}
