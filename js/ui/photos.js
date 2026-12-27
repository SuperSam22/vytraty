import { h } from '../dom.js';
import { icon } from '../icons.js';
import { photoImage, MAX_PHOTOS } from '../photos.js';
import { header } from './parts.js';

export function photosScreen(draft, on) {
  const { photos } = draft;
  const left = MAX_PHOTOS - photos.length;
  const status = h('p', { className: 'error', role: 'alert' });
  // Дві кнопки, бо на частині телефонів Android вибір фото не пропонує камеру
  const source = (label, name, props) => {
    const input = h('input', { type: 'file', className: 'file', accept: 'image/*', ...props, onchange: async () => {
      const files = [...input.files];
      input.value = '';
      if (files.length) { status.textContent = ''; root.setAttribute('aria-busy', 'true'); status.textContent = await on.add(files) ?? ''; root.removeAttribute('aria-busy'); }
    } });
    return h('label', { className: 'btn btn--icon' }, icon(name, 22), label, input);
  };
  const root = h('main', { className: 'page page--plain photos' }, header('Фото', on.close),
    photos.map((p, i) => h('figure', { className: 'photo' }, photoImage(p, `Фото ${i + 1}`),
      h('button', { className: 'icon-btn photo__remove', 'aria-label': `Видалити фото ${i + 1}`, onclick: () => on.remove(p) }, icon('trash')))),
    !photos.length && h('p', { className: 'lead' }, 'Додай чек або інше фото, щоб потім згадати, на що пішли гроші.'),
    status,
    left > 0 ? h('div', { className: 'photos__add' }, source('Сфотографувати', 'camera', { capture: 'environment' }), source('Вибрати з галереї', 'image', { multiple: true }))
      : h('p', { className: 'hint' }, `До запису можна додати щонайбільше ${MAX_PHOTOS} фото.`),
    h('p', { className: 'hint' }, 'Застосунок зберігає власну зменшену копію на цьому телефоні. Після збереження запису оригінал у галереї можна видалити.'),
    photos.length > 0 && h('div', { className: 'sticky' }, h('button', { className: 'btn btn--strong', onclick: on.close }, 'Готово')));
  return root;
}
