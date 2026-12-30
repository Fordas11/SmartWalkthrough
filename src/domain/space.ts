/*
 * Turns a floor plan into what a building is made of: rooms, walls with openings, the wall
 * faces people can decorate, and what blocks walking. Plain data in metres with no three.js,
 * so it can be tested in Node.
 *
 * World axes: the origin is the centre of the entrance door, x is right and -z is ahead
 * as you walk in.
 */
import type { Plan, PlanRoom, Pt, RoomKind } from './plans.ts';

export const HEIGHT = 3;
export const DOOR_HEIGHT = 2.2;
export const SILL = 0.7;
export const HEAD = 2.6;
const OUTER = 0.2, INNER = 0.12;

export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Point { x: number; z: number }
export interface Room { id: string; name: string; kind: RoomKind; polygon: Point[]; cells: Rect[]; label: Point }
/** A hole in a wall, measured along it. */
export interface Opening { from: number; to: number; y0: number; y1: number; glass: boolean }
export type Axis = 'x' | 'z';
/** A wall running along `axis`, centred on the other coordinate `at`. */
export interface Wall {
  axis: Axis; at: number; from: number; to: number; thickness: number;
  railing: boolean; outer: boolean; openings: Opening[];
  /** for outer walls: which way is indoors */
  inward: 1 | -1;
}
/** The side of a wall that faces one room. `side` points from the wall into the room. */
export interface Face { id: string; room: string; axis: Axis; at: number; from: number; to: number; side: 1 | -1; openings: Opening[] }
export interface Space {
  rooms: Room[];
  walls: Wall[];
  faces: Face[];
  colliders: Rect[];
  /** floor in front of doors that furniture must leave free */
  keepClear: Rect[];
  /** where you stand just inside the front door, and the landing outside it */
  entry: Point;
  landing: Rect;
  bounds: Rect;
  /** world direction of the plan's "towards the tip of the wing" */
  tip: Point;
}
export interface Piece { s0: number; s1: number; y0: number; y1: number }

const round = (v: number) => Math.round(v * 1000) / 1000;

