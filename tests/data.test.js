import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, isMonefy, MONEFY_MAPPING, guessDelimiter, guessMapping, guessDateFormat, parseDate, parseAmount, decimalSign, exportCsv, decodeText } from '../js/csv.js';
import { planImport, buildImport, looksLikeCrypto, cryptoCandidates, moveToCrypto } from '../js/import.js';
import { emptyData, applyChange, removeRecord, restoreRecord, setRate } from '../js/changes.js';
import { DEFAULT_CATEGORIES, moveAndRemoveCategory } from '../js/categories.js';
import { monthSummary } from '../js/summary.js';
import { makeBackup, readBackup } from '../js/backup.js';
import { photoSize } from '../js/photos.js';
import { monefyCsv, ROWS, COFFEE } from './fixtures.js';

const start = () => ({ ...emptyData(), categories: DEFAULT_CATEGORIES });
const plan = (data, csv) => planImport(parseCsv(csv), MONEFY_MAPPING, data);
const load = (data, csv, rate = null) => applyChange(data, buildImport(plan(data, csv), data, rate));
const total = (data, month = '2026-12', main = 'UAH') => monthSummary(data.records, month, main);

test('1. BOM, CRLF, лапки, коми та порожній опис', () => {
  const rows = parseCsv(monefyCsv(...ROWS));
  assert.ok(isMonefy(rows));
  assert.equal(rows.length, 7);
  assert.equal(rows[1].cells[7], 'Хліб, сир і "домашнє" молоко');
  assert.equal(rows[5].cells[7], '');
  assert.equal(rows[6].line, 7);
  assert.deepEqual(parseCsv('a,"б\r\nв"\r\nг,ґ').map((r) => [r.line, ...r.cells]), [[1, 'a', 'б\r\nв'], [3, 'г', 'ґ']]);
  const data = load(start(), monefyCsv(...ROWS));
  assert.equal(data.records[0].amount, 35050);
  assert.equal(data.records[0].categoryId, 'expense-food');
  assert.equal(data.records[4].note, '');
  assert.equal(data.records[4].currency, 'EUR');
  assert.equal(data.categories.find((c) => c.id === data.records[4].categoryId).name, 'Hobby');
});
test('2. Два однакові рядки дають два записи', () => {
  assert.equal(load(start(), monefyCsv(COFFEE, COFFEE)).records.length, 2);
});
test('3. Повторний імпорт додає 0, навіть після змін і видалення', () => {
  let data = load(start(), monefyCsv(...ROWS));
  data = applyChange(data, { put: { records: [{ ...data.records[1], categoryId: 'expense-fun', note: 'інше', amount: 1 }] } });
  const removed = data.records.find((r) => r.note === 'Кава');
  data = applyChange(data, removeRecord(data, removed));
  assert.equal(data.records.length, 5);
  assert.deepEqual([plan(data, monefyCsv(...ROWS)).fresh.length, plan(data, monefyCsv(...ROWS)).existing], [0, 6]);
  data = applyChange(data, restoreRecord(data, removed)); // «Скасувати»
  assert.equal(data.deletedImports.length, 0);
  assert.equal(plan(data, monefyCsv(...ROWS)).fresh.length, 0);
  assert.equal(plan(data, monefyCsv(...ROWS, COFFEE)).fresh.length, 1);
});
test('4. Новіший файл додає лише нове, зокрема третій однаковий рядок', () => {
  const data = load(start(), monefyCsv(...ROWS));
  const p = plan(data, monefyCsv(COFFEE, ...ROWS, '09.12.2026,Cash,Taxi,-120,UAH,-120,UAH,'));
  assert.equal(p.existing, 6);
  assert.deepEqual(p.fresh.map((r) => r.category).sort(), ['Eating out', 'Taxi']);
});
test('повторний імпорт після перейменування або видалення категорії', () => {
  let data = load(start(), monefyCsv(...ROWS));
  data = applyChange(data, { put: { categories: [{ ...DEFAULT_CATEGORIES[0], name: 'Їжа' }] } });
  data = load(data, monefyCsv(...ROWS, '10.12.2026,Cash,Food,-1,UAH,-1,UAH,'));
  assert.equal(data.records.at(-1).categoryId, 'expense-food');
  data = applyChange(data, moveAndRemoveCategory(data.records, 'expense-cafe', 'expense-food'));
  assert.ok(!data.records.some((r) => r.categoryId === 'expense-cafe'));
  assert.equal(plan(data, monefyCsv(...ROWS)).fresh.length, 0);
});
test('5. Зміна курсу не змінює підсумків за старими записами', () => {
  let data = load(start(), monefyCsv(...ROWS));
  assert.equal(total(data).missing, 1);
  data = applyChange(data, setRate(data, 485000));
  const before = total(data);
  assert.equal(before.missing, 0);
  assert.equal(before.expense, 35050 + 8500 * 2 + 40000 + 58200);
  data = applyChange(data, setRate(data, 600000));
  assert.deepEqual(total(data), before);
  assert.equal(total(data, '2026-12', 'EUR').missing, 0);
});
test('6. Копія й відновлення повертають ті самі дані', () => {
  let data = load(start(), monefyCsv(...ROWS), 485000);
  data = applyChange(data, removeRecord(data, data.records[0]));
  data = applyChange(data, { put: { settings: [{ key: 'main', value: 'EUR' }, { key: 'rate', value: 485000 }, { key: 'helper', value: false }] } });
  const copy = readBackup(makeBackup(data, [], 'dark').join(''));
  assert.equal(copy.theme, 'dark');
  assert.deepEqual(copy.data, data);
  assert.equal(plan(copy.data, monefyCsv(...ROWS)).fresh.length, 0);
});
test('7. Пошкоджена копія відхиляється', () => {
  const good = JSON.parse(makeBackup(load(start(), monefyCsv(...ROWS)), [], 'light').join(''));
  const broken = (change) => { const x = structuredClone(good); change(x); return JSON.stringify(x); };
  const bad = [
    '', '{', 'null', '{"app":"other"}', makeBackup(start(), [], 'light').join('').slice(0, -30),
    broken((x) => { x.records[0].amount = 1.5; }), broken((x) => { x.records[0].date = '2026-02-31'; }),
    broken((x) => { x.records[0].categoryId = 'none'; }), broken((x) => { x.records[1].id = x.records[0].id; }),
    broken((x) => { x.records[0].currency = 'toString'; }), broken((x) => { x.schema = 99; }), broken((x) => { delete x.categories; }),
    broken((x) => { x.categories[0].color = 'red;'; }), broken((x) => { x.settings.push({ key: 'rate', value: -1 }); }),
  ];
  for (const text of bad) assert.throws(() => readBackup(text), Error, text.slice(0, 80));
});
test('фото: копія, перевірка файлу, стара версія копії', () => {
  const photo = (id, n) => ({ id, type: 'image/jpeg', bytes: new Uint8Array([0xFF, 0xD8, n, 0, 255]).buffer });
  let data = load(start(), monefyCsv(...ROWS));
  data = applyChange(data, { put: { records: [{ ...data.records[0], photos: ['p1', 'p2'] }] } });
  const parts = makeBackup(data, [photo('p1', 1), photo('p2', 2)], 'light').join('');
  const copy = readBackup(parts);
  assert.deepEqual(copy.data, data);
  assert.deepEqual(copy.photos.map((p) => [p.id, ...new Uint8Array(p.bytes)]), [['p1', 255, 216, 1, 0, 255], ['p2', 255, 216, 2, 0, 255]]);
  // Якщо фото зникло з бази, копія все одно читається
  assert.deepEqual(readBackup(makeBackup(data, [photo('p2', 2)], 'light').join('')).data.records[0].photos, ['p2']);
  assert.equal(readBackup(makeBackup(data, [], 'light').join('')).data.records[0].photos, undefined);
  const broken = (change) => { const x = JSON.parse(parts); change(x); return JSON.stringify(x); };
  for (const bad of [
    broken((x) => { x.photos.pop(); }), broken((x) => { delete x.photos; }), broken((x) => { x.photos[0].data = '***'; }),
    broken((x) => { x.photos[0].data = 'AAAA'; }), broken((x) => { x.photos[0].type = 'text/html'; }), broken((x) => { x.records[1].photos = ['p1']; }),
    broken((x) => { x.photos.push({ ...x.photos[0], id: 'p3' }); }),
  ]) assert.throws(() => readBackup(bad), /копі/i);
  const old = JSON.parse(makeBackup(load(start(), monefyCsv(...ROWS)), [], 'light').join(''));
  delete old.photos;
  assert.equal(readBackup(JSON.stringify({ ...old, schema: 1 })).data.records.length, 6);
});
test('розмір фото: довгий чек лишається читабельним', () => {
  assert.deepEqual(photoSize(800, 600), [800, 600]);
  const [w, h] = photoSize(4032, 3024);
  assert.ok(w * h <= 2.21e6 && Math.abs(w / h - 4 / 3) < 0.01);
  assert.ok(photoSize(1500, 6000)[0] >= 740);
});
test('помилкові рядки мають номер і причину', () => {
  const p = plan(start(), monefyCsv('31.02.2026,Cash,Food,-1,UAH,-1,UAH,', '01.12.2026,Cash,Food,abc,UAH,1,UAH,', '01.12.2026,Cash,Food,-5,USD,-200,UAH,', '01.12.2026,Cash,Food,0,UAH,0,UAH,', '01.12.2026,Cash'));
  assert.equal(p.fresh.length, 0);
  assert.deepEqual(p.errors.map((e) => e.line), [2, 3, 4, 5, 6]);
  assert.match(p.errors[2].reason, /USD/);
});
test('суми з різними знаками', () => {
  assert.equal(decimalSign(['1,234', '-5.50']), '.');
  assert.equal(decimalSign(['1,5', '1.5']), null);
  assert.equal(parseAmount('1,234', '.'), 123400);
  assert.equal(parseAmount('1,234', null), null);
  assert.equal(parseAmount('1.234,56', null), 123456);
  assert.equal(parseAmount('−1 234,5', null), -123450);
  assert.equal(parseAmount('-0.29', null), -29);
  assert.equal(parseAmount('12.34.56', null), null);
  assert.equal(parseDate('12/27/2026', 'mdy'), '2026-12-27');
  assert.equal(parseDate('2026-12-27 10:15', 'ymd'), '2026-12-27');
  assert.equal(parseDate('27.12.26', 'dmy'), null);
});
test('експортований CSV читається назад, формули знешкоджено', () => {
  let data = load(start(), monefyCsv(...ROWS), 485000);
  data = applyChange(data, { put: { records: [{ ...data.records[1], note: '=1+1; "х"' }] } });
  const csv = exportCsv(data.records, data.categories);
  assert.ok(csv.startsWith('\uFEFFДата;') && csv.includes(`"'=1+1; ""х"""`));
  assert.equal(guessDelimiter(csv), ';');
  const rows = parseCsv(csv, ';');
  const p = planImport(rows, guessMapping(rows), start());
  assert.equal(p.errors.length, 0);
  assert.equal(total(applyChange(start(), buildImport(p, start(), 485000))).balance, total(data).balance);
});
test('формат дати за даними', () => {
  const guess = (...d) => guessDateFormat(parseCsv(`дата\n${d.join('\n')}`), 0);
  assert.equal(guess('01.02.2026', '27.12.2026'), 'dmy');
  assert.equal(guess('01/02/2026', '12/27/2026', '12/28/2026'), 'mdy');
  assert.equal(guess('2026-12-01'), 'ymd');
});
test('кодування Windows-1251', () => {
  assert.equal(decodeText(new Uint8Array([0xC4, 0xB3, 0xEC])), 'Дім');
});
test('пропозиція для «Крипто»', () => {
  for (const s of ["ф'ючі", 'Ф’ючі', 'фʼючі', 'Дроп', 'прокрут ', 'скальпінг', 'Стейкінг', 'Бінанс', 'на ОКХ']) assert.ok(looksLikeCrypto(s), s);
  for (const s of ['стейк', 'хліб', '', 'трокх']) assert.ok(!looksLikeCrypto(s), s);
  let data = load(start(), monefyCsv(...ROWS));
  const found = cryptoCandidates(data.records, data.categories);
  assert.equal(found.length, 1);
  data = applyChange(data, moveToCrypto(found, data.categories));
  assert.equal(data.records.at(-1).categoryId, 'expense-crypto');
  assert.equal(plan(data, monefyCsv(...ROWS)).fresh.length, 0);
});
