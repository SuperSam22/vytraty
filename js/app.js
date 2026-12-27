import { openStore } from './db.js';
import { setting, removeRecord, restoreRecord, setRate } from './changes.js';
import { DEFAULT_CATEGORIES, newCategory, newId, moveAndRemoveCategory } from './categories.js';
import { shiftMonth, monthOf, today, toISO, daysBetween, shiftDay } from './dates.js';
import { formatMoney } from './money.js';
import { exportCsv } from './csv.js';
import { makeBackup, readBackup, withPhotos } from './backup.js';
import { fetchRate } from './rate.js';
import { saveFile } from './files.js';
import { makePhoto, formatSize, MAX_PHOTOS } from './photos.js';
import { photosScreen } from './ui/photos.js';
import { watchUpdates, applyUpdate } from './update.js';
import { setTheme, themeChoice, isDark, applyTheme, watchSystemTheme } from './theme.js';
import { h } from './dom.js';
import { home } from './ui/home.js';
import { amountScreen, pickScreen, newDraft, editDraft, draftAmount } from './ui/add.js';
import { incomeScreen } from './ui/income.js';
import { settingsScreen } from './ui/settings.js';
import { categoriesScreen, categoryScreen } from './ui/categories.js';
import { importScreen } from './ui/import.js';
import { dialog, askRate, select } from './ui/parts.js';

const BACKUP_DAYS = 30;
const SNOOZE_DAYS = 7;
const app = document.getElementById('app');
const toastEl = document.getElementById('toast');
const ui = { month: monthOf(today()), filter: null, tip: 0, saved: false, updateReady: false, homeScroll: 0, persisted: false };
let store;

const get = (key, fallback) => setting(store.data, key, fallback);
const main = () => get('main', 'UAH');
const shown = () => get('shown') ?? main(); // у якій валюті показувати суми
const rate = () => get('rate');
const rateAuto = () => get('rateAuto', true);
const put = (key, value) => commit({ put: { settings: [{ key, value }] } });

// --- Збереження ---

async function commit(change) {
  hideToast();
  try {
    await store.commit(change);
    return true;
  } catch {
    toast('Не вдалося зберегти. Перевір, чи є вільне місце на телефоні.');
    return false;
  }
}