export const inRect = (r: Rect, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
export const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 - 1e-4 && a.x1 > b.x0 + 1e-4 && a.z0 < b.z1 - 1e-4 && a.z1 > b.z0 + 1e-4;
export const roomAt = (space: Space, x: number, z: number) => space.rooms.find((r) => r.cells.some((c) => inRect(c, x, z)));

/** The heading with the longest clear view from a point, as the walker measures it (0 is straight ahead). */
export function openView(space: Space, from: Point, boxes: Rect[] = space.colliders) {
  let best = 0, far = 0;
  for (let i = 0; i < 16; i++) {
    const yaw = (i / 16) * Math.PI * 2;
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
    let d = 0;
    // indoors only: the open front door is not a view
    while (d < 14 && roomAt(space, from.x + dx * d, from.z + dz * d) && !boxes.some((b) => inRect(b, from.x + dx * d, from.z + dz * d))) d += 0.1;
    if (d > far + 0.05) { far = d; best = yaw; }
  }
  return best > Math.PI ? best - Math.PI * 2 : best;
}

/** Cuts a rectilinear outline into rectangles. */
function cellsOf(polygon: Point[]): Rect[] {
  const xs = [...new Set(polygon.map((p) => p.x))].sort((a, b) => a - b);
  const zs = [...new Set(polygon.map((p) => p.z))].sort((a, b) => a - b);
  const inside = (x: number, z: number) => polygon.reduce((odd, a, i) => {
    const b = polygon[(i + 1) % polygon.length]!;
    return (a.z > z) !== (b.z > z) && x < a.x + ((z - a.z) / (b.z - a.z)) * (b.x - a.x) ? !odd : odd;
  }, false);
  const cells: Rect[] = [];
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < zs.length; j++) {
    const c = { x0: xs[i - 1]!, x1: xs[i]!, z0: zs[j - 1]!, z1: zs[j]! };
    if (inside((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2)) cells.push(c);
  }
  return cells;
}

/** The solid parts and the glass of a stretch of wall with openings. */
export function pieces(from: number, to: number, openings: Opening[], height = HEIGHT): { solid: Piece[]; glass: Piece[] } {
  const clamp = (v: number) => Math.min(to, Math.max(from, v));
  const marks = [...new Set([from, to, ...openings.flatMap((o) => [clamp(o.from), clamp(o.to)])])].sort((a, b) => a - b);
  const solid: Piece[] = [], glass: Piece[] = [];
  for (let i = 1; i < marks.length; i++) {
    const s0 = marks[i - 1]!, s1 = marks[i]!, mid = (s0 + s1) / 2;
    const here = openings.filter((o) => o.from < mid && o.to > mid);
    // a door in a glazed wall is a way through, not glass
    const o = here.find((e) => !e.glass) ?? here[0];
    if (!o) { solid.push({ s0, s1, y0: 0, y1: height }); continue; }
    if (o.y0 > 0) solid.push({ s0, s1, y0: 0, y1: o.y0 });
    if (o.y1 < height) solid.push({ s0, s1, y0: o.y1, y1: height });
    if (o.glass) glass.push({ s0, s1, y0: o.y0, y1: o.y1 });
  }
  return { solid, glass };
}

interface Edge { from: number; to: number; room: number; index: number; side: 1 | -1 }

export function buildSpace(plan: Plan): Space {
  const mine = (r: PlanRoom) => r[1] !== 'core' && (!plan.own || r[4] === plan.own);
  const inPlan = (r: PlanRoom, [u, v]: Pt) => r[2].reduce((odd, [ax, ay], i) => {
    const [bx, by] = r[2][(i + 1) % r[2].length]!;
    return (ay > v) !== (by > v) && u < ax + ((v - ay) / (by - ay)) * (bx - ax) ? !odd : odd;
  }, false);
  const isMine = (p: Pt) => plan.rooms.some((r) => mine(r) && inPlan(r, p));

  // the front door is the one with this home on exactly one side
  const doorInfo = plan.doors.map(([x, y, wall, width]) => {
    const centre: Pt = wall === 'h' ? [x + width / 2, y] : [x, y + width / 2];
    const normal: Pt = wall === 'h' ? [0, 1] : [1, 0];
    const ahead = isMine([centre[0] + normal[0] * 0.15, centre[1] + normal[1] * 0.15]);
    const behind = isMine([centre[0] - normal[0] * 0.15, centre[1] - normal[1] * 0.15]);
    return { x, y, wall, width, centre, ahead, behind, inward: (ahead ? normal : [-normal[0], -normal[1]]) as Pt };
  });
  const front = doorInfo.find((d) => d.ahead !== d.behind);
  if (!front) throw new Error(`${plan.title}: no front door`);

  const [iu, iv] = front.inward;
  const to = ([u, v]: Pt): Point => {
    const du = u - front.centre[0], dv = v - front.centre[1];
    return { x: round(du * -iv + dv * iu), z: round(-(du * iu + dv * iv)) };
  };

  const rooms: Room[] = [];
  plan.rooms.forEach((r, i) => {
    if (!mine(r)) return;
    const polygon = r[2].map(to);
    rooms.push({ id: `r${i}`, name: r[0], kind: r[1], polygon, cells: cellsOf(polygon), label: to(r[3]) });
  });

  /* ---- every room edge, grouped by the line it lies on ---- */
  const lines = new Map<string, { axis: Axis; at: number; outer: boolean; edges: Edge[] }>();
  const onShell = (a: Pt, b: Pt) => {
    const both = (test: (p: Pt) => boolean) => test(a) && test(b);
    return both((p) => p[0] === 0) || both((p) => p[0] === 12) || both((p) => p[1] === 0) || both((p) => p[1] === 10)
      || both((p) => p[1] === 5 && p[0] <= 3) || both((p) => p[0] === 3 && p[1] >= 5);
  };
  for (const room of rooms) {
    const source = plan.rooms[Number(room.id.slice(1))]![2];
    room.polygon.forEach((a, index) => {
      const next = (index + 1) % room.polygon.length, b = room.polygon[next]!;
      const axis: Axis = a.z === b.z ? 'x' : 'z';
      const at = axis === 'x' ? a.z : a.x;
      const from = Math.min(a[axis], b[axis]), end = Math.max(a[axis], b[axis]);
      const mid = (from + end) / 2;
      const [px, pz] = axis === 'x' ? [mid, at + 0.05] : [at + 0.05, mid];
      const side = room.cells.some((c) => inRect(c, px, pz)) ? 1 : -1;
      const outer = onShell(source[index]!, source[next]!);
      const key = `${axis} ${at} ${outer}`;
      if (!lines.has(key)) lines.set(key, { axis, at, outer, edges: [] });
      lines.get(key)!.edges.push({ from, to: end, room: rooms.indexOf(room), index, side });
    });
  }

  /* ---- openings in world terms ---- */
  const span = (a: Pt, b: Pt) => {
    const p = to(a), q = to(b);
    const axis: Axis = p.z === q.z ? 'x' : 'z';
    return { axis, at: axis === 'x' ? p.z : p.x, from: Math.min(p[axis], q[axis]), to: Math.max(p[axis], q[axis]) };
  };
  const doors = doorInfo.filter((d) => d.ahead || d.behind).map((d) => ({
    ...span([d.x, d.y], d.wall === 'h' ? [d.x + d.width, d.y] : [d.x, d.y + d.width]),
    y0: 0, y1: DOOR_HEIGHT, glass: false,
  }));
  const windows = plan.windows.map(([x1, y1, x2, y2]) => span([x1, y1], [x2, y2]));
  const openingsOn = (axis: Axis, at: number, from: number, end: number, lit: boolean, floorLength: boolean): Opening[] =>
    [...doors.filter((d) => d.axis === axis && d.at === at), ...(lit ? windows.filter((w) => w.axis === axis && w.at === at).map((w) => ({ ...w, y0: floorLength ? 0.05 : SILL, y1: HEAD, glass: true })) : [])]
      .filter((o) => o.from < end && o.to > from)
      .map(({ from: a, to: b, y0, y1, glass }) => ({ from: Math.max(a, from), to: Math.min(b, end), y0, y1, glass }));

  /* ---- walls: the union of the edges on each line ---- */
  const walls: Wall[] = [], faces: Face[] = [];
  for (const { axis, at, outer, edges } of lines.values()) {
    const marks = [...new Set(edges.flatMap((e) => [e.from, e.to]))].sort((a, b) => a - b);
    let last: (Wall & { out: boolean }) | null = null;
    for (let i = 1; i < marks.length; i++) {
      const s0 = marks[i - 1]!, s1 = marks[i]!;
      const touching = edges.filter((e) => e.from <= s0 && e.to >= s1);
      if (!touching.length) { last = null; continue; }
      const kinds = touching.map((e) => rooms[e.room]!.kind);
      const out = kinds.includes('out');
      const railing = outer && kinds.every((k) => k === 'out');
      if (last && last.to === s0 && last.railing === railing && last.out === out) last.to = s1;
      else {
        last = { axis, at, from: s0, to: s1, thickness: outer ? OUTER : INNER, railing, outer, openings: [], inward: touching[0]!.side, out };
        walls.push(last);
      }
    }
    for (const e of edges) {
      const room = rooms[e.room]!;
      if (room.kind === 'out') continue; // the loggia side is facade
      const thickness = outer ? OUTER : INNER;
      faces.push({ id: `${room.id}.${e.index}`, room: room.id, axis, at: round(at + e.side * thickness / 2), from: e.from, to: e.to, side: e.side, openings: [] });
    }
  }
  for (const w of walls) {
    const glazed = (w as Wall & { out: boolean }).out; // a wall to the loggia is glass down to the floor
    w.openings = openingsOn(w.axis, w.at, w.from, w.to, !w.railing, glazed);
  }
  for (const f of faces) {
    const wall = walls.filter((w) => w.axis === f.axis && Math.abs(w.at - f.at) <= w.thickness / 2 + 1e-3 && w.from < f.to && w.to > f.from);
    f.openings = wall.flatMap((w) => w.openings);
  }

  /* ---- what you bump into ---- */
  const box = (w: Wall, a: number, b: number): Rect => (w.axis === 'x'
    ? { x0: a, x1: b, z0: w.at - w.thickness / 2, z1: w.at + w.thickness / 2 }
    : { x0: w.at - w.thickness / 2, x1: w.at + w.thickness / 2, z0: a, z1: b });
  const colliders: Rect[] = [];
  for (const w of walls) {
    const gaps = w.openings.filter((o) => !o.glass);
    // wall ends reach into the walls they meet, but never into a doorway
    const reach = (v: number, d: -1 | 1) => (gaps.some((o) => o.from <= v + 1e-3 && o.to >= v - 1e-3) ? v : v + (d * w.thickness) / 2);
    const { solid } = pieces(w.from, w.to, gaps.map((o) => ({ ...o, y0: 0, y1: HEIGHT })));
    for (const p of solid) colliders.push(box(w, p.s0 === w.from ? reach(p.s0, -1) : p.s0, p.s1 === w.to ? reach(p.s1, 1) : p.s1));
  }

  const keepClear = doors.map((d): Rect => (d.axis === 'x'
    ? { x0: d.from, x1: d.to, z0: d.at - 0.45, z1: d.at + 0.45 }
    : { x0: d.at - 0.45, x1: d.at + 0.45, z0: d.from, z1: d.to }));

  const all = rooms.flatMap((r) => r.polygon);
  const landing = { x0: -1.2, x1: 1.2, z0: 0, z1: 2 };
  const bounds = {
    x0: Math.min(...all.map((p) => p.x)), x1: Math.max(...all.map((p) => p.x)),
    z0: Math.min(...all.map((p) => p.z)), z1: Math.max(landing.z1, ...all.map((p) => p.z)),
  };
  const origin = to([0, 0]), ahead = to([1, 0]);
  return { rooms, walls, faces, colliders, keepClear, entry: { x: 0, z: -0.6 }, landing, bounds, tip: { x: round(ahead.x - origin.x), z: round(ahead.z - origin.z) } };
}
