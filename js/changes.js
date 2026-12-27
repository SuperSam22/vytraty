// Фото лежать лише в базі (db.js): у записі є їхні id, у пам'ять вони не потрапляють.
// Зміна даних: { replaceAll?, put?: {records, categories, settings, deletedImports}, remove?: {…ключі} }.
// Одна зміна — одна транзакція в базі (db.js) і те саме в пам'яті (тут).
export const STORES = { records: 'id', categories: 'id', settings: 'key', deletedImports: 'key' };

export const emptyData = () => ({ records: [], categories: [], settings: [], deletedImports: [] });

export function applyChange(data, { replaceAll = false, put = {}, remove = {} }) {
  const next = {};
  for (const [store, key] of Object.entries(STORES)) {
    const map = new Map((replaceAll ? [] : data[store]).map((x) => [x[key], x]));
    for (const id of remove[store] ?? []) map.delete(id);
    for (const x of put[store] ?? []) map.set(x[key], x);
    next[store] = [...map.values()];
  }
  return next;
}

export const setting = (data, key, fallback = null) => data.settings.find((s) => s.key === key)?.value ?? fallback;

// Видалений імпортований запис лишає по собі лічильник, щоб повторний імпорт його не повернув
export function removeRecord(data, record) {
  const change = { remove: { records: [record.id], photos: record.photos ?? [] } };
  if (record.importKey) change.put = { deletedImports: [{ key: record.importKey, count: deletedCount(data, record.importKey) + 1 }] };
  return change;
}

export function restoreRecord(data, record, photos = []) {
  const change = { put: { records: [record], photos } };
  if (record.importKey) {
    const count = deletedCount(data, record.importKey) - 1;
    if (count > 0) change.put.deletedImports = [{ key: record.importKey, count }];
    else change.remove = { deletedImports: [record.importKey] };
  }
  return change;
}

const deletedCount = (data, key) => data.deletedImports.find((x) => x.key === key)?.count ?? 0;

// Новий курс не чіпає записів, у яких курс уже є
export const setRate = (data, rate, settings = []) => ({
  put: {
    settings: [{ key: 'rate', value: rate }, ...settings],
    records: data.records.filter((r) => !r.rate).map((r) => ({ ...r, rate })),
  },
});
