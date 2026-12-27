import { h } from '../dom.js';
import { icon } from '../icons.js';
import { formatMoney } from '../money.js';
import { ringSegments, orbitCategories } from '../summary.js';

// Зміщення від центра у % ширини та висоти, за годинниковою стрілкою згори
const SPOTS = [[0, -41], [31, -31], [39.4, 0], [31, 31], [0, 41], [-31, 31], [-39.4, 0], [-31, -31]];
const R = 44;
const WIDTH = 12;
const GAP = 1.4;
const NS = 'http://www.w3.org/2000/svg';

function arc(color, length, offset) {
  const total = 2 * Math.PI * R;
  const el = document.createElementNS(NS, 'circle');
  const attrs = { cx: 50, cy: 50, r: R, fill: 'none', 'stroke-width': WIDTH, 'stroke-dasharray': `${length} ${total - length}`, 'stroke-dashoffset': -offset };
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.style.stroke = `var(${color})`;
  return el;
}

function ringSvg(segments, colorOf) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('aria-hidden', 'true');
  const total = 2 * Math.PI * R;
  if (segments.length < 2) {
    svg.append(arc(segments.length ? colorOf(segments[0].id) : '--track', total, 0));
    return svg;
  }
  let at = 0;
  for (const s of segments) {
    const len = s.share * total;
    svg.append(arc(colorOf(s.id), Math.max(len - GAP, 0.5), at + GAP / 2));
    at += len;
  }
  return svg;
}

export function orbit({ summary, categories, records, main, colorOf, onCategory, onMore, onRing }) {
  const sum = formatMoney(summary.expense, main);
  const items = orbitCategories(categories, summary.byCategory, records);
  const spot = (i) => ({ '--x': SPOTS[i][0], '--y': SPOTS[i][1] });
  return h('section', { className: 'orbit', 'aria-label': 'Витрати за категоріями' },
    h('button', { className: 'orbit__ring', 'aria-label': `Витрати за місяць ${sum}. Показати записи`, onclick: onRing },
      ringSvg(ringSegments(summary.byCategory), colorOf),
      h('span', { className: 'orbit__sum', style: { '--len': Math.max(sum.length, 7) } }, h('small', {}, 'Витрати'), h('strong', {}, sum))),
    items.map((c, i) => h('button', { className: 'orbit__item', style: { ...spot(i), '--c': `var(--c-${c.color})` }, 'aria-label': `Додати витрату: ${c.name}`, onclick: () => onCategory(c) },
      h('span', { className: 'badge' }, icon(c.icon, 31)), h('span', {}, c.name))),
    h('button', { className: 'orbit__item', style: spot(7), 'aria-label': 'Ще: усі категорії', onclick: onMore },
      h('span', { className: 'badge badge--more' }, icon('dots-three')), h('span', {}, 'Ще')));
}
