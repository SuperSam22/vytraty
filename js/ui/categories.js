import { h } from '../dom.js';
import { icon, CATEGORY_ICONS } from '../icons.js';
import { COLORS, findCategory } from '../categories.js';
import { badge, header, segmented } from './parts.js';

export function categoriesScreen({ categories, records, kind }, on) {
  const count = (c) => records.filter((r) => r.categoryId === c.id).length;
  return h('main', { className: 'page page--plain' }, header('Категорії', on.close),
    h('div', { className: 'seg-line' }, segmented('Тип категорій', [['expense', 'Витрати'], ['income', 'Надходження']], kind, on.kind)),
    h('div', { className: 'card' }, categories.filter((c) => c.kind === kind).map((c) => h('button', { className: 'row', onclick: () => on.edit(c) },
      badge(c), h('span', { className: 'row__main' }, h('span', { className: 'row__title' }, c.name)), h('small', { 'aria-label': `Записів: ${count(c)}` }, count(c)), icon('caret-right', 18)))),
    h('button', { className: 'btn btn--gap', onclick: on.create }, 'Додати категорію'));
}

export function categoryScreen({ category, isNew, categories }, on) {
  const draft = { ...category };
  const error = h('p', { className: 'error', role: 'alert' });
  const preview = h('div', { className: 'preview' });
  const input = h('input', { className: 'text', type: 'text', value: draft.name, maxLength: 40, placeholder: 'Назва', 'aria-label': 'Назва', oninput: (e) => { draft.name = e.target.value; error.textContent = ''; } });
  const icons = h('div', { className: 'choices', role: 'group', 'aria-label': 'Іконка' });
  const colors = h('div', { className: 'choices', role: 'group', 'aria-label': 'Колір' });
  const paint = () => {
    preview.replaceChildren(badge(draft, 44));
    icons.style.setProperty('--c', `var(--c-${draft.color})`);
    [...icons.children].forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.key === draft.icon)));
    [...colors.children].forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.key === draft.color)));
  };
  const choice = (key, label, set, props, child) => {
    const el = h('button', { 'aria-label': label, onclick: () => { set(); paint(); }, ...props }, child);
    el.dataset.key = key;
    return el;
  };
  icons.append(...CATEGORY_ICONS.map((name, i) => choice(name, `Іконка ${i + 1}`, () => { draft.icon = name; }, {}, icon(name, 26))));
  colors.append(...Object.entries(COLORS).map(([key, label]) => choice(key, label, () => { draft.color = key; }, { className: 'dot', style: { '--c': `var(--c-${key})` } })));
  paint();

  const save = () => {
    draft.name = draft.name.trim();
    const same = findCategory(categories, draft.kind, draft.name);
    if (!draft.name) error.textContent = 'Напиши назву категорії.';
    else if (same && same.id !== draft.id) error.textContent = `Категорія «${same.name}» вже є.`;
    else { on.save(draft); return; }
    input.focus();
  };
  return h('main', { className: 'page page--plain' },
    header(isNew ? 'Нова категорія' : 'Категорія', on.close, !isNew && h('button', { className: 'icon-btn icon-btn--danger', 'aria-label': 'Видалити категорію', onclick: on.remove }, icon('trash'))),
    preview, input, error,
    h('h2', { className: 'label' }, 'Колір'), colors, h('h2', { className: 'label' }, 'Іконка'), icons,
    h('div', { className: 'sticky' }, h('button', { className: 'btn btn--strong', onclick: save }, 'Зберегти')));
}
