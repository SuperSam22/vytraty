// Нова версія: при запуску вмикається сама, під час роботи чекає на кнопку «Оновити»
let waiting = null;
let reloading = false;

export function applyUpdate() {
  reloading = true;
  waiting?.postMessage('activate');
}

export async function watchUpdates(onReady) {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) location.reload(); });
  const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  const ready = () => { waiting = reg.waiting; if (waiting && navigator.serviceWorker.controller) onReady(); };
  if (reg.waiting && navigator.serviceWorker.controller) {
    waiting = reg.waiting;
    applyUpdate();
    return;
  }
  reg.addEventListener('updatefound', () => {
    const worker = reg.installing;
    worker.addEventListener('statechange', () => { if (worker.state === 'installed') ready(); });
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
}
