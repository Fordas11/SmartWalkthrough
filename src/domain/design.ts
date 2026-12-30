/*
 * One person's choices for one home: finishes and furniture, as plain data.
 * The 3D view follows it; saving, undo and share links work on it.
 */
import { FLOORS, FURNITURE, WALL_COLORS, WALL_FINISHES, byId, furnitureType, paletteOf } from './catalog.ts';
import { PLANS, type HomeId, type PlanItem, type RoomKind } from './plans.ts';
import { buildSpace, overlaps, roomAt, type Rect, type Space } from './space.ts';

export interface Item {
  id: string; type: string; x: number; z: number;
  /** quarter turns */
  rot: number; color: string;
  /** size from the floor plan, when it differs from the catalogue */
  w?: number; d?: number;
}
export interface WallLook { color: string; finish: string }
export interface Design {
  v: 2;
  home: HomeId;
  /** only what differs from the defaults, by face id and room id */
  walls: Record<string, WallLook>;
  floors: Record<string, string>;
  items: Item[];
}

export const MAX_ITEMS = 80;
export const DEFAULT_WALL: WallLook = { color: 'white', finish: 'paint' };
const DEFAULT_FLOOR: Record<RoomKind, string> = { bed: 'oak', live: 'oak', hall: 'concrete', wet: 'marble', out: 'ash', core: 'concrete' };
/** How far furniture stays from the middle of a wall. */
export const INSET = 0.1;
const SNAP = 0.15;
const EPS = 1e-4;

const spaces = new Map<HomeId, Space>();
export function spaceOf(home: HomeId): Space {
  if (!spaces.has(home)) spaces.set(home, buildSpace(PLANS[home]));
  return spaces.get(home)!;
}

export const floorOf = (d: Design, room: string) => d.floors[room] ?? DEFAULT_FLOOR[spaceOf(d.home).rooms.find((r) => r.id === room)!.kind];
export const wallOf = (d: Design, face: string) => d.walls[face] ?? DEFAULT_WALL;

/* ------------------------------------------------------------------ placement */
export function footprint(item: Item, x = item.x, z = item.z): Rect {
  const t = furnitureType(item.type);
  const [w, d] = [item.w ?? t.w, item.d ?? t.d];
  const [sx, sz] = item.rot % 2 ? [d, w] : [w, d];
  return { x0: x - sx / 2, x1: x + sx / 2, z0: z - sz / 2, z1: z + sz / 2 };
}
const layerOf = (item: Item) => furnitureType(item.type).layer ?? 'solid';

/** Is all of the rectangle inside one room, clear of its walls? */
function inOneRoom(space: Space, f: Rect, inset: number) {
  const g = { x0: f.x0 - inset, x1: f.x1 + inset, z0: f.z0 - inset, z1: f.z1 + inset };
  const area = (g.x1 - g.x0) * (g.z1 - g.z0);
  return space.rooms.some((room) => room.cells.reduce((sum, c) =>
    sum + Math.max(0, Math.min(g.x1, c.x1) - Math.max(g.x0, c.x0)) * Math.max(0, Math.min(g.z1, c.z1) - Math.max(g.z0, c.z0)), 0) > area - 1e-3);
}

/** Is the piece inside a room, clear of the doorways and of others on its layer? */
export function isFree(space: Space, item: Item, items: Item[]) {
  const f = footprint(item);
  const layer = layerOf(item);
  if (layer === 'rug') return inOneRoom(space, f, 0); // rugs may overlap
  if (!inOneRoom(space, f, INSET - EPS)) return false;
  if (layer === 'solid' && space.keepClear.some((k) => overlaps(f, k))) return false;
  return !items.some((o) => o.id !== item.id && layerOf(o) === layer && overlaps(f, footprint(o)));
}

const round = (v: number) => Math.round(v * 1000) / 1000;

