/*
 * Ready-made arrangements for one room. Pieces are placed against the walls by the same
 * rules people drag them by, so an arrangement fits whatever shape the room is.
 */
import { colorFor, findSpot, footprint, INSET, isFree, planItems, type Design, type Item } from './design.ts';
import { furnitureType } from './catalog.ts';
import { inRect, type Room, type Space } from './space.ts';

/** Plumbed-in pieces stay where they are whatever the arrangement. */
const FIXED = new Set(['kitchen', 'island', 'bath', 'basin', 'wc', 'washer']);

export interface Arrangement { id: string; name: string; about: string; pieces: string[] }
export const ARRANGEMENTS: Record<'live' | 'bed', Arrangement[]> = {
  live: [
    { id: 'lounge', name: 'Lounge', about: 'Sofa, armchair and a low table', pieces: ['rug', 'sofa', 'coffeeTable', 'armchair', 'floorLamp', 'plant'] },
    { id: 'dining', name: 'Dining', about: 'Table for four and a sideboard', pieces: ['diningTable', 'sideboard', 'loveseat', 'plant'] },
    { id: 'work', name: 'Work from home', about: 'Desk, shelves and a reading chair', pieces: ['desk', 'bookshelf', 'armchair', 'floorLamp', 'plant'] },
  ],
  bed: [
    { id: 'sleep', name: 'Bedroom', about: 'Bed, nightstand and wardrobe', pieces: ['bed', 'nightstand', 'wardrobe', 'plant'] },
    { id: 'study', name: 'Study', about: 'Desk, shelves and a small sofa', pieces: ['desk', 'bookshelf', 'loveseat', 'plant'] },
    { id: 'guest', name: 'Guest room', about: 'Bed, armchair and a lamp', pieces: ['bed', 'armchair', 'floorLamp'] },
  ],
};
export const arrangementsFor = (room: Room) => (room.kind === 'live' || room.kind === 'bed' ? ARRANGEMENTS[room.kind] : []);

const isIn = (room: Room, i: Item) => room.cells.some((c) => inRect(c, i.x, i.z));

/** Places along the walls of a room, longest and unbroken walls first. */
function alongWalls(space: Space, room: Room, item: Item) {
  const faces = space.faces.filter((f) => f.room === room.id)
    .sort((a, b) => a.openings.length - b.openings.length || (b.to - b.from) - (a.to - a.from));
  const spots: Item[] = [];
  for (const f of faces) {
    const rot = f.axis === 'x' ? (f.side > 0 ? 0 : 2) : (f.side > 0 ? 1 : 3);
    const turned = { ...item, rot };
    const box = footprint(turned, 0, 0);
    const half = f.axis === 'x' ? box.x1 : box.z1;
    const depth = f.axis === 'x' ? box.z1 : box.x1;
    const out = f.at + f.side * (depth + INSET - 0.05);
    const mid = (f.from + f.to) / 2;
    for (let k = 0; k <= (f.to - f.from) / 2; k += 0.2) {
      for (const s of k ? [mid - k, mid + k] : [mid]) {
        if (s - half < f.from || s + half > f.to) continue;
        const [x, z] = f.axis === 'x' ? [s, out] : [out, s];
        spots.push({ ...turned, x: Math.round(x * 1000) / 1000, z: Math.round(z * 1000) / 1000 });
      }
    }
  }
  return spots;
}

/** The design with one room refurnished. `id` 'plan' puts the drawn furniture back. */
export function arrangeRoom(space: Space, design: Design, room: Room, id: string): Item[] {
  if (id === 'plan') {
    return [...design.items.filter((i) => !isIn(room, i)), ...planItems(design.home).filter((i) => isIn(room, i))];
  }
  const arrangement = arrangementsFor(room).find((a) => a.id === id);
  if (!arrangement) return design.items;
  const items = design.items.filter((i) => !isIn(room, i) || FIXED.has(i.type) || furnitureType(i.type).layer === 'ceiling');
  let n = 0;
  const put = (item: Item) => { if (isFree(space, item, items)) { items.push(item); return true; } return false; };
  for (const type of arrangement.pieces) {
    const item: Item = { id: `${room.id}-${id}-${n++}`, type, x: room.label.x, z: room.label.z, rot: 0, color: colorFor(type) };
    if (type === 'rug') {
      if (!put(item)) put({ ...item, type: 'roundRug' });
    } else if (type === 'diningTable' || type === 'coffeeTable') {
      const spot = findSpot(space, item, item.x, item.z, items, 2);
      if (!spot || !isIn(room, { ...item, ...spot })) continue;
      const table = { ...item, ...spot };
      items.push(table);
      if (type !== 'diningTable') continue;
      for (const [dx, dz, rot] of [[-0.45, -0.72, 0], [0.45, -0.72, 0], [-0.45, 0.72, 2], [0.45, 0.72, 2]] as const) {
        put({ id: `${table.id}c${n++}`, type: 'diningChair', x: table.x + dx, z: table.z + dz, rot, color: 'oakwood' });
      }
    } else {
      // a bed that does not fit in full width is left out rather than squeezed in
      alongWalls(space, room, item).some(put);
    }
  }
  return items;
}
