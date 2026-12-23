import { FLOORS, FURNITURE, LAYOUTS, PALETTES, WALL_COLORS, WALL_FINISHES, WALLS, byId, furnitureType } from './catalog.js';

/** Inside faces of the walls, in metres. */
export const ROOM = { x0: -3.8, x1: 3.8, z0: -5.8, z1: -0.2 };
/** Kept free of solid furniture so nobody can block the entrance. */
export const DOORWAY = { x0: -0.7, x1: 0.7, z0: -1.1, z1: -0.2 };
export const MAX_ITEMS = 40;
const SNAP = 0.15;
const EPS = 1e-4;

/* ------------------------------------------------------------------ placement */
export function footprint(item, x = item.x, z = item.z) {
  const t = furnitureType(item.type);
  const [w, d] = item.rot % 2 ? [t.d, t.w] : [t.w, t.d];
  return { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 };
}
const layerOf = (item) => furnitureType(item.type).layer || 'solid';
const overlaps = (a, b) => a.x0 < b.x1 - EPS && a.x1 > b.x0 + EPS && a.z0 < b.z1 - EPS && a.z1 > b.z0 + EPS;

/** Is the piece inside the room and clear of the doorway and of others on its layer? */
export function isFree(item, items) {
  const f = footprint(item);
  if (f.x0 < ROOM.x0 - EPS || f.x1 > ROOM.x1 + EPS || f.z0 < ROOM.z0 - EPS || f.z1 > ROOM.z1 + EPS) return false;
  const layer = layerOf(item);
  if (layer === 'rug') return true; // rugs may overlap
  if (layer === 'solid' && overlaps(f, DOORWAY)) return false;
  return !items.some((o) => o.id !== item.id && layerOf(o) === layer && overlaps(f, footprint(o)));
}

/** Keep a position inside the room and pull it flush when it is close to a wall. */
export function snapToRoom(item, x, z) {
  const f = footprint(item, 0, 0);
  const fit = (v, lo, hi) => (v < lo + SNAP ? lo : v > hi - SNAP ? hi : v);
  const round = (v) => Math.round(v * 1000) / 1000;
  return { x: round(fit(x, ROOM.x0 - f.x0, ROOM.x1 - f.x1)), z: round(fit(z, ROOM.z0 - f.z0, ROOM.z1 - f.z1)) };
}

/** Where the piece ends up when dragged to (x, z): there, slid along an obstacle, or not moved. */
export function dragTo(item, x, z, items) {
  const to = snapToRoom(item, x, z);
  for (const p of [to, { x: to.x, z: item.z }, { x: item.x, z: to.z }]) {
    if (isFree({ ...item, ...p }, items)) return p;
  }
  return { x: item.x, z: item.z };
}

/** Nearest free position to (x, z) within `reach` metres, or null. */
export function findSpot(item, x, z, items, reach = 8) {
  for (let r = 0; r <= reach; r += 0.2) {
    const n = r ? Math.ceil((2 * Math.PI * r) / 0.25) : 1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const p = snapToRoom(item, x + Math.cos(a) * r, z + Math.sin(a) * r);
      if (Math.hypot(p.x - x, p.z - z) <= reach + SNAP && isFree({ ...item, ...p }, items)) return p;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ the design document */
export const paletteOf = (type) => PALETTES[furnitureType(type).palette];

function layoutItems(id) {
  return byId(LAYOUTS, id).items.map(([type, x, z, rot, color], i) => ({ id: `${id}-${i}`, type, x, z, rot, color }));
}

export function defaultDesign() {
  return {
    v: 1,
    walls: Object.fromEntries(WALLS.map((w) => [w.id, { color: 'white', finish: 'paint' }])),
    floor: 'oak',
    layout: 'lounge',
    items: layoutItems('lounge'),
  };
}

/** Turn anything (old save, edited link) into a valid design. Unknown or impossible parts are dropped. */
export function cleanDesign(raw) {
  const d = defaultDesign();
  if (!raw || typeof raw !== 'object') return d;
  for (const w of WALLS) {
    const from = raw.walls?.[w.id];
    if (byId(WALL_COLORS, from?.color)) d.walls[w.id].color = from.color;
    if (byId(WALL_FINISHES, from?.finish)) d.walls[w.id].finish = from.finish;
  }
  if (byId(FLOORS, raw.floor)) d.floor = raw.floor;
  if (byId(LAYOUTS, raw.layout)) d.layout = raw.layout;
  if (Array.isArray(raw.items)) {
    d.items = [];
    for (const r of raw.items.slice(0, MAX_ITEMS)) {
      if (!byId(FURNITURE, r?.type) || !Number.isFinite(r.x) || !Number.isFinite(r.z)) continue;
      const colors = paletteOf(r.type);
      const item = {
        id: `i${d.items.length}`, type: r.type, x: r.x, z: r.z,
        rot: Number.isInteger(r.rot) ? ((r.rot % 4) + 4) % 4 : 0,
        color: byId(colors, r.color) ? r.color : colors[0].id,
      };
      if (isFree(item, d.items)) d.items.push(item);
    }
  }
  return d;
}

/* Share links keep the whole design after the #, so nothing is sent to a server. All ids are ASCII. */
export function encodeDesign(d) {
  const compact = [
    1, WALLS.map((w) => [d.walls[w.id].color, d.walls[w.id].finish]), d.floor, d.layout,
    d.items.map((i) => [i.type, i.x, i.z, i.rot, i.color]),
  ];
  return btoa(JSON.stringify(compact)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodeDesign(text) {
  try {
    const [v, walls, floor, layout, items] = JSON.parse(atob(text.replace(/-/g, '+').replace(/_/g, '/')));
    if (v !== 1) return null;
    return cleanDesign({
      walls: Object.fromEntries(WALLS.map((w, i) => [w.id, { color: walls[i][0], finish: walls[i][1] }])),
      floor, layout,
      items: items.map(([type, x, z, rot, color]) => ({ type, x, z, rot, color })),
    });
  } catch {
    return null;
  }
}

/** Current design with undo / redo. Every change goes through `change`. */
export class DesignStore {
  constructor(design) {
    this.design = design;
    this.past = [];
    this.future = [];
    this.listeners = [];
    this._next = 0;
  }
  subscribe(fn) { this.listeners.push(fn); }
  _emit() { for (const fn of this.listeners) fn(this.design); }

  change(mutate) {
    const next = structuredClone(this.design);
    mutate(next);
    if (JSON.stringify(next) === JSON.stringify(this.design)) return;
    this.past.push(this.design);
    if (this.past.length > 100) this.past.shift();
    this.future = [];
    this.design = next;
    this._emit();
  }
  undo() { this._step(this.past, this.future); }
  redo() { this._step(this.future, this.past); }
  _step(from, to) {
    if (!from.length) return;
    to.push(this.design);
    this.design = from.pop();
    this._emit();
  }

  item(id) { return this.design.items.find((i) => i.id === id); }
  newId() {
    let id;
    do id = `n${this._next++}`; while (this.item(id));
    return id;
  }
  /** Swaps the furniture only; wall and floor choices stay. */
  applyLayout(id) {
    this.change((d) => { d.layout = id; d.items = layoutItems(id); });
  }
}
