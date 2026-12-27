import { openStore } from '../js/db.js';
import { DEFAULT_CATEGORIES } from '../js/categories.js';
import { parseCsv, MONEFY_MAPPING } from '../js/csv.js';
import { planImport, buildImport } from '../js/import.js';
import { removeRecord, setRate } from '../js/changes.js';
import { makeBackup, readBackup } from '../js/backup.js';
import { monefyCsv, ROWS } from './fixtures.js';

const NAME = 'vytraty-test';
const out = document.getElementById('out');
let failed = 0;
const equal = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };
const sorted = (data) => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, [...v].sort((a, b) => ((a.id ?? a.key) < (b.id ?? b.key) ? -1 : 1))]));

async function test(name, fn) {
  await new Promise((resolve) => { const r = indexedDB.deleteDatabase(NAME); r.onsuccess = resolve; r.onerror = resolve; });
  const store = await openStore(NAME);
  await store.commit({ put: { categories: DEFAULT_CATEGORIES } });
  const li = document.createElement('li');
  try { await fn(store); li.textContent = `Добре: ${name}`; } catch (e) { failed += 1; li.textContent = `ПОМИЛКА: ${name}. ${e.message}`; }
  store.db.close();
  out.append(li);
}
const plan = (store) => planImport(parseCsv(monefyCsv(...ROWS)), MONEFY_MAPPING, store.data);
const load = (store) => store.commit(buildImport(plan(store), store.data, null));
const same = async (store) => { const memory = sorted(store.data); await store.reload(); equal(sorted(store.data), memory); };

await test('імпорт, видалення й повторний імпорт після перезапуску', async (store) => {
  await load(store);
  await same(store);
  equal(store.data.records.length, 6);
  await store.commit(removeRecord(store.data, store.data.records[0]));
  await same(store);
  equal(plan(store).fresh.length, 0);
});
await test('курс записується разом із записами', async (store) => {
  await load(store);
  await store.commit(setRate(store.data, 485000));
  await same(store);
  equal(store.data.records.every((r) => r.rate === 485000), true);
});
await test('збій посеред імпорту нічого не записує', async (store) => {
  const change = buildImport(plan(store), store.data, null);
  change.put.records[4] = { ...change.put.records[4], bad: () => {} }; // функцію база не зберігає
  let error = null;
  try { await store.commit(change); } catch (e) { error = e; }
  equal(Boolean(error), true);
  equal(store.data.records.length, 0);
  await same(store);
  equal(store.data.categories.length, DEFAULT_CATEGORIES.length);
});
await test('копія відновлюється, пошкоджена не псує даних', async (store) => {
  await load(store);
  const before = sorted(store.data);
  const text = makeBackup(store.data, 'dark');
  let error = null;
  try { await store.commit({ replaceAll: true, put: readBackup(text.replace('"UAH"', '"XXX"')).data }); } catch (e) { error = e; }
  equal(Boolean(error), true);
  await same(store);
  equal(sorted(store.data), before);
  await store.commit(removeRecord(store.data, store.data.records[0]));
  await store.commit({ replaceAll: true, put: readBackup(text).data });
  await same(store);
  equal(sorted(store.data), before);
});
indexedDB.deleteDatabase(NAME);
document.getElementById('sum').textContent = failed ? `Помилок: ${failed}` : 'Усі тести пройшли';
