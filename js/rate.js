import { parseRate } from './money.js';
import { isISODate } from './dates.js';

// Офіційний курс НБУ. Запит містить лише дату: жодних даних користувача
const SOURCE = 'https://bank.gov.ua/NBUStatService/v1/statdirectory/exchangenew?json&valcode=EUR&date=';

// Відповідь → { rate, date } або null, якщо вона не схожа на курс
export function readRate(answer) {
  const row = Array.isArray(answer) ? answer.find((x) => x?.cc === 'EUR') : null;
  if (typeof row?.rate !== 'number') return null;
  const rate = parseRate(row.rate.toFixed(4));
  const date = String(row.exchangedate).split('.').reverse().join('-');
  return rate && isISODate(date) ? { rate, date } : null;
}

// Кидає помилку, якщо немає зв'язку або відповідь незрозуміла
export async function fetchRate(day, wait = 8000) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), wait);
  try {
    const answer = await fetch(SOURCE + day.replaceAll('-', ''), { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: stop.signal });
    if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
    const found = readRate(await answer.json());
    if (!found) throw new Error('Немає курсу');
    return found;
  } finally { clearTimeout(timer); }
}
