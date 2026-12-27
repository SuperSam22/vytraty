const c = (kind, id, name, icon, color) => ({ id: `${kind}-${id}`, kind, name, icon, color });

// color — ключ кольору з css/tokens.css (--c-…), свій відтінок для кожної теми
export const DEFAULT_CATEGORIES = [
  c('expense', 'food', 'Продукти', 'shopping-cart-simple', 'green'),
  c('expense', 'house', 'Дім', 'house', 'blue'),
  c('expense', 'bills', 'Рахунки', 'lightning', 'ochre'),
  c('expense', 'phone', 'Зв\u02BCязок', 'phone-call', 'cyan'),
  c('expense', 'transport', 'Транспорт', 'train-simple', 'violet'),
  c('expense', 'car', 'Авто', 'car-profile', 'slate'),
  c('expense', 'taxi', 'Таксі', 'taxi', 'olive'),
  c('expense', 'health', 'Здоров\u02BCя', 'heart', 'rose'),
  c('expense', 'sport', 'Спорт', 'person-simple-run', 'lime'),
  c('expense', 'clothes', 'Одяг', 't-shirt', 'plum'),
  c('expense', 'fun', 'Розваги', 'game-controller', 'orange'),
  c('expense', 'cafe', 'Кафе', 'fork-knife', 'cocoa'),
  c('expense', 'gifts', 'Подарунки', 'gift', 'pink'),
  c('expense', 'crypto', 'Крипто', 'currency-btc', 'teal'),
  c('income', 'salary', 'Зарплата', 'wallet', 'green'),
  c('income', 'deposits', 'Депозити', 'bank', 'blue'),
  c('income', 'gifts', 'Подарунки', 'gift', 'pink'),
  c('income', 'crypto', 'Крипто', 'currency-btc', 'teal'),
  c('income', 'other', 'Інше', 'coins', 'slate'),
];

export const COLORS = {
  green: 'Зелений', blue: 'Синій', ochre: 'Вохра', cyan: 'Блакитний', violet: 'Фіалковий', slate: 'Сірий', olive: 'Оливковий',
  rose: 'Рожевий', lime: 'Салатовий', plum: 'Пурпуровий', orange: 'Помаранчевий', cocoa: 'Коричневий', pink: 'Бузковий', teal: 'Бірюзовий',
};

// Для порівняння назв: регістр, пробіли й різні апострофи не важать
export const normalizeText = (text) => String(text).toLowerCase().replace(/['’ʼ`‘]/g, '').replace(/\s+/g, ' ').trim();

export const findCategory = (categories, kind, name) =>
  categories.find((c) => c.kind === kind && normalizeText(c.name) === normalizeText(name));

export function newCategory(categories, kind, name) {
  const used = categories.filter((c) => c.kind === kind).map((c) => c.color);
  const colors = Object.keys(COLORS).reverse(); // з кінця: перші кольори мають найуживаніші категорії
  const count = (color) => used.filter((x) => x === color).length;
  const color = colors.reduce((best, x) => (count(x) < count(best) ? x : best));
  return { id: newId(), kind, name: name.slice(0, 40), icon: 'tag', color };
}

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

// Перенесення записів і видалення категорії однією дією
export const moveAndRemoveCategory = (records, id, targetId) => ({
  put: { records: records.filter((r) => r.categoryId === id).map((r) => ({ ...r, categoryId: targetId })) },
  remove: { categories: [id] },
});
