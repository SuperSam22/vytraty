import { h } from '../dom.js';
import { icon } from '../icons.js';
import { formatRate, parseRate } from '../money.js';

export const badge = (c, size = 26) => h('span', { className: 'badge', style: { '--c': `var(--c-${c.color})` } }, icon(c.icon, size));

export const header = (title, onBack, extra = null) => h('header', { className: 'add__top' },
  h('button', { className: 'icon-btn', 'aria-label': 'Назад', onclick: onBack }, icon('caret-left')), h('h1', {}, title), extra);

export const segmented = (label, options, value, onChange) => h('div', { className: 'seg', role: 'group', 'aria-label': label },
  options.map(([key, text, spoken]) => h('button', { 'aria-pressed': String(key === value), 'aria-label': spoken, onclick: () => key !== value && onChange(key) }, text)));

export const select = (label, options, value, onChange) => h('label', { className: 'field' }, h('span', {}, label),
  h('select', { onchange: (e) => onChange(e.target.value) }, options.map(([key, text]) => h('option', { value: key, selected: String(key) === String(value) }, text))));

// Вікно з питанням. submit() повертає значення або undefined, якщо введене ще не годиться
export function dialog({ title, content = [], action, danger = false, cancel = true, submit = () => true }) {
  return new Promise((resolve) => {
    let result = null;
    const box = h('dialog', { className: 'dialog', 'aria-label': title },
      h('form', { onsubmit: (e) => { e.preventDefault(); const value = submit(); if (value !== undefined) { result = value; box.close(); } } },
        h('h2', {}, title), content,
        h('div', { className: 'dialog__actions' },
          cancel && h('button', { type: 'button', className: 'btn', onclick: () => box.close() }, 'Скасувати'),
          h('button', { type: 'submit', className: `btn ${danger ? 'btn--danger' : 'btn--strong'}` }, action))));
    box.addEventListener('close', () => { box.remove(); resolve(result); });
    document.body.append(box);
    box.showModal();
  });
}

export function askRate(current, reason) {
  const error = h('p', { className: 'error', role: 'alert' });
  const input = h('input', { className: 'text', type: 'text', inputMode: 'decimal', autocomplete: 'off', value: current ? formatRate(current) : '', placeholder: '00,00', 'aria-label': 'Скільки гривень за 1 євро' });
  return dialog({
    title: 'Курс євро', action: 'Зберегти курс',
    content: [h('p', {}, reason), h('label', { className: 'rate' }, '1 € =', input, '₴'), error],
    submit: () => {
      const rate = parseRate(input.value);
      if (!rate) { error.textContent = 'Введи число, наприклад 12,34. Щонайбільше 4 цифри після коми.'; input.focus(); return undefined; }
      return rate;
    },
  });
}
