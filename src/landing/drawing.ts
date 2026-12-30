/*
 * Draws one floor plan from plans.js the way an architect's sheet shows it: solid walls,
 * glazing and door swings, floor finishes, the lift and stair, dimension lines, a scale bar
 * and numbered rooms that match the room schedule beside it.
 */
import { areaOf, type Plan, type PlanItem, type PlanRoom, type Pt, type RoomKind } from '../domain/plans.ts';

const SVG = 'http://www.w3.org/2000/svg';
export const el = <K extends keyof SVGElementTagNameMap>(parent: Element, name: K, attrs: Record<string, string | number> = {}, text?: string) => {
  const node = parent.appendChild(document.createElementNS(SVG, name));
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (text !== undefined) node.textContent = text;
  return node;
};
const line = (g: Element, x1: number, y1: number, x2: number, y2: number, cls: string = '') => el(g, 'line', { x1, y1, x2, y2, class: cls });

const OUTLINE = 'M0 0H12V10H3V5H0Z';
const outside = (x1: number, y1: number, x2: number, y2: number) => (x1 === 12 && x2 === 12) || (y1 === y2 && (y1 === 0 || y1 === 10));
const FINISH: Record<RoomKind, string> = { bed: 'wood', live: 'wood', hall: 'stone', wet: 'tile', out: 'deck', core: 'stone' };

function finishes(svg: Element) {
  const defs = el(svg, 'defs');
  const pattern = (id: string, w: number, h: number, d: string) => {
    const p = el(defs, 'pattern', { id: `fin-${id}`, width: w, height: h, patternUnits: 'userSpaceOnUse' });
    el(p, 'rect', { width: w, height: h, class: `ground ${id}` });
    el(p, 'path', { d, class: 'grain' });
  };
  pattern('wood', 1.2, .4, 'M0 0H1.2M0 .2H1.2M.3 0V.2M.9 .2V.4');
  pattern('stone', .6, .6, 'M0 0H.6M0 0V.6');
  pattern('tile', .3, .3, 'M0 0H.3M0 0V.3');
  pattern('deck', .18, 1, 'M0 0V1');
}

function item(g: Element, [type, x, y, w, h]: PlanItem) {
  const rect = (dx: number, dy: number, rw: number, rh: number, rx = .03) => el(g, 'rect', { x: x + dx, y: y + dy, width: rw, height: rh, rx });
  const oval = (cx: number, cy: number, rx: number, ry: number) => el(g, 'ellipse', { cx: x + cx, cy: y + cy, rx, ry });
  const chair = (cx: number, cy: number, flat: boolean) => el(g, 'rect', { x: x + cx - (flat ? .22 : .2), y: y + cy - (flat ? .2 : .22), width: flat ? .44 : .4, height: flat ? .4 : .44, rx: .12 });
  if (type === 'wc') { // cistern against the wall, bowl in front of it
    const tall = h >= w;
    rect(0, tall ? h - .18 : 0, tall ? w : .18, tall ? .18 : h);
    oval(tall ? w / 2 : .18 + (w - .18) / 2, tall ? (h - .18) / 2 : h / 2, tall ? w * .36 : (w - .18) / 2, tall ? (h - .18) / 2 : h * .36);
    return;
  }
  if (type === 'coffee') { rect(0, 0, w, h, .2); return; }
  rect(0, 0, w, h, type === 'sofa' ? .14 : .03);
  if (type === 'bed') { // pillows go against the nearest short wall; a turned-back cover below them
    if (w > h) { const n = h > 1.2 ? 2 : 1; for (let i = 0; i < n; i++) rect(.1, .1 + i * h / n, .38, h / n - .2, .1); line(g, x + .62, y, x + .62, y + h); line(g, x + .78, y, x + .62, y + .3); }
    else { rect(.1, .1, w - .2, .38, .1); line(g, x, y + .62, x + w, y + .62); line(g, x + w, y + .78, x + w - .3, y + .62); }
  }
  if (type === 'sofa') {
    const wide = w > h, long = wide ? w : h, seats = Math.max(2, Math.round((long - .36) / .7));
    rect(wide ? .18 : .26, wide ? .26 : .18, wide ? w - .36 : w - .44, wide ? h - .44 : h - .36, .06);
    for (let i = 1; i < seats; i++) {
      const t = .18 + (long - .36) * i / seats;
      if (wide) line(g, x + t, y + .26, x + t, y + h - .18); else line(g, x + .26, y + t, x + w - .18, y + t);
    }
  }
  if (type === 'table') {
    const long = w > h, n = Math.max(w, h) > 1.4 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n;
      if (long) { chair(t * w, -.25, true); chair(t * w, h + .25, true); } else { chair(-.25, t * h, false); chair(w + .25, t * h, false); }
    }
  }
  if (type === 'wardrobe') { line(g, x, y, x + w, y + h); line(g, x + w, y, x, y + h); }
  if (type === 'kitchen') { // sink with tap, and a four-ring hob
    const tall = h > w;
    const at = (t: number): Pt => (tall ? [w / 2, h * t] : [w * t, h / 2]);
    const [sx, sy] = at(.3);
    rect(sx - .22, sy - .22, .44, .44, .1);
    oval(sx, sy, .04, .04);
    for (const d of [-.13, .13]) for (const e of [-.14, .14]) { const [hx, hy] = at(.72); oval(hx + d, hy + e, .09, .09); }
  }
  if (type === 'bath') { rect(.08, .08, w - .16, h - .16, .22); oval(h > w ? w / 2 : .25, h > w ? .25 : h / 2, .05, .05); }
  if (type === 'basin') oval(w / 2, h / 2, w * .34, h * .34);
  if (type === 'washer') { oval(w / 2, h / 2, .24, .24); oval(w / 2, h / 2, .14, .14); }
}

