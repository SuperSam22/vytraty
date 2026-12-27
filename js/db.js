import { STORES, emptyData, applyChange } from './changes.js';

export const DB_NAME = 'vytraty-expense-tracker';
export const DB_VERSION = 2;
const ALL = [...Object.keys(STORES), 'photos'];

export function openDb(name = DB_NAME) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, DB_VERSION);
    req.onupgradeneeded = (e) => {
      if (e.oldVersion < 1) for (const [store, keyPath] of Object.entries(STORES)) req.result.createObjectStore(store, { keyPath });
      if (e.oldVersion < 2) req.result.createObjectStore('photos', { keyPath: 'id' }); // { id, type, bytes }
    };
    req.onsuccess = () => {
      req.result.onversionchange = () => req.result.close();
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('База відкрита в іншій вкладці'));
  });
}

export function readAll(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(Object.keys(STORES));
    const data = emptyData();
    for (const store of Object.keys(STORES)) tx.objectStore(store).getAll().onsuccess = (e) => { data[store] = e.target.result; };
    tx.oncomplete = () => resolve(data);
    tx.onabort = () => reject(tx.error);
  });
}

export function readPhotos(db, ids) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('photos');
    const found = [];
    const os = tx.objectStore('photos');
    ids.forEach((id, i) => { os.get(id).onsuccess = (e) => { found[i] = e.target.result; }; });
    tx.oncomplete = () => resolve(found.filter(Boolean));
    tx.onabort = () => reject(tx.error);
  });
}

// Або записується все, або нічого
export function writeChange(db, { replaceAll = false, put = {}, remove = {} }) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALL, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Запис скасовано'));
    try {
      for (const store of ALL) {
        const os = tx.objectStore(store);
        if (replaceAll) os.clear();
        for (const key of remove[store] ?? []) os.delete(key);
        for (const value of put[store] ?? []) os.put(value);
      }
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

// Дані в пам'яті змінюються лише після успішного запису в базу
export async function openStore(name) {
  const db = await openDb(name);
  const store = {
    db,
    data: await readAll(db),
    async commit(change) {
      await writeChange(db, change);
      store.data = applyChange(store.data, change);
    },
    photos: (ids = []) => (ids.length ? readPhotos(db, ids) : Promise.resolve([])),
    async reload() { store.data = await readAll(db); },
  };
  return store;
}
