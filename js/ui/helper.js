import { h } from '../dom.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};
const limb = (d) => s('path', { d, class: 'buddy__limb' });
const line = (d) => s('path', { d, class: 'buddy__line' });
const dot = (cx, cy, r = 3.6) => s('circle', { cx, cy, r, class: 'buddy__dot' });

const FACES = {
  calm: () => [dot(39, 30), dot(61, 30), line('M43 39q7 6 14 0')],
  happy: () => [line('M34 31q5-7 10 0'), line('M56 31q5-7 10 0'), line('M41 37q9 11 18 0')],
  think: () => [dot(39, 32), dot(61, 32), line('M34 24l9 1'), line('M57 23l9-3'), line('M44 41h12')],
  waiting: () => [dot(39, 30), dot(61, 30), dot(50, 40, 3)],
};
const ARMS = {
  calm: ['M20 62 9 74', 'M80 62 91 74'],
  happy: ['M20 58 7 44', 'M80 58 93 44'],
  think: ['M20 62 9 74', 'M80 66 92 60 84 48'],
  waiting: ['M20 62 9 74', 'M80 58 93 44'],
};
const KEYS = [...Array(5).fill('var(--screen)'), 'var(--c-orange)'];

// Помічник — маленький калькулятор, обличчя на екрані
export function buddy(mood, size) {
  const svg = s('svg', { viewBox: '0 0 100 116', width: size, height: size * 1.16, class: `buddy buddy--${mood}`, 'aria-hidden': 'true' });
  svg.append(
    limb('M39 96v14h-7'), limb('M61 96v14h7'), ...ARMS[mood].map(limb),
    s('rect', { x: 18, y: 4, width: 64, height: 96, rx: 15, class: 'buddy__case' }),
    s('rect', { x: 26, y: 13, width: 48, height: 36, rx: 8, class: 'buddy__screen' }),
    ...FACES[mood]());
  KEYS.forEach((color, i) => {
    const key = s('rect', { x: 26 + (i % 3) * 17, y: 57 + Math.floor(i / 3) * 17, width: 14, height: 13, rx: 4.5 });
    key.style.fill = color;
    svg.append(key);
  });
  return svg;
}

export function helper({ tips, tip, saved, onNext }) {
  const now = tips[tip % tips.length];
  const text = (saved ? 'Записав! ' : '') + now.text;
  const body = [buddy(saved && now.mood === 'calm' ? 'happy' : now.mood, 62), h('span', { className: 'helper__text' }, text)];
  return tips.length > 1
    ? h('button', { className: 'helper', 'aria-label': `${text} Показати інше`, onclick: onNext }, body)
    : h('div', { className: 'helper' }, body);
}
