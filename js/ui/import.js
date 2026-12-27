import { h } from '../dom.js';
import { decodeText, parseCsv, guessDelimiter, isMonefy, MONEFY_MAPPING, guessMapping, guessDateFormat, parseDate } from '../csv.js';
import { planImport, buildImport, cryptoCandidates, moveToCrypto } from '../import.js';
import { formatMoney, formatRate } from '../money.js';
import { dayTitle } from '../dates.js';
import { header, select } from './parts.js';

const SHOWN = 50;

// Кроки: файл → (колонки) → перегляд → (Крипто). До підтвердження нічого не зберігається
export function importScreen({ getData, getRate }, on) {
  const root = h('main', { className: 'page page--plain' });
  let text = '';
  let rows = [];
  let delimiter = ',';
  let map = null;
  let monefy = false;

  const show = (...content) => { root.replaceChildren(header('Імпорт із CSV', on.close), ...content.flat(Infinity).filter(Boolean)); scrollTo(0, 0); };
  const fileButton = (label, className) => {
    const input = h('input', { type: 'file', className: 'file', accept: '.csv,.txt,text/csv,text/plain,text/comma-separated-values,application/vnd.ms-excel', onchange: () => input.files[0] && read(input.files[0]) });
    return h('label', { className }, label, input);
  };

  function fileStep(error = '') {
    show(h('p', { className: 'lead' }, 'У Monefy відкрий меню, вибери експорт у CSV і збережи файл на телефон. Потім вибери його тут.'),
      error && h('p', { className: 'error', role: 'alert' }, error),
      fileButton('Вибрати файл', 'btn btn--strong btn--gap'),
      h('p', { className: 'hint' }, 'Файл читається на телефоні й нікуди не надсилається. Той самий файл можна вибирати ще раз: додадуться лише нові записи.'));
  }

  async function read(file) {
    try { text = decodeText(await file.arrayBuffer()); } catch { fileStep('Не вдалося прочитати файл.'); return; }
    parse(guessDelimiter(text));
    if (rows.length < 2) { fileStep('У файлі немає рядків із записами.'); return; }
    // Інший вигляд дати краще уточнити, ніж переплутати день і місяць
    monefy = isMonefy(rows) && /^\s*\d{1,2}\./.test(rows[1].cells[0]);
    if (monefy) preview(); else columns();
  }

  function parse(d) {
    delimiter = d;
    rows = parseCsv(text, d);
    map = isMonefy(rows) ? { ...MONEFY_MAPPING } : guessMapping(rows);
  }

  function columns() {
    const width = Math.max(...rows.slice(0, 20).map((r) => r.cells.length));
    const names = Array.from({ length: width }, (_, i) => [i, (map.header && rows[0].cells[i]?.trim()) || `Колонка ${i + 1}`]);
    const pick = (label, key, extra = []) => select(label, [...extra, ...names], map[key], (v) => { map[key] = /^-?\d+$/.test(v) ? Number(v) : v; if (key === 'date') map.dateFormat = guessDateFormat(rows, map.date); columns(); });
    const first = rows[map.header ? 1 : 0]?.cells ?? [];
    const ready = map.date >= 0 && map.amount >= 0;
    const dateOk = ready && parseDate(first[map.date] ?? '', map.dateFormat);
    show(h('p', { className: 'lead' }, 'Це не звичайний експорт Monefy. Вкажи, де що записано. Від’ємна сума означає витрату.'),
      h('div', { className: 'fields' },
        select('Роздільник', [[',', 'Кома'], [';', 'Крапка з комою'], ['\t', 'Табуляція'], ['|', 'Риска |']], delimiter, (d) => { parse(d); columns(); }),
        select('Перший рядок', [['yes', 'Назви колонок'], ['no', 'Уже запис']], map.header ? 'yes' : 'no', (v) => { map.header = v === 'yes'; columns(); }),
        pick('Дата', 'date', [[-1, 'Не вибрано']]),
        select('Формат дати', [['dmy', '31.12.2026'], ['ymd', '2026-12-31'], ['mdy', '12/31/2026']], map.dateFormat, (v) => { map.dateFormat = v; columns(); }),
        pick('Сума', 'amount', [[-1, 'Не вибрано']]),
        pick('Валюта', 'currency', [['UAH', 'Усе в гривнях'], ['EUR', 'Усе в євро']]),
        pick('Категорія', 'category', [[-1, 'Немає']]),
        pick('Опис', 'note', [[-1, 'Немає']])),
      ready && h('p', { className: 'hint' }, dateOk ? `Перший запис: ${dayTitle(dateOk)}, сума ${first[map.amount]}` : 'Дата першого запису не читається. Перевір колонку й формат.'),
      h('button', { className: 'btn btn--strong btn--gap', disabled: !ready, onclick: preview }, 'Переглянути'));
  }

  function preview() {
    const plan = planImport(rows, map, getData());
    const rate = getRate();
    const n = plan.fresh.length;
    const dates = plan.fresh.map((r) => r.date).sort();
    const stat = (label, value) => h('div', { className: 'row' }, h('span', { className: 'row__main' }, label), h('b', {}, value));
    const button = h('button', { className: 'btn btn--strong btn--gap', disabled: n === 0, onclick: () => { button.disabled = true; confirm(button); } }, n ? `Імпортувати, записів: ${n}` : 'Нових записів немає');
    show(h('p', { className: 'lead' }, monefy ? 'Файл Monefy розпізнано. Ще нічого не збережено.' : 'Ще нічого не збережено. Перевір і підтверди.'),
      h('div', { className: 'card' }, stat('Нові записи', n), stat('Уже є в застосунку', plan.existing), stat('Рядки з помилками', plan.errors.length)),
      n > 0 && h('p', { className: 'hint' }, `Період нових записів: ${dates[0].split('-').reverse().join('.')} – ${dates.at(-1).split('-').reverse().join('.')}.`),
      plan.newCategories.length > 0 && h('p', { className: 'hint' }, `Створю категорії: ${plan.newCategories.join(', ')}.`),
      plan.fresh.some((r) => r.currency === 'EUR') && h('p', { className: 'hint' }, rate
        ? `Записи в євро перерахую за поточним курсом ${formatRate(rate)}, тому стара історія в євро буде приблизною.`
        : 'Є записи в євро, а курсу ще немає. Попрошу його, коли треба буде перерахувати. Стара історія в євро буде приблизною.'),
      plan.errors.length > 0 && h('details', { className: 'card details' }, h('summary', {}, 'Чому рядки не підходять'),
        h('ul', {}, plan.errors.slice(0, SHOWN).map((e) => h('li', {}, `Рядок ${e.line}: ${e.reason}`))),
        plan.errors.length > SHOWN && h('p', { className: 'hint' }, `І ще ${plan.errors.length - SHOWN}.`)),
      button,
      !monefy && h('button', { className: 'btn', onclick: columns }, 'Змінити колонки'),
      fileButton('Вибрати інший файл', 'btn btn--gap'));
  }

  async function confirm(button) {
    const change = buildImport(planImport(rows, map, getData()), getData(), getRate());
    if (!await on.commit(change)) { button.disabled = false; return; }
    const ids = new Set(change.put.records.map((r) => r.id));
    const found = cryptoCandidates(getData().records.filter((r) => ids.has(r.id)), getData().categories);
    if (found.length) crypto(found, change.put.records); else on.done(change.put.records);
  }

  function crypto(found, imported) {
    const chosen = new Set(found.map((r) => r.id));
    const name = new Map(getData().categories.map((c) => [c.id, c.name]));
    const label = () => (chosen.size ? `Перенести в «Крипто», записів: ${chosen.size}` : 'Нічого не вибрано');
    const button = h('button', { className: 'btn btn--strong', onclick: async () => {
      button.disabled = true;
      const { records, categories } = getData();
      if (await on.commit(moveToCrypto(records.filter((r) => chosen.has(r.id)), categories))) on.done(imported); else button.disabled = false;
    } }, label());
    show(h('p', { className: 'lead', role: 'status' }, `Імпортовано, записів: ${imported.length}. Ці записи схожі на крипто. Перенести їх у категорію «Крипто»?`),
      h('div', { className: 'card' }, found.map((r) => h('label', { className: 'row' },
        h('input', { type: 'checkbox', className: 'check', checked: true, onchange: (e) => { if (e.target.checked) chosen.add(r.id); else chosen.delete(r.id); button.textContent = label(); button.disabled = !chosen.size; } }),
        h('span', { className: 'row__main' }, h('span', { className: 'row__title' }, r.note), h('small', {}, `${name.get(r.categoryId)}, ${r.date.split('-').reverse().join('.')}`)),
        h('b', {}, (r.kind === 'income' ? '+' : '−') + formatMoney(r.amount, r.currency))))),
      h('div', { className: 'sticky' }, button, h('button', { className: 'btn', onclick: () => on.done(imported) }, 'Залишити як є')));
  }

  fileStep();
  return root;
}