/** Pull a position flush with a wall of its room when it is close to one. */
export function snapToRoom(space: Space, item: Item, x: number, z: number) {
  const room = roomAt(space, x, z);
  if (!room) return { x: round(x), z: round(z) };
  const inset = layerOf(item) === 'rug' ? 0 : INSET;
  const f = footprint(item, 0, 0);
  let nx = x, nz = z;
  room.polygon.forEach((a, i) => {
    const b = room.polygon[(i + 1) % room.polygon.length]!;
    if (a.x === b.x && z > Math.min(a.z, b.z) && z < Math.max(a.z, b.z)) {
      for (const edge of [a.x + inset - f.x0, a.x - inset - f.x1]) if (Math.abs(x - edge) < SNAP) nx = edge;
    }
    if (a.z === b.z && x > Math.min(a.x, b.x) && x < Math.max(a.x, b.x)) {
      for (const edge of [a.z + inset - f.z0, a.z - inset - f.z1]) if (Math.abs(z - edge) < SNAP) nz = edge;
    }
  });
  return { x: round(nx), z: round(nz) };
}

/** Where the piece ends up when dragged to (x, z): there, slid along an obstacle, or not moved. */
export function dragTo(space: Space, item: Item, x: number, z: number, items: Item[]) {
  const to = snapToRoom(space, item, x, z);
  for (const p of [to, { x: to.x, z: item.z }, { x: item.x, z: to.z }]) {
    if (isFree(space, { ...item, ...p }, items)) return p;
  }
  return { x: item.x, z: item.z };
}