function core(svg: Element) {
  const g = el(svg, 'g', { class: 'corework' });
  el(g, 'path', { d: 'M0 5V10H3', class: 'corewall' });
  el(g, 'rect', { x: .35, y: 5.35, width: 1.5, height: 1.75 });
  el(g, 'path', { d: 'M.35 5.35L1.85 7.1M1.85 5.35L.35 7.1' });
  el(g, 'rect', { x: .35, y: 7.6, width: 2.3, height: 2.15 });
  for (let x = .65; x < 2.6; x += .28) line(g, x, 7.6, x, 9.75);
  line(g, .35, 8.675, 2.65, 8.675);
  el(g, 'path', { d: 'M.6 9.2H2.3m-.2 -.14l.2 .14l-.2 .14' });
  el(g, 'text', { x: 2.4, y: 6.05 }, 'Lift');
  el(g, 'text', { x: 1.5, y: 7.42 }, 'Stair');
}

/** A chain of dimensions along one side. `at` turns (distance along, offset) into x, y. */
function chain(svg: Element, marks: number[], offset: number, turned: boolean) {
  const at = (t: number): Pt => (turned ? [offset, t] : [t, offset]);
  const g = el(svg, 'g', { class: 'dim' });
  line(g, ...at(marks[0]!), ...at(marks[marks.length - 1]!));
  for (const m of marks) {
    const [x, y] = at(m);
    line(g, x - .11, y + .11, x + .11, y - .11); // the architect's slash
    if (turned) line(g, 12.3, m, offset + .12, m); else line(g, m, offset - .12, m, -.3);
  }
  marks.slice(1).forEach((m, i) => {
    const mid = (m + marks[i]!) / 2, [x, y] = at(mid);
    el(g, 'text', turned ? { x: x + .3, y, transform: `rotate(90 ${x + .3} ${y})` } : { x, y: y - .13 }, (m - marks[i]!).toFixed(2));
  });
}
const marksOn = (rooms: PlanRoom[], pick: (p: Pt) => number | null, ends: number[]) => [...new Set([...ends, ...rooms.flatMap((r) => r[2].map(pick).filter((v) => v !== null))])].sort((a, b) => a - b);

