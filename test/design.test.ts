import { expect, test } from 'vitest';
import { ARRANGEMENTS, arrangeRoom, arrangementsFor } from '../src/domain/arrange.ts';
import { FURNITURE, paletteOf } from '../src/domain/catalog.ts';
import { DesignStore, cleanDesign, decodeDesign, defaultDesign, dragTo, encodeDesign, findSpot, footprint, isFree, spaceOf, INSET } from '../src/domain/design.ts';
import { findPath } from '../src/domain/path.ts';
import { PLANS, type HomeId } from '../src/domain/plans.ts';
import { openView, overlaps, roomAt, type Point } from '../src/domain/space.ts';

const HOMES = Object.keys(PLANS) as HomeId[];
const strip = (d: ReturnType<typeof defaultDesign>) => ({ ...d, items: d.items.map(({ id: _, ...i }) => i) });

test.each(HOMES)('%s: every piece on the floor plan is in the 3D home', (home) => {
  const space = spaceOf(home);
  const { items } = defaultDesign(home);
  for (const i of items) {
    expect(isFree(space, i, items), `${i.type} at ${i.x}, ${i.z}`).toBe(true);
    expect(paletteOf(i.type).some((c) => c.id === i.color), `${i.type} colour ${i.color}`).toBe(true);
  }
  const drawn = PLANS[home].items.filter(([, u]) => {
    const own = PLANS[home].own;
    return !own || (own === 'a') === (u < 5.2);
  });
  expect(items.filter((i) => i.id.startsWith('p') && !i.id.includes('c'))).toHaveLength(drawn.length);
});

test.each(HOMES)('%s: you can walk from the front door into every room', (home) => {
  const space = spaceOf(home);
  const { items } = defaultDesign(home);
  const boxes = [...space.colliders, ...items.filter((i) => !FURNITURE.find((f) => f.id === i.type)!.layer).map((i) => footprint(i))];
  for (const room of space.rooms) {
    const route = findPath(space.entry, room.label, boxes);
    const end: Point = route!.at(-1)!;
    expect(roomAt(space, end.x, end.z)?.id, room.name).toBe(room.id);
  }
});

test.each(HOMES)('%s: arrangements fit the room', (home) => {
  const space = spaceOf(home);
  const design = defaultDesign(home);
  for (const room of space.rooms) {
    for (const a of arrangementsFor(room)) {
      const items = arrangeRoom(space, design, room, a.id);
      const added = items.filter((i) => i.id.startsWith(`${room.id}-${a.id}`));
      expect(added.length, `${room.name} ${a.name}`).toBeGreaterThan(0);
      for (const i of added) expect(isFree(space, i, items), `${room.name} ${a.name} ${i.type}`).toBe(true);
    }
    expect(arrangeRoom(space, design, room, 'plan')).toHaveLength(design.items.length);
  }
});

test('every arrangement only uses pieces from the catalogue', () => {
  for (const a of Object.values(ARRANGEMENTS).flat()) for (const p of a.pieces) expect(FURNITURE.some((f) => f.id === p), p).toBe(true);
});

test('a share link brings back the same design, and only for the same home', () => {
  const s = new DesignStore(defaultDesign('river'));
  const face = spaceOf('river').faces[0]!;
  s.change((d) => { d.floors.r0 = 'slate'; d.walls[face.id] = { color: 'navy', finish: 'brick' }; });
  expect(strip(decodeDesign(encodeDesign(s.design), 'river')!)).toEqual(strip(s.design));
  expect(decodeDesign(encodeDesign(s.design), 'park')).toBeNull();
});

test('damaged links and saves never produce an invalid design', () => {
  expect(decodeDesign('not-a-design', 'river')).toBeNull();
  expect(cleanDesign(null, 'river')).toEqual(defaultDesign('river'));
  const d = cleanDesign({ v: 2, home: 'river', floors: { r0: 'lava' }, walls: { nowhere: { color: 'navy', finish: 'brick' } }, items: [{ type: 'sofa', x: 99, z: 0 }, { type: '__proto__', x: 0, z: 0 }] }, 'river');
  expect(d.floors).toEqual({});
  expect(d.walls).toEqual({});
  expect(d.items).toEqual([]);
});

test('undo and redo', () => {
  const s = new DesignStore(defaultDesign('park'));
  s.change((d) => { d.floors.r0 = 'marble'; });
  s.undo();
  expect(s.design.floors).toEqual({});
  s.redo();
  expect(s.design.floors).toEqual({ r0: 'marble' });
});

test('dragging snaps to walls and never ends in an overlap or a doorway', () => {
  const space = spaceOf('park');
  const { items } = defaultDesign('park');
  const plant = { id: 'n', type: 'plant', x: 0, z: 0, rot: 0, color: 'clay' };
  const start = { ...plant, ...findSpot(space, plant, space.entry.x, space.entry.z, items)! };
  const { bounds } = space;
  for (let x = bounds.x0 - 1; x <= bounds.x1 + 1; x += 0.57) for (let z = bounds.z0 - 1; z <= bounds.z1 + 1; z += 0.61) {
    const to = { ...start, ...dragTo(space, start, x, z, items) };
    expect(isFree(space, to, items)).toBe(true);
    for (const k of space.keepClear) expect(overlaps(footprint(to), k)).toBe(false);
  }
  const room = space.rooms[0]!;
  const near = dragTo(space, start, Math.min(...room.polygon.map((p) => p.x)) + 0.3, room.label.z, []);
  const gap = footprint({ ...start, ...near }).x0 - Math.min(...room.polygon.map((p) => p.x));
  expect(gap).toBeCloseTo(INSET, 2);
});

test.each(HOMES)('%s: you come in facing into the home', (home) => {
  const space = spaceOf(home);
  const yaw = openView(space, space.entry);
  const ahead = { x: space.entry.x - Math.sin(yaw) * 1.5, z: space.entry.z - Math.cos(yaw) * 1.5 };
  expect(roomAt(space, ahead.x, ahead.z)).toBeDefined();
});
