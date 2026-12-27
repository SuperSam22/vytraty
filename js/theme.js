const KEY = 'vytraty-theme'; // light | dark | system; те саме читає boot.js
const media = matchMedia('(prefers-color-scheme: dark)');

export const themeChoice = () => localStorage.getItem(KEY) ?? 'system';
export const isDark = () => document.documentElement.dataset.theme === 'dark';

export function setTheme(choice) {
  localStorage.setItem(KEY, choice);
  applyTheme();
}

export function applyTheme() {
  const choice = themeChoice();
  const dark = choice === 'dark' || (choice === 'system' && media.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#111111' : '#FFFDF7';
}

export function watchSystemTheme(onChange) {
  media.addEventListener('change', () => { applyTheme(); onChange(); });
}
