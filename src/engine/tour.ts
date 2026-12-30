/* The guided walk: in at the front door, then through every room, around the furniture. */
import { findPath } from '../domain/path.ts';
import { areaOf, type Plan } from '../domain/plans.ts';
import { openView, type Point, type Space } from '../domain/space.ts';
import type { Walker } from './walker.ts';

const WALK_SPEED = 1.3; // m/s

interface Stop extends Point { yaw: number; text: string }

/** Heading from a to b, as the walker measures it. */
const facing = (a: Point, b: Point) => Math.atan2(a.x - b.x, a.z - b.z);

export function tourStops(plan: Plan, space: Space): Stop[] {
  const stops: Stop[] = [{ ...space.entry, yaw: openView(space, space.entry), text: `${plan.title}. ${plan.notes[0]}` }];
  for (const room of space.rooms) {
    if (room.kind === 'hall') continue;
    // look at the longest window of the room, or back the way you came
    const windows = space.walls.filter((w) => w.outer && w.openings.some((o) => o.glass))
      .flatMap((w) => w.openings.filter((o) => o.glass).map((o) => {
        const mid = (o.from + o.to) / 2;
        return { x: w.axis === 'x' ? mid : w.at, z: w.axis === 'x' ? w.at : mid, size: o.to - o.from };
      }))
      .filter((p) => room.cells.some((c) => p.x >= c.x0 - 0.01 && p.x <= c.x1 + 0.01 && p.z >= c.z0 - 0.01 && p.z <= c.z1 + 0.01))
      .sort((a, b) => b.size - a.size);
    const look = windows[0] ?? space.entry;
    const area = areaOf(room.polygon.map((p) => [p.x, p.z]));
    stops.push({ ...room.label, yaw: facing(room.label, look), text: `${room.name}, ${area.toFixed(0)} m²` });
  }
  return stops;
}

export class Tour {
  private i = 0;
  private hold = 0;
  private route: Point[] = [];
  private stops: Stop[];
  private walker: Walker;
  private caption: (text: string) => void;

  constructor(walker: Walker, stops: Stop[], caption: (text: string) => void) {
    this.walker = walker;
    this.stops = stops;
    this.caption = caption;
  }

  start() { this.go(0, true); }

  private go(i: number, jump = false) {
    const s = this.stops[i]!;
    this.i = i; this.hold = 0;
    this.route = jump ? [] : findPath({ x: this.walker.x, z: this.walker.z }, s, this.walker.colliders) ?? [];
    if (jump) this.walker.setPose(s.x, s.z, s.yaw);
    this.caption(s.text);
  }

  update(dt: number) {
    dt = Math.min(dt, 0.05);
    let { x, z, yaw } = this.walker;
    let left = WALK_SPEED * dt;
    while (left > 0 && this.route.length) {
      const p = this.route[0]!, d = Math.hypot(p.x - x, p.z - z);
      if (d <= left) { x = p.x; z = p.z; left -= d; this.route.shift(); }
      else { x += ((p.x - x) / d) * left; z += ((p.z - z) / d) * left; left = 0; }
    }
    // look where you are going; turn to the view once there
    const s = this.stops[this.i]!;
    const next = this.route[0];
    yaw = next ? facing({ x, z }, next) : s.yaw;
    this.walker.blendTo({ x, z, yaw, pitch: -0.08 }, 1 - Math.pow(0.05, dt));
    if (next) return;
    this.hold += dt;
    if (this.hold > 3.5) {
      const after = (this.i + 1) % this.stops.length;
      this.go(after, after === 0); // start again at the door
    }
  }
}
