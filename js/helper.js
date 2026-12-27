import { convert, formatMoney } from './money.js';
import { today, monthOf, shiftDay } from './dates.js';

const WINDOW = 30; // днів для «зазвичай»
const MIN_HISTORY = 7; // з коротшою історією порівняння нічого не варте
const LITTLE = 0.6;
const MUCH = 1.5;
const NBSP = '\u00A0';

// Середні витрати за день за останні 30 днів без сьогодні; null, якщо історії замало
export function usualDay(records, main, now) {
  const from = shiftDay(now, -WINDOW);
  const past = records.filter((r) => r.date < now && r.date >= from);
  if (!past.length) return null;
  const first = past.reduce((min, r) => (r.date < min ? r.date : min), now);
  let days = 0;
  for (let d = first; d < now; d = shiftDay(d, 1)) days += 1;
  const sum = past.filter((r) => r.kind === 'expense')
    .reduce((s, r) => s + (convert(r.amount, r.currency, main, r.rate) ?? 0), 0);
  return days >= MIN_HISTORY && sum > 0 ? sum / days : null;
}

function todayTip(records, main, now) {
  const spent = records.filter((r) => r.kind === 'expense' && r.date === now)
    .reduce((s, r) => s + (convert(r.amount, r.currency, main, r.rate) ?? 0), 0);
  if (!spent) return { mood: 'calm', text: 'Сьогодні витрат ще не записано.' };
  const usual = usualDay(records, main, now);
  const money = formatMoney(spent, main);
  if (usual && spent <= usual * LITTLE) return { mood: 'happy', text: `Сьогодні лише ${money}, менше, ніж зазвичай. Так тримати!` };
  if (usual && spent >= usual * MUCH) return { mood: 'think', text: `Сьогодні вже ${money}. Зазвичай за день близько ${formatMoney(Math.round(usual / 100) * 100, main)}.` };
  return { mood: 'calm', text: `Сьогодні витрачено ${money}.` };
}

// Репліки помічника: лише те, що видно з записів
export function helperTips({ summary, records, month, main, nameOf }, now = today()) {
  if (!records.length) return [{ mood: 'waiting', text: 'Привіт! Запиши першу витрату, а я порахую.' }];
  if (!summary.records.length) return [{ mood: 'waiting', text: 'Цього місяця записів немає. Рахувати поки нічого.' }];
  const tips = month === monthOf(now) ? [todayTip(records, main, now)] : [];
  const [top] = summary.byCategory;
  if (top) tips.push({ mood: 'calm', text: `Найбільше пішло на «${nameOf(top.id)}»: ${Math.round(top.share * 100)}${NBSP}% витрат.` });
  if (summary.income > 0 && summary.balance > 0) {
    tips.push({ mood: 'happy', text: `Залишилося ${Math.round((summary.balance / summary.income) * 100)}${NBSP}% надходжень: ${formatMoney(summary.balance, main)}.` });
  } else if (summary.income > 0 && summary.balance < 0) {
    tips.push({ mood: 'think', text: `Витрати більші за надходження на ${formatMoney(-summary.balance, main)}.` });
  }
  return tips;
}
