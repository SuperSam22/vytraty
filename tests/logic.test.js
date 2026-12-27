import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMinor, formatMoney, convert, parseRate, formatRate } from '../js/money.js';
import { shiftDay, shiftMonth, dayTitle } from '../js/dates.js';
import { ringSegments, orbitCategories, monthSummary } from '../js/summary.js';
import { readRate } from '../js/rate.js';
import { DEFAULT_CATEGORIES } from '../js/categories.js';
import { helperTips } from '../js/helper.js';
import { pressKey } from '../js/ui/add.js';

test('суми: кома, крапка, формат', () => {
  assert.equal(parseMinor('12,5'), 1250);
  assert.equal(parseMinor('0.07'), 7);
  assert.equal(parseMinor('1,234'), null);
  assert.equal(parseMinor(''), null);
  assert.equal(formatMoney(1240000, 'UAH'), '12\u00A0400\u00A0₴');
  assert.equal(formatMoney(-123405, 'EUR'), '−1\u00A0234,05\u00A0€');
});
test('перерахунок за курсом, без курсу null', () => {
  assert.equal(convert(2500, 'EUR', 'UAH', 485000), 121250);
  assert.equal(convert(121250, 'UAH', 'EUR', 485000), 2500);
  assert.equal(convert(100, 'EUR', 'UAH', null), null);
  assert.equal(convert(100, 'UAH', 'UAH', null), 100);
});
test('курс', () => {
  assert.equal(parseRate('48,5'), 485000);
  assert.equal(parseRate('48.1234'), 481234);
  for (const bad of ['', '0', '-4', 'abc', '48,', '1,23456']) assert.equal(parseRate(bad), null);
  assert.equal(formatRate(485000), '48,50');
  assert.equal(formatRate(481230), '48,123');
});
test('дати через межі місяця й року', () => {
  assert.equal(shiftDay('2027-01-01', -1), '2026-12-31');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(dayTitle('2026-12-26', '2026-12-27'), 'Учора, 26 грудня');
});
test('клавіатура: одна кома, дві цифри після неї', () => {
  const type = (s) => [...s].reduce(pressKey, '');
  assert.equal(type('12,345'), '12,34');
  assert.equal(type(',5,'), '0,5');
  assert.equal(type('007'), '7');
  assert.equal(pressKey('12', 'del'), '1');
});
test('підсумок місяця, «Інше» і позиції біля кола', () => {
  const r = (categoryId, amount, kind = 'expense', date = '2026-12-05') => ({ categoryId, amount, kind, date, currency: 'UAH', rate: null });
  const records = [r('expense-food', 9000), r('expense-taxi', 800), r('expense-fun', 200), r('income-salary', 20000, 'income'), r('expense-gifts', 5, 'expense', '2026-11-05')];
  const s = monthSummary(records, '2026-12', 'UAH');
  assert.equal(s.expense, 10000);
  assert.equal(monthSummary([{ ...records[0], currency: 'EUR' }], '2026-12', 'UAH').missing, 1);
  assert.equal(s.balance, 10000);
  assert.deepEqual(ringSegments(s.byCategory).map((x) => [x.id, x.sum]), [['expense-food', 9000], ['expense-taxi', 800], [null, 200]]);
  const ids = orbitCategories(DEFAULT_CATEGORIES, s.byCategory, records).map((c) => c.id);
  assert.equal(ids.length, 7);
  assert.deepEqual(ids.slice(0, 4), ['expense-food', 'expense-taxi', 'expense-fun', 'expense-gifts']);
});
test('помічник: похвала, зауваження й тиша без достатньої історії', () => {
  const now = '2026-12-27';
  const r = (kind, amount, date = now) => ({ kind, amount, categoryId: 'x', date, currency: 'UAH', rate: null });
  const tips = (records, month = '2026-12') => helperTips({ summary: monthSummary(records, month, 'UAH'), records, month, main: 'UAH', nameOf: () => 'Кафе' }, now);
  const past = [r('expense', 100000, '2026-12-17')]; // 10 днів по 100 ₴
  assert.equal(tips([])[0].mood, 'waiting');
  assert.match(tips(past, '2026-11')[0].text, /записів немає/);
  assert.deepEqual(tips([...past, r('expense', 5000)])[0], { mood: 'happy', text: 'Сьогодні лише 50\u00A0₴, менше, ніж зазвичай. Так тримати!' });
  assert.deepEqual(tips([...past, r('expense', 30000)])[0], { mood: 'think', text: 'Сьогодні вже 300\u00A0₴. Зазвичай за день близько 100\u00A0₴.' });
  assert.equal(tips([...past, r('expense', 10000)])[0].mood, 'calm');
  assert.equal(tips([r('expense', 100000, '2026-12-25'), r('expense', 100)])[0].mood, 'calm'); // історії 2 дні
  assert.match(tips(past)[0].text, /ще не записано/);
  assert.match(tips([...past, r('income', 40000)]).at(-1).text, /більші за надходження на 600/);
});

test('курс НБУ: правильна відповідь і зіпсовані', () => {
  assert.deepEqual(readRate([{ r030: 978, txt: 'Євро', rate: 12.3456, cc: 'EUR', exchangedate: '27.12.2026' }]), { rate: 123456, date: '2026-12-27' });
  assert.equal(readRate([{ rate: 12.3, cc: 'EUR', exchangedate: '01.02.2026' }]).rate, 123000);
  for (const bad of [null, {}, [], [{ cc: 'USD', rate: 1, exchangedate: '27.12.2026' }], [{ cc: 'EUR', rate: '12', exchangedate: '27.12.2026' }], [{ cc: 'EUR', rate: 0, exchangedate: '27.12.2026' }], [{ cc: 'EUR', rate: -1, exchangedate: '27.12.2026' }], [{ cc: 'EUR', rate: 12 }]]) assert.equal(readRate(bad), null);
});

test('надходження за категоріями', () => {
  const r = (kind, categoryId, amount) => ({ kind, categoryId, amount, currency: 'UAH', rate: null, date: '2026-12-05' });
  const s = monthSummary([r('income', 'a', 100), r('income', 'b', 300), r('expense', 'c', 50)], '2026-12', 'UAH');
  assert.deepEqual(s.incomeByCategory, [{ id: 'b', sum: 300, share: 0.75 }, { id: 'a', sum: 100, share: 0.25 }]);
  assert.deepEqual(s.byCategory, [{ id: 'c', sum: 50, share: 1 }]);
});
