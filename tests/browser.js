import { openStore } from '../js/db.js';
import { DEFAULT_CATEGORIES } from '../js/categories.js';
import { parseCsv, MONEFY_MAPPING } from '../js/csv.js';
import { planImport, buildImport } from '../js/import.js';
import { removeRecord, restoreRecord, setRate } from '../js/changes.js';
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
  const text = makeBackup(store.data, [], 'dark').join('');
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
const photo = (id) => ({ id, type: 'image/jpeg', bytes: new Uint8Array([0xFF, 0xD8, 7]).buffer });
await test('фото: запис, видалення, «Скасувати», відновлення копії', async (store) => {
  await load(store);
  const record = { ...store.data.records[0], photos: ['a', 'b'] };
  await store.commit({ put: { records: [record], photos: [photo('a'), photo('b')] } });
  const text = makeBackup(store.data, await store.photos(['a', 'b']), 'light').join('');
  const kept = await store.photos(record.photos);
  equal(kept.map((p) => p.id), ['a', 'b']);
  await store.commit(removeRecord(store.data, record));
  equal((await store.photos(['a', 'b'])).length, 0);
  await store.commit(restoreRecord(store.data, record, kept));
  equal([...new Uint8Array((await store.photos(['b']))[0].bytes)], [255, 216, 7]);
  await store.commit({ put: { photos: [photo('зайве')] } });
  const copy = readBackup(text);
  await store.commit({ replaceAll: true, put: { ...copy.data, photos: copy.photos } });
  equal((await store.photos(['a', 'b', 'зайве'])).length, 2);
  await same(store);
});
await test('база першої версії оновлюється без втрат', async (store) => {
  store.db.close();
  await new Promise((resolve) => { indexedDB.deleteDatabase(NAME).onsuccess = resolve; });
  const old = await new Promise((resolve) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => { for (const [s, k] of Object.entries({ records: 'id', categories: 'id', settings: 'key', deletedImports: 'key' })) r.result.createObjectStore(s, { keyPath: k }); };
    r.onsuccess = () => resolve(r.result);
  });
  const tx = old.transaction(['records', 'settings'], 'readwrite');
  tx.objectStore('records').put({ id: 'r1', amount: 100 });
  tx.objectStore('settings').put({ key: 'rate', value: 5 });
  await new Promise((resolve) => { tx.oncomplete = resolve; });
  old.close();
  const next = await openStore(NAME);
  equal(next.data.records, [{ id: 'r1', amount: 100 }]);
  equal(next.data.settings, [{ key: 'rate', value: 5 }]);
  await next.commit({ put: { photos: [photo('x')] } });
  equal((await next.photos(['x'])).length, 1);
  next.db.close();
});
indexedDB.deleteDatabase(NAME);
document.getElementById('sum').textContent = failed ? `Помилок: ${failed}` : 'Усі тести пройшли';
