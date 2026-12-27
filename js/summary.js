import { convert } from './money.js';

const SMALL_SHARE = 0.03;
const ORBIT_CATEGORIES = 7; // восьма позиція — «Ще»

export function monthSummary(records, month, main) {
  const list = records.filter((r) => r.date.startsWith(month));
  let expense = 0;
  let income = 0;
  let missing = 0; // записи без курсу, яких немає в підсумку
  const sums = { expense: new Map(), income: new Map() };
  for (const r of list) {
    const value = convert(r.amount, r.currency, main, r.rate);
    if (value === null) { missing += 1; continue; }
    if (r.kind === 'income') income += value; else expense += value;
    sums[r.kind].set(r.categoryId, (sums[r.kind].get(r.categoryId) ?? 0) + value);
  }
  const shares = (map, total) => [...map].map(([id, sum]) => ({ id, sum, share: total ? sum / total : 0 })).sort((a, b) => b.sum - a.sum);
  return { records: list, expense, income, balance: income - expense, missing, byCategory: shares(sums.expense, expense), incomeByCategory: shares(sums.income, income) };
}

// Дрібні категорії зливаються в «Інше» (id: null)
export function ringSegments(byCategory) {
  const big = byCategory.filter((x) => x.share >= SMALL_SHARE);
  const rest = byCategory.filter((x) => x.share < SMALL_SHARE && x.sum > 0);
  if (!rest.length) return big;
  return [...big, {
    id: null,
    sum: rest.reduce((s, x) => s + x.sum, 0),
    share: rest.reduce((s, x) => s + x.share, 0),
  }];
}

// Найбільші витрати місяця, далі найуживаніші, далі початковий порядок
export function orbitCategories(categories, byCategory, records) {
  const uses = new Map();
  for (const r of records) uses.set(r.categoryId, (uses.get(r.categoryId) ?? 0) + 1);
  const expense = categories.filter((c) => c.kind === 'expense');
  const top = byCategory.map((x) => expense.find((c) => c.id === x.id)).filter(Boolean);
  const others = expense.filter((c) => !top.includes(c))
    .sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0));
  return [...top, ...others].slice(0, ORBIT_CATEGORIES);
}