/** Draws the plan into `svg` and returns the room schedule, one row for each numbered room. */
export function drawPlan(svg: SVGSVGElement, plan: Plan) {
  svg.replaceChildren();
  finishes(svg);
  const mine = (r: PlanRoom) => !plan.own || r[4] === plan.own;
  const fills = el(svg, 'g');
  for (const r of plan.rooms) el(fills, 'polygon', { points: r[2].join(' '), fill: `url(#fin-${FINISH[r[1]]})`, class: `room${mine(r) ? '' : ' other'}` });
  core(svg);
  el(svg, 'path', { d: OUTLINE, class: 'shell' });
  if (plan.own) line(svg, 5.2, 0, 5.2, 10, 'party');

  for (const [x1, y1, x2, y2] of plan.windows) {
    const out = outside(x1, y1, x2, y2), t = out ? .11 : .05, flat = y1 === y2;
    line(svg, x1, y1, x2, y2, out ? 'gap wide' : 'gap');
    for (const d of [-t, 0, t]) line(svg, x1 + (flat ? 0 : d), y1 + (flat ? d : 0), x2 + (flat ? 0 : d), y2 + (flat ? d : 0), d ? 'frame' : 'glass');
    for (const [x, y] of [[x1, y1], [x2, y2]]) line(svg, x - (flat ? 0 : t), y - (flat ? t : 0), x + (flat ? 0 : t), y + (flat ? t : 0), 'frame');
  }
  for (const [x, y, wall, width, side] of plan.doors) {
    const h = wall === 'h', end: Pt = h ? [x + width, y] : [x, y + width];
    const entry = x === 3 && !h; // the door from the landing, in the outside wall
    line(svg, x, y, end[0], end[1], entry ? 'gap wide' : 'gap');
    if (!side) { // sliding: two panels that pass each other
      const mid = width / 2;
      if (h) { line(svg, x, y - .03, x + mid + .1, y - .03, 'slide'); line(svg, x + mid - .1, y + .03, x + width, y + .03, 'slide'); }
      else { line(svg, x - .03, y, x - .03, y + mid + .1, 'slide'); line(svg, x + .03, y + mid - .1, x + .03, y + width, 'slide'); }
      continue;
    }
    const tip: Pt = h ? [x, y + side * width] : [x + side * width, y];
    const sweep = (h ? side > 0 : side < 0) ? 1 : 0;
    el(svg, 'path', { d: `M${tip}A${width} ${width} 0 0 ${sweep} ${end}`, class: 'swing' });
    line(svg, x, y, tip[0], tip[1], 'leaf');
  }
  const furniture = el(svg, 'g', { class: 'items' });
  for (const it of plan.items) item(furniture, it);
  el(svg, 'path', { d: 'M2.55 6.62L2.9 6.8L2.55 6.98Z', class: 'entry' });

  const schedule: { n: number; name: string; size: string; area: number; out: boolean }[] = [];
  for (const r of plan.rooms) {
    const [name, kind, outline, [x, y]] = r;
    if (kind === 'core' || !mine(r)) continue;
    const n = schedule.length + 1;
    const g = el(svg, 'g', { class: 'tag' });
    el(g, 'circle', { cx: x, cy: y, r: .3 });
    el(g, 'text', { x, y: y + .11 }, String(n));
    const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
    const size = outline.length === 4 ? `${(Math.max(...xs) - Math.min(...xs)).toFixed(1)} × ${(Math.max(...ys) - Math.min(...ys)).toFixed(1)} m` : 'L-shaped';
    schedule.push({ n, name, size, area: areaOf(outline), out: kind === 'out' });
  }

  chain(svg, marksOn(plan.rooms, ([x, y]) => (y === 0 ? x : null), [0, 12]), -.75, false);
  chain(svg, [0, 12], -1.45, false);
  chain(svg, marksOn(plan.rooms, ([x, y]) => (x === 12 ? y : null), [0, 10]), 12.75, true);
  chain(svg, [0, 10], 13.55, true);

  const bar = el(svg, 'g', { class: 'scale' });
  for (let i = 0; i < 5; i++) el(bar, 'rect', { x: 3 + i, y: 10.75, width: 1, height: .14, class: i % 2 ? 'even' : 'odd' });
  for (let i = 0; i <= 5; i += 1) el(bar, 'text', { x: 3 + i, y: 11.25 }, i === 5 ? '5 m' : String(i));
  return schedule;
}
