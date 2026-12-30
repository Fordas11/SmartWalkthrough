import type { Point, Rect } from './space.ts';

const CELL = 0.1;
const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

const clear = (x: number, z: number, boxes: Rect[], r: number) => boxes.every((c) =>
  Math.hypot(x - Math.max(c.x0, Math.min(x, c.x1)), z - Math.max(c.z0, Math.min(z, c.z1))) >= r);

/** Can you walk the straight line a → b without touching a box? */
function lineClear(a: Point, b: Point, boxes: Rect[], r: number) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    if (!clear(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, boxes, r)) return false;
  }
  return true;
}

/**
 * Walkable route from a to the free point nearest b (breadth-first over a small grid,
 * then straightened). Returns the points after `a`, or null when a is boxed in.
 */
export function findPath(a: Point, b: Point, boxes: Rect[], radius = 0.26): Point[] | null {
  // a grid over everything involved, with a metre to spare
  const xs = [a.x, b.x, ...boxes.flatMap((c) => [c.x0, c.x1])], zs = [a.z, b.z, ...boxes.flatMap((c) => [c.z0, c.z1])];
  const x0 = Math.min(...xs) - 1, z0 = Math.min(...zs) - 1;
  const AREA = { x0, z0, nx: Math.ceil((Math.max(...xs) + 1 - x0) / CELL) + 1, nz: Math.ceil((Math.max(...zs) + 1 - z0) / CELL) + 1 };
  const at = (i: number): Point => ({ x: AREA.x0 + (i % AREA.nx) * CELL, z: AREA.z0 + Math.floor(i / AREA.nx) * CELL });
  const total = AREA.nx * AREA.nz;
  const free = new Uint8Array(total);
  for (let i = 0; i < total; i++) { const p = at(i); free[i] = clear(p.x, p.z, boxes, radius) ? 1 : 0; }
  const near = (p: Point) => {
    let best = -1, bd = Infinity;
    for (let i = 0; i < total; i++) {
      if (!free[i]) continue;
      const q = at(i), d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  };
  const start = near(a);
  if (start < 0) return null;
  const from = new Int32Array(total).fill(-1);
  from[start] = start;
  const queue = [start];
  let goal = start, goalDist = Infinity;
  for (let h = 0; h < queue.length; h++) {
    const i = queue[h]!, p = at(i), d = Math.hypot(p.x - b.x, p.z - b.z);
    if (d < goalDist) { goalDist = d; goal = i; }
    const cx = i % AREA.nx, cz = Math.floor(i / AREA.nx);
    for (const [dx, dz] of DIRS) {
      const x = cx + dx, z = cz + dz, j = z * AREA.nx + x;
      if (x < 0 || z < 0 || x >= AREA.nx || z >= AREA.nz || !free[j] || from[j] >= 0) continue;
      if (dx && dz && !(free[cz * AREA.nx + x] && free[z * AREA.nx + cx])) continue; // no cutting corners
      from[j] = i;
      queue.push(j);
    }
  }
  const route = [];
  for (let i = goal; i !== start; i = from[i]!) route.push(at(i));
  route.push(at(start));
  route.reverse();
  if (clear(b.x, b.z, boxes, radius) && lineClear(route.at(-1)!, b, boxes, radius)) route.push({ x: b.x, z: b.z });

  const out: Point[] = [];
  let here = a, k = 0;
  while (k < route.length) {
    let far = k;
    for (let j = route.length - 1; j > k; j--) if (lineClear(here, route[j]!, boxes, radius - 0.01)) { far = j; break; }
    here = route[far]!;
    out.push(here);
    k = far + 1;
  }
  return out;
}