async function keepStorage() {
  try {
    ui.persisted = (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false;
  } catch { ui.persisted = false; }
}

// --- Екрани: стек, пов'язаний із системною кнопкою «Назад» ---

const stack = []; // функції, що будують екран

function render() {
  const screen = stack.at(-1);
  app.replaceChildren(screen ? screen() : homeScreen());
}

function open(screen) {
  hideToast();
  if (!stack.length) ui.homeScroll = scrollY;
  stack.push(screen);
  history.pushState({ depth: stack.length }, '');
  render();
  scrollTo(0, 0);
}

const close = () => history.back();

// Закриває екрани, доки не залишиться depth; 0 — головний
const goHome = (depth = 0) => new Promise((resolve) => {
  if (stack.length <= depth) { render(); resolve(); return; }
  addEventListener('popstate', () => resolve(), { once: true });
  history.go(depth - stack.length);
});

addEventListener('popstate', (e) => {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  stack.length = Math.min(stack.length, e.state?.depth ?? 0);
  render();
  scrollTo(0, stack.length ? 0 : ui.homeScroll);
});

// --- Головний екран ---

function homeScreen() {
  return home({
    ...ui, records: store.data.records, categories: store.data.categories, main: shown(), helper: get('helper', true), backupDue: backupDue(),
  }, {
    month: changeMonth,
    currency: switchCurrency,
    income: openIncome,
    theme: () => { setTheme(isDark() ? 'light' : 'dark'); render(); },
    add: (kind, category) => openAmount(newDraft(kind, main(), category)),
    more: () => { const draft = { ...newDraft('expense', main()), from: 0 }; openPick(draft, 'first'); },
    edit: openRecord,
    filter: (id) => { ui.filter = id; render(); document.getElementById('records')?.scrollIntoView(); },
    tip: () => { ui.tip += 1; ui.saved = false; render(); },
    settings: openSettings,
    import: openImport,
    rate: changeRate,
    backup,
    snooze: async () => { await put('remindAfter', shiftDay(today(), SNOOZE_DAYS)); render(); },
    update: applyUpdate,
  });
}

function changeMonth(step) {
  Object.assign(ui, { month: shiftMonth(ui.month, step), filter: null, tip: 0, saved: false });
  render();
}

async function switchCurrency() {
  if (await put('shown', shown() === 'UAH' ? 'EUR' : 'UAH')) render();
}

function openIncome() {
  open(() => incomeScreen({ records: store.data.records, categories: store.data.categories, month: ui.month, main: shown() }, {
    close,
    month: changeMonth,
    currency: switchCurrency,
    edit: openRecord,
    add: () => openAmount(newDraft('income', main())),
  }));
}

async function openRecord(r) {
  const depth = stack.length;
  const photos = await store.photos(r.photos).catch(() => []);
  if (stack.length === depth) openAmount(editDraft(r, store.data.categories.find((c) => c.id === r.categoryId), photos));
}

function backupDue() {
  if (!store.data.records.length || get('remindAfter', '') > today()) return false;
  const last = get('lastBackup') ?? toISO(new Date(store.data.records.reduce((min, r) => Math.min(min, r.created), Infinity)));
  return daysBetween(last, today()) > BACKUP_DAYS;
}

// --- Додавання й редагування ---

function openAmount(draft) {
  draft.from ??= stack.length; // куди повернутися після збереження
  open(() => amountScreen(draft, { main: main(), rate: rate() }, {
    close,
    pick: () => openPick(draft, draft.category ? 'change' : 'save'),
    save: () => save(draft),
    photos: () => openPhotos(draft),
    remove: () => remove(draft),
  }));
}

function openPhotos(draft) {
  open(() => photosScreen(draft, {
    close: () => { hideToast(); close(); },
    remove: (photo) => { draft.photos = draft.photos.filter((p) => p !== photo); render(); },
    // Повертає пояснення, якщо щось не додалося
    add: async (files) => {
      const added = [];
      let failed = 0;
      for (const file of files.slice(0, MAX_PHOTOS - draft.photos.length)) {
        try { added.push(await makePhoto(file)); } catch { failed += 1; }
      }
      const extra = files.length > MAX_PHOTOS - draft.photos.length;
      draft.photos = [...draft.photos, ...added];
      if (added.length && stack.length) render();
      if (failed) toast(added.length ? 'Частину фото не вдалося відкрити' : 'Не вдалося відкрити це фото. Спробуй інше.');
      else if (extra) toast(`Додано лише перші: до запису можна не більше ${MAX_PHOTOS} фото`);
    },
  }));
}

// mode: 'save' — вибір одразу зберігає, 'change' — повертає до суми, 'first' — спершу категорія, потім сума
function openPick(draft, mode) {
  open(() => pickScreen(draft, { categories: store.data.categories, saves: mode === 'save' }, {
    close,
    choose: (category) => {
      if (mode === 'save') { save({ ...draft, category }); return; }
      draft.category = category;
      if (mode === 'change') close(); else openAmount(draft);
    },
  }));
}

let saving = false;
async function save(draft) {
  if (saving) return;
  saving = true;
  try {
    const old = draft.record;
    const needsRate = () => draft.currency !== main() && !(old?.rate ?? rate());
    if (needsRate()) await refreshRate(3000);
    if (needsRate()) {
      const value = await askRate(null, 'Щоб порахувати цей запис у підсумках, вкажи курс. Він збережеться разом із записом.');
      if (!value || !await commit(setRate(store.data, value))) return;
    }
    const kept = new Set(draft.photos.map((p) => p.id));
    const before = new Set(old?.photos ?? []);
    const record = withPhotos({
      ...old, id: old?.id ?? newId(), created: old?.created ?? Date.now(), rate: old?.rate ?? rate(),
      kind: draft.kind, categoryId: draft.category.id, note: draft.note.trim(), amount: draftAmount(draft), currency: draft.currency, date: draft.date,
    }, [...kept]);
    const change = {
      put: { records: [record], photos: draft.photos.filter((p) => !before.has(p.id)) },
      remove: { photos: [...before].filter((id) => !kept.has(id)) },
    };
    if (!await commit(change)) return;
    ui.month = monthOf(record.date);
    if (!old) { ui.filter = null; ui.tip = 0; ui.homeScroll = 0; }
    ui.saved = !old;
    await goHome(draft.from);
    toast(old ? 'Зміни збережено' : `Додано: ${draft.category.name}, ${formatMoney(record.amount, record.currency)}`);
    keepStorage();
  } finally { saving = false; }
}

async function remove({ record, from }) {
  const photos = await store.photos(record.photos).catch(() => []); // для «Скасувати»
  if (!await commit(removeRecord(store.data, record))) return;
  ui.saved = false;
  await goHome(from);
  toast('Запис видалено', { label: 'Скасувати', run: async () => { if (await commit(restoreRecord(store.data, record, photos))) render(); } });
}

// --- Курс ---

let rateTask = null;

// Раз на день бере курс НБУ. Без зв'язку лишається останній відомий
function refreshRate(wait) {
  if (!rateAuto() || get('rateInfo')?.checked === today()) return Promise.resolve(false);
  rateTask ??= (async () => {
    try {
      const day = today();
      const found = await fetchRate(day, wait);
      if (!rateAuto()) return false; // вимкнули, поки чекали
      await store.commit(setRate(store.data, found.rate, [{ key: 'rateInfo', value: { date: found.date, checked: day } }]));
      if (!stack.length || stack.at(-1) === settingsView) render();
      return true;
    } catch { return false; } finally { rateTask = null; }
  })();
  return rateTask;
}

async function switchRateAuto(on) {
  if (!await commit({ put: { settings: [{ key: 'rateAuto', value: on }] }, remove: on ? { settings: ['rateInfo'] } : {} })) { render(); return; }
  if (!on) return;
  toast(await refreshRate() ? 'Курс оновлено' : 'Не вдалося отримати курс. Спробую ще раз, коли буде інтернет.');
}

async function changeRate() {
  const manual = Boolean(rate()); // перший курс, введений без інтернету, автооновлення не вимикає
  const value = await askRate(rate(), manual
    ? `Новий курс діятиме для нових записів. Старі залишаться зі своїм.${rateAuto() ? ' Оновлення з інтернету вимкнеться.' : ''}`
    : 'Курс запишеться в усі записи, які його ще не мають. Для старої історії підсумки будуть приблизними.');
  if (!value) return;
  const change = setRate(store.data, value, manual ? [{ key: 'rateAuto', value: false }] : []);
  if (await commit({ ...change, remove: { settings: ['rateInfo'] } })) { render(); toast('Курс збережено'); }
}

// --- Налаштування ---

const openSettings = () => open(settingsView);

function settingsView() {
  return settingsScreen({
    theme: themeChoice(), main: main(), rate: rate(), rateAuto: rateAuto(), rateInfo: get('rateInfo'), helper: get('helper', true), lastBackup: get('lastBackup'), persisted: ui.persisted, count: store.data.records.length,
    photos: store.data.records.reduce((n, r) => n + (r.photos?.length ?? 0), 0),
  }, {
    close,
    theme: (t) => { setTheme(t); render(); },
    helper: async (on) => { await put('helper', on); },
    main: async (currency) => { await commit({ put: { settings: [{ key: 'main', value: currency }] }, remove: { settings: ['shown'] } }); render(); },
    rate: changeRate,
    rateAuto: switchRateAuto,
    categories: () => openCategories(),
    import: openImport,
    csv: async () => {
      if (!store.data.records.length) { toast('Записів ще немає'); return; }
      await saveFile(`vytraty-${today()}.csv`, [exportCsv(store.data.records, store.data.categories)], 'text/csv');
    },
    backup,
    restore,
  });
}

async function backup() {
  const ids = store.data.records.flatMap((r) => r.photos ?? []);
  let parts;
  if (ids.length) toast('Готую копію…');
  try { parts = makeBackup(store.data, await store.photos(ids), themeChoice()); } catch { toast('Не вдалося підготувати копію'); return; }
  if (ids.length) {
    hideToast();
    // «Поділитися» на iPhone працює лише одразу після дотику, тому після підготовки потрібна кнопка
    const size = formatSize(new Blob(parts).size);
    if (!await dialog({ title: 'Копія готова', action: 'Зберегти файл', content: [h('p', {}, `Записів: ${store.data.records.length}, фото: ${ids.length}. Розмір файлу ${size}.`)] })) return;
  }
  if (!await saveFile(`vytraty-backup-${today()}.json`, parts, 'application/json')) return;
  if (await put('lastBackup', today())) { render(); toast('Резервну копію створено'); }
}

async function restore(file) {
  let copy;
  try { copy = readBackup(await file.text()); } catch (error) {
    await dialog({ title: 'Копію не відновлено', action: 'Зрозуміло', cancel: false, content: [h('p', {}, `${error.message} Поточні записи не змінено.`)] });
    return;
  }
  const yes = await dialog({
    title: 'Відновити з копії?', action: 'Замінити дані', danger: true,
    content: [h('p', {}, `У копії записів: ${copy.data.records.length}${copy.photos.length ? `, фото: ${copy.photos.length}` : ''}. Зараз у застосунку: ${store.data.records.length}.`), h('p', {}, 'Усі поточні дані, разом із фото, буде замінено. Скасувати це не можна.')],
  });
  if (!yes) return;
  // Файл, з якого відновлено, і є свіжою копією цих даних
  const settings = [...copy.data.settings, { key: 'lastBackup', value: today() }];
  if (!await commit({ replaceAll: true, put: { ...copy.data, settings, photos: copy.photos } })) return;
  setTheme(copy.theme);
  Object.assign(ui, { month: monthOf(today()), filter: null, tip: 0, saved: false, homeScroll: 0 });
  await goHome();
  toast(`Відновлено, записів: ${copy.data.records.length}`);
  refreshRate();
}

function openImport() {
  open(() => importScreen({ getData: () => store.data, getRate: rate }, {
    close,
    commit,
    done: async (records) => {
      const last = records.map((r) => r.date).sort().at(-1);
      if (!store.data.records.some((r) => monthOf(r.date) === ui.month)) ui.month = monthOf(last);
      Object.assign(ui, { filter: null, tip: 0, saved: false, homeScroll: 0 });
      await goHome();
      toast(`Імпортовано, записів: ${records.length}`);
      keepStorage();
    },
  }));
}

// --- Категорії ---

function openCategories() {
  let kind = 'expense';
  open(() => categoriesScreen({ categories: store.data.categories, records: store.data.records, kind }, {
    close,
    kind: (k) => { kind = k; render(); },
    edit: (c) => openCategory(c, false),
    create: () => openCategory(newCategory(store.data.categories, kind, ''), true),
  }));
}

function openCategory(category, isNew) {
  open(() => categoryScreen({ category, isNew, categories: store.data.categories }, {
    close,
    save: async (c) => { if (await commit({ put: { categories: [c] } })) { close(); toast('Категорію збережено'); } },
    remove: () => removeCategory(category),
  }));
}

async function removeCategory(category) {
  const { categories, records } = store.data;
  const others = categories.filter((c) => c.kind === category.kind && c.id !== category.id);
  if (!others.length) { toast('Має лишитися хоча б одна категорія'); return; }
  const count = records.filter((r) => r.categoryId === category.id).length;
  let target = '';
  const error = h('p', { className: 'error', role: 'alert' });
  const answer = await dialog({
    title: `Видалити «${category.name}»?`, action: count ? 'Перенести й видалити' : 'Видалити', danger: true,
    content: count
      ? [h('p', {}, `У цій категорії записів: ${count}. Вибери, куди їх перенести.`), select('Нова категорія', [['', 'Не вибрано'], ...others.map((c) => [c.id, c.name])], '', (v) => { target = v; error.textContent = ''; }), error]
      : [h('p', {}, 'Записів у ній немає.')],
    submit: () => {
      if (count && !target) { error.textContent = 'Спершу вибери категорію для записів.'; return undefined; }
      return true;
    },
  });
  if (!answer || !await commit(moveAndRemoveCategory(store.data.records, category.id, target))) return;
  if (ui.filter === category.id) ui.filter = null;
  close();
  toast('Категорію видалено');
}

// --- Повідомлення ---

let toastTimer;
function hideToast() {
  clearTimeout(toastTimer);
  toastEl.classList.remove('on');
}
function toast(text, action) {
  toastEl.replaceChildren(h('span', {}, text), ...(action ? [h('button', { onclick: () => { hideToast(); action.run(); } }, action.label)] : []));
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 8000 : 3000);
}

