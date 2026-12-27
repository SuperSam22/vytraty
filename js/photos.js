import { newId } from './categories.js';

export const MAX_PHOTOS = 5;
const AREA = 2.2e6; // пікселів: дрібний текст на чеку ще читається, файл орієнтовно до 0,5 МБ
const SIDE = 3200; // довгий чек не стискаємо по ширині
const QUALITY = 0.72;

export const photoSize = (w, h) => {
  const k = Math.min(1, Math.sqrt(AREA / (w * h)), SIDE / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
};

// Власна зменшена копія. Перемальовування прибирає й метадані, зокрема місце зйомки
export async function makePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [width, height] = photoSize(img.naturalWidth, img.naturalHeight);
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', QUALITY); });
    canvas.width = 0; // звільняє пам'ять на iPhone
    if (!blob) throw new Error('Не вдалося обробити фото');
    return { id: newId(), type: 'image/jpeg', bytes: await blob.arrayBuffer() };
  } finally { URL.revokeObjectURL(url); }
}

export function photoImage(photo, alt) {
  const img = new Image();
  const url = URL.createObjectURL(new Blob([photo.bytes], { type: photo.type }));
  img.alt = alt;
  img.onload = () => URL.revokeObjectURL(url);
  img.onerror = img.onload;
  img.src = url;
  return img;
}

export function toBase64(bytes) {
  const view = new Uint8Array(bytes);
  let text = '';
  for (let i = 0; i < view.length; i += 32768) text += String.fromCharCode(...view.subarray(i, i + 32768));
  return btoa(text);
}

export const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;

export const formatSize = (bytes) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1000))}\u00A0КБ` : `${(bytes / 1e6).toFixed(1).replace('.', ',')}\u00A0МБ`);
