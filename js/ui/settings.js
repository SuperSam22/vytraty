import { h } from '../dom.js';
import { icon } from '../icons.js';
import { formatRate } from '../money.js';
import { dayTitle } from '../dates.js';
import { header, segmented } from './parts.js';

export function settingsScreen({ theme, main, rate, rateAuto, rateInfo, helper, lastBackup, persisted, count, photos }, on) {
  const row = (title, note, onclick, end = icon('caret-right', 18)) => h('button', { className: 'row', onclick },
    h('span', { className: 'row__main' }, h('span', {}, title), note && h('small', {}, note)), end);
  const group = (title, ...rows) => h('section', { className: 'section' }, h('div', { className: 'section__head' }, h('h2', {}, title)), h('div', { className: 'card' }, rows));
  const line = (title, control) => h('div', { className: 'row row--wrap' }, h('span', { className: 'row__main' }, title), control);
  const toggle = (title, checked, onchange) => h('label', { className: 'row' }, h('span', { className: 'row__main' }, title),
    h('input', { type: 'checkbox', className: 'switch', role: 'switch', checked, onchange: (e) => onchange(e.target.checked) }));
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { if (file.files[0]) on.restore(file.files[0]); file.value = ''; } });

  return h('main', { className: 'page page--plain' }, header('Налаштування', on.close),
    group('Вигляд',
      line('Тема', segmented('Тема', [['light', 'Світла'], ['dark', 'Темна'], ['system', 'Як у системі']], theme, on.theme)),
      toggle('Помічник-калькулятор', helper, on.helper)),
    group('Гроші',
      line('Основна валюта', segmented('Основна валюта', [['UAH', '₴', 'Гривня'], ['EUR', '€', 'Євро']], main, on.main)),
      row('Курс євро', rate ? `1 € = ${formatRate(rate)} ₴. ${rateInfo ? `НБУ, ${dayTitle(rateInfo.date).toLowerCase()}` : 'Вказано вручну'}` : 'Ще не вказано', on.rate),
      toggle('Оновлювати курс з інтернету', rateAuto, on.rateAuto),
      row('Категорії', 'Назви, іконки й кольори', on.categories)),
    group('Дані',
      row('Імпорт із CSV', 'Monefy та інші таблиці', on.import),
      row('Експорт у CSV', count ? 'Усі записи для Excel чи Google Таблиць' : 'Записів ще немає', on.csv),
      row('Резервна копія', `${lastBackup ? `Остання: ${dayTitle(lastBackup).toLowerCase()}` : 'Копії ще не було'}${photos ? `. Разом із фото: ${photos}` : ''}`, on.backup),
      row('Відновити з копії', 'Замінить поточні дані', () => file.click())),
    file,
    h('p', { className: 'hint' }, 'Усі записи є лише на цьому телефоні. ',
      persisted ? 'Браузер не видалятиме їх сам.' : 'Браузер може стерти їх, якщо бракує місця, тож роби резервні копії.'));
}
