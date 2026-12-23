import test from 'node:test';
import assert from 'node:assert/strict';
import { FURNITURE, LAYOUTS } from '../src/catalog.js';
import { DesignStore, cleanDesign, decodeDesign, defaultDesign, dragTo, encodeDesign, findSpot, footprint, isFree, paletteOf, ROOM } from '../src/design.js';
import { findPath } from '../src/path.js';

const layout = (id) => { const s = new DesignStore(defaultDesign()); s.applyLayout(id); return s.design; };

for (const l of LAYOUTS) {
  test(`layout "${l.id}" fits the room, without overlaps, in known colours`, () => {
    const { items } = layout(l.id);
    for (const i of items) {
      assert.ok(isFree(i, items), `${i.type} at ${i.x}, ${i.z}`);
      assert.ok(paletteOf(i.type).some((c) => c.id === i.color), `${i.type} colour ${i.color}`);
    }
  });
}

test('a share link brings back the same design', () => {
  const s = new DesignStore(layout('bedroom'));
  s.change((d) => { d.floor = 'slate'; d.walls.left = { color: 'navy', finish: 'brick' }; });
  const strip = (d) => ({ ...d, items: d.items.map(({ id, ...i }) => i) });
  assert.deepEqual(strip(decodeDesign(encodeDesign(s.design))), strip(s.design));
});

test('damaged links and saves never produce an invalid design', () => {
  assert.equal(decodeDesign('not-a-design'), null);
  assert.deepEqual(cleanDesign(null), defaultDesign());
  const d = cleanDesign({ floor: 'lava', items: [{ type: 'sofa', x: 99, z: 0 }, { type: '__proto__', x: 0, z: 0 }, { type: 'plant', x: 2, z: -3, rot: 9, color: '?' }] });
  assert.equal(d.floor, 'oak');
  assert.equal(d.items.length, 1);
  assert.equal(d.items[0].rot, 1);
});

test('undo and redo; a new layout keeps wall and floor choices', () => {
  const s = new DesignStore(defaultDesign());
  s.change((d) => { d.floor = 'marble'; });
  s.applyLayout('dining');
  assert.equal(s.design.floor, 'marble');
  s.undo();
  assert.equal(s.design.layout, 'lounge');
  s.undo();
  assert.equal(s.design.floor, 'oak');
  s.redo();
  assert.equal(s.design.floor, 'marble');
});

test('dragging snaps to walls and never ends in an overlap', () => {
  const { items } = layout('lounge');
  const chair = items.find((i) => i.type === 'armchair');
  const snapped = dragTo(chair, 3.3, -4, items);
  assert.equal(footprint({ ...chair, ...snapped }).x1, ROOM.x1);
  for (let x = -5; x <= 5; x += 0.37) for (let z = -7; z <= 1; z += 0.41) {
    assert.ok(isFree({ ...chair, ...dragTo(chair, x, z, items) }, items));
  }
});

test('every catalogue piece finds a spot in an empty room', () => {
  for (const f of FURNITURE) assert.ok(findSpot({ id: 'n', type: f.id, rot: 0 }, 0, -3, []), f.id);
});

test('routes go around furniture', () => {
  const box = { x0: -1.1, x1: 1.1, z0: -2.4, z1: -1.6 };
  let p = { x: 0, z: -1 };
  for (const q of findPath(p, { x: 0, z: -4 }, [box])) {
    for (let t = 0; t <= 1; t += 0.02) {
      const x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t;
      assert.ok(!(x > box.x0 && x < box.x1 && z > box.z0 && z < box.z1));
    }
    p = q;
  }
  assert.deepEqual(p, { x: 0, z: -4 });
});
