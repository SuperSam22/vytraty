// Звичайний скрипт у <head>: ставить тему до першого малювання, щоб не блимала інша
(function () {
  var choice = null;
  try { choice = localStorage.getItem('vytraty-theme'); } catch (e) { /* сховище закрите */ }
  if (choice === 'dark' || (choice !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)) {
    document.documentElement.dataset.theme = 'dark';
    document.querySelector('meta[name="theme-color"]').content = '#111111';
  }
})();