// --- Запуск ---

async function start() {
  applyTheme();
  try {
    store = await openStore();
    if (!store.data.categories.length) await store.commit({ put: { categories: DEFAULT_CATEGORIES } });
  } catch {
    app.replaceChildren(h('main', { className: 'page page--plain' }, h('h1', { className: 'fail' }, 'Не вдалося відкрити записи'),
      h('p', {}, 'Закрий інші вкладки застосунку й відкрий його ще раз. У приватному режимі браузера записи не зберігаються.')));
    return;
  }
  history.replaceState({ depth: 0 }, '');
  try { ui.persisted = (await navigator.storage?.persisted?.()) ?? false; } catch { /* не підтримується */ }
  render();
  watchSystemTheme(render);
  // Після повернення з іншої вкладки показуємо свіжі дані; незбережене введення не чіпаємо
  let day = today();
  refreshRate();
  addEventListener('online', () => refreshRate());
  document.addEventListener('visibilitychange', async () => {
    if (!document.hidden) refreshRate();
    if (document.hidden || stack.length) return;
    await store.reload().catch(() => location.reload());
    if (day !== today()) { if (ui.month === monthOf(day)) ui.month = monthOf(today()); day = today(); }
    if (!stack.length) render();
  });
  watchUpdates(() => { ui.updateReady = true; if (!stack.length) render(); }).catch(() => {});
}

start();