/** Nearest free position to (x, z) within `reach` metres, or null. */
export function findSpot(space: Space, item: Item, x: number, z: number, items: Item[], reach = 8) {
  for (let r = 0; r <= reach; r += 0.1) {
    const n = r ? Math.ceil((2 * Math.PI * r) / 0.2) : 1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const p = snapToRoom(space, item, x + Math.cos(a) * r, z + Math.sin(a) * r);
      if (Math.hypot(p.x - x, p.z - z) <= reach + SNAP && isFree(space, { ...item, ...p }, items)) return p;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ furnishing from the floor plan */
const PLAN_TYPE: Record<PlanItem[0], string> = {
  bed: 'bed', desk: 'desk', wardrobe: 'wardrobe', bath: 'bath', basin: 'basin', wc: 'wc', washer: 'washer',
  kitchen: 'kitchen', table: 'diningTable', sofa: 'sofa', coffee: 'coffeeTable', island: 'island',
};
const DEFAULT_COLOR: Record<string, string> = { sofa: 'steel', bed: 'oat', wardrobe: 'oakwood', desk: 'oakwood', diningTable: 'oakwood', coffeeTable: 'walnutwood', kitchen: 'sagefront', island: 'sagefront' };
export const colorFor = (type: string) => DEFAULT_COLOR[type] ?? paletteOf(type)[0]!.id;

/** The furniture drawn on the floor plan, standing with its back to the nearest wall. */
export function planItems(home: HomeId): Item[] {
  const plan = PLANS[home];
  const space = spaceOf(home);
  const items: Item[] = [];
  // plan drawing and world differ by a quarter turn and a shift: read both off two points
  const { tip } = space;
  const front = space.rooms[0]!, index = Number(front.id.slice(1));
  const [u0, v0] = plan.rooms[index]![2][0]!;
  const toWorld = (u: number, v: number) => ({
    x: front.polygon[0]!.x + (u - u0) * tip.x - (v - v0) * tip.z,
    z: front.polygon[0]!.z + (u - u0) * tip.z + (v - v0) * tip.x,
  });

  const add = (type: string, rect: Rect, id: string) => {
    const x = (rect.x0 + rect.x1) / 2, z = (rect.z0 + rect.z1) / 2;
    const room = roomAt(space, x, z);
    if (!room) return; // belongs to the other home on this floor
    const sx = rect.x1 - rect.x0, sz = rect.z1 - rect.z0;
    // which sides may be the back: for beds and toilets the short ones, otherwise the long ones
    const short = type === 'bed' || type === 'wc';
    const alongX = Math.abs(sx - sz) < 0.05 ? null : (sx > sz) !== short;
    const turns = alongX === null ? [0, 1, 2, 3] : alongX ? [0, 2] : [1, 3];
    const gap = (rot: number) => {
      // rot 0 has its back to -z, 1 to -x, 2 to +z, 3 to +x
      const at = [rect.z0, rect.x0, rect.z1, rect.x1][rot]!;
      return Math.min(...room.polygon.flatMap((a, i) => {
        const b = room.polygon[(i + 1) % room.polygon.length]!;
        const wall = rot % 2 ? a.x === b.x && z >= Math.min(a.z, b.z) && z <= Math.max(a.z, b.z) : a.z === b.z && x >= Math.min(a.x, b.x) && x <= Math.max(a.x, b.x);
        return wall ? [Math.abs(at - (rot % 2 ? a.x : a.z))] : [];
      }), 99);
    };
    const rot = turns.reduce((best, r) => (gap(r) < gap(best) ? r : best));
    const [w, d] = rot % 2 ? [sz, sx] : [sx, sz];
    const item: Item = { id, type, x: round(x), z: round(z), rot, color: colorFor(type), w: round(w), d: round(d) };
    const spot = isFree(space, item, items) ? item : findSpot(space, item, x, z, items, 0.6);
    if (spot) items.push({ ...item, x: spot.x, z: spot.z });
  };

  plan.items.forEach(([kind, u, v, w, h], i) => {
    const a = toWorld(u, v), b = toWorld(u + w, v + h);
    const rect = { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) };
    // a small square table is a side table
    const type = kind === 'table' && Math.max(w, h) < 1 ? 'sideTable' : PLAN_TYPE[kind];
    add(type, rect, `p${i}`);
  });

  // chairs round the dining tables, and one at each desk
  for (const table of items.filter((i) => i.type === 'diningTable' || i.type === 'desk')) {
    const f = footprint(table), longX = f.x1 - f.x0 >= f.z1 - f.z0;
    const seats: [number, number, number][] = [];
    if (table.type === 'desk') {
      const facing = [[0, 1], [1, 0], [0, -1], [-1, 0]][table.rot]!;
      const reach = (table.d ?? 0.6) / 2 + 0.3;
      seats.push([table.x + facing[0]! * reach, table.z + facing[1]! * reach, (table.rot + 2) % 4]);
    } else {
      for (const t of [0.28, 0.72]) {
        if (longX) seats.push([f.x0 + t * (f.x1 - f.x0), f.z0 - 0.27, 0], [f.x0 + t * (f.x1 - f.x0), f.z1 + 0.27, 2]);
        else seats.push([f.x0 - 0.27, f.z0 + t * (f.z1 - f.z0), 1], [f.x1 + 0.27, f.z0 + t * (f.z1 - f.z0), 3]);
      }
    }
    seats.forEach(([x, z, rot], k) => {
      const type = table.type === 'desk' ? 'officeChair' : 'diningChair';
      const chair: Item = { id: `${table.id}c${k}`, type, x: round(x), z: round(z), rot, color: type === 'officeChair' ? 'charcoal' : 'oakwood' };
      if (isFree(space, chair, items)) items.push(chair);
    });
  }

  // a light over each room you live in
  for (const room of space.rooms.filter((r) => r.kind === 'live' || r.kind === 'bed')) {
    items.push({ id: `l${room.id}`, type: 'pendant', x: room.label.x, z: room.label.z, rot: 0, color: 'black' });
  }
  return items;
}

export function defaultDesign(home: HomeId): Design {
  return { v: 2, home, walls: {}, floors: {}, items: planItems(home) };
}

/* ------------------------------------------------------------------ reading saved and shared designs */
/** Turn anything (old save, edited link) into a valid design for this home. Unknown or impossible parts are dropped. */
export function cleanDesign(raw: unknown, home: HomeId): Design {
  const d = defaultDesign(home);
  if (!raw || typeof raw !== 'object') return d;
  const from = raw as Partial<Design>;
  if (from.v !== 2 || from.home !== home) return d;
  const space = spaceOf(home);
  for (const face of space.faces) {
    const look = from.walls?.[face.id];
    if (look && byId(WALL_COLORS, look.color) && byId(WALL_FINISHES, look.finish)) d.walls[face.id] = { color: look.color, finish: look.finish };
  }
  for (const room of space.rooms) {
    const floor = from.floors?.[room.id];
    if (floor && byId(FLOORS, floor)) d.floors[room.id] = floor;
  }
  if (Array.isArray(from.items)) {
    d.items = [];
    for (const r of from.items.slice(0, MAX_ITEMS)) {
      if (!byId(FURNITURE, r?.type) || !Number.isFinite(r.x) || !Number.isFinite(r.z)) continue;
      const colors = paletteOf(r.type);
      const item: Item = {
        id: `i${d.items.length}`, type: r.type, x: r.x, z: r.z,
        rot: Number.isInteger(r.rot) ? ((r.rot % 4) + 4) % 4 : 0,
        color: byId(colors, r.color) ? r.color : colors[0]!.id,
      };
      for (const k of ['w', 'd'] as const) {
        const size = r[k];
        if (typeof size === 'number' && size >= 0.2 && size <= 6) item[k] = size;
      }
      if (isFree(space, item, d.items)) d.items.push(item);
    }
  }
  return d;
}

/* Share links keep the whole design after the #, so nothing is sent to a server. All ids are ASCII. */
export function encodeDesign(d: Design) {
  const compact = [
    2, d.home,
    Object.entries(d.walls).map(([id, l]) => [id, l.color, l.finish]),
    Object.entries(d.floors),
    d.items.map((i) => [i.type, i.x, i.z, i.rot, i.color, i.w ?? 0, i.d ?? 0]),
  ];
  return btoa(JSON.stringify(compact)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodeDesign(text: string, home: HomeId): Design | null {
  try {
    const [v, of, walls, floors, items] = JSON.parse(atob(text.replace(/-/g, '+').replace(/_/g, '/')));
    if (v !== 2 || of !== home) return null;
    return cleanDesign({
      v, home,
      walls: Object.fromEntries((walls as [string, string, string][]).map(([id, color, finish]) => [id, { color, finish }])),
      floors: Object.fromEntries(floors as [string, string][]),
      items: (items as [string, number, number, number, string, number, number][]).map(([type, x, z, rot, color, w, d]) => ({ type, x, z, rot, color, w: w || undefined, d: d || undefined })),
    }, home);
  } catch {
    return null;
  }
}

/** Current design with undo / redo. Every change goes through `change`. */
export class DesignStore {
  design: Design;
  past: Design[] = [];
  future: Design[] = [];
  private listeners: ((d: Design) => void)[] = [];
  private next = 0;
  constructor(design: Design) { this.design = design; }

  subscribe(fn: (d: Design) => void) { this.listeners.push(fn); }
  private emit() { for (const fn of this.listeners) fn(this.design); }

  change(mutate: (d: Design) => void) {
    const next = structuredClone(this.design);
    mutate(next);
    if (JSON.stringify(next) === JSON.stringify(this.design)) return;
    this.past.push(this.design);
    if (this.past.length > 100) this.past.shift();
    this.future = [];
    this.design = next;
    this.emit();
  }
  undo() { this.step(this.past, this.future); }
  redo() { this.step(this.future, this.past); }
  private step(from: Design[], to: Design[]) {
    if (!from.length) return;
    to.push(this.design);
    this.design = from.pop()!;
    this.emit();
  }

  item(id: string) { return this.design.items.find((i) => i.id === id); }
  newId() {
    let id: string;
    do id = `n${this.next++}`; while (this.item(id));
    return id;
  }
}
