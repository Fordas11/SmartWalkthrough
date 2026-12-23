import * as THREE from 'three';
import { WALL_COLORS, WALLS, byId, furnitureType } from './catalog.js';
import { FurnitureView } from './furniture.js';
import { ROOM, footprint } from './design.js';
import { applySurface } from './textures.js';

/**
 * A deliberately simple one-room pavilion.
 *
 * Local coordinates: the origin is the centre of the entrance threshold, +x is right,
 * +y is up and the room extends towards -z. In AR the user places that threshold on the
 * floor and walks forward into the building.
 *
 *   back wall (z = -6)  ── big glass window facing the landscape
 *   side walls          ── x = ±4
 *   front wall (z = 0)  ── door opening
 */
export const DIMS = { W: 8, D: 6, H: 3, T: 0.2 };
export const DECK = { x0: -4.4, x1: 4.4, z0: -6.4, z1: 0.8 }; // walkable slab footprint
export const WINDOW = { w: 5, h: 1.9, sill: 0.7 };

/** Boxes get UVs in metres from their position, so finishes line up across neighbouring boxes. */
function metreUVs(geo, cx, cy, cz) {
  const { position: p, normal: n, uv } = geo.attributes;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + cx, y = p.getY(i) + cy, z = p.getZ(i) + cz;
    if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, x, z);
    else uv.setXY(i, Math.abs(n.getX(i)) > 0.5 ? z : x, y);
  }
}

export function createBuilding() {
  const { W, D, H, T } = DIMS;
  const hw = W / 2;
  const group = new THREE.Group();
  group.name = 'building';
  const roofGroup = new THREE.Group();
  group.add(roofGroup);
  const colliders = [];

  const plaster = new THREE.MeshStandardMaterial({ color: 0xf0ebe2, roughness: 0.92 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x20252a, roughness: 0.4, metalness: 0.6 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x383c42, roughness: 0.8 });
  const deckMat = new THREE.MeshStandardMaterial();
  applySurface(deckMat, 'oak');
  const floorMat = new THREE.MeshStandardMaterial();
  const wallMats = Object.fromEntries(WALLS.map((w) => [w.id, new THREE.MeshStandardMaterial()]));
  // cast shadows from both sides of the walls, or sunlight creeps in along the corners
  for (const m of [plaster, ...Object.values(wallMats)]) m.shadowSide = THREE.DoubleSide;
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x4a3526, roughness: 0.6 });

  /** Axis-aligned box from min/max extents. */
  function box(x0, x1, y0, y1, z0, z1, mat, { collide = false, parent = group, shadow = true } = {}) {
    const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    metreUVs(geo, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const m = new THREE.Mesh(geo, mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    if (collide && y0 < 1.8) colliders.push({ x0, x1, z0, z1 });
    return m;
  }

  /* ---- floor: the room's own floor, framed by the deck ---- */
  const floor = box(ROOM.x0, ROOM.x1, -0.45, 0, ROOM.z0, ROOM.z1, floorMat);
  box(DECK.x0, DECK.x1, -0.45, 0, DECK.z0, ROOM.z0, deckMat);
  box(DECK.x0, DECK.x1, -0.45, 0, ROOM.z1, DECK.z1, deckMat);
  box(DECK.x0, ROOM.x0, -0.45, 0, ROOM.z0, ROOM.z1, deckMat);
  box(ROOM.x1, DECK.x1, -0.45, 0, ROOM.z0, ROOM.z1, deckMat);

  /* ---- walls ---- */
  // Each wall is one solid with its opening cut out: separate boxes let light lines through the joints.
  const wallMeshes = [];
  const LAP = 0.1; // walls reach this far into each other, the slab and the roof
  const lo = -LAP, hi = H + LAP;
  const ix0 = -hw + T, ix1 = hw - T;

  /**
   * A wall between a0 and a1 along x (or z for the side walls), T thick from d0.
   * The room-side face and the sides of the opening take the chosen finish, the rest stays plaster.
   */
  function wall(id, a0, a1, d0, opening) {
    const alongZ = id === 'left' || id === 'right';
    const shape = new THREE.Shape([[a0, lo], [a1, lo], [a1, hi], [a0, hi]].map(([x, y]) => new THREE.Vector2(x, y)));
    if (opening) {
      const { x0, x1, y0, y1 } = opening;
      shape.holes.push(new THREE.Path([[x0, y0], [x0, y1], [x1, y1], [x1, y0]].map(([x, y]) => new THREE.Vector2(x, y))));
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false });
    if (alongZ) geo.rotateY(-Math.PI / 2).translate(d0 + T, 0, 0); // shape x → z, depth → -x
    else geo.translate(0, 0, d0);
    metreUVs(geo, 0, 0, 0);

    const { position: p, normal: n } = geo.attributes;
    const toRoom = { left: [0, 1], right: [0, -1], back: [2, 1], front: [2, -1] }[id];
    const o = opening;
    geo.clearGroups();
    for (let i = 0; i < p.count; i += 3) {
      const faces = n.getComponent(i, toRoom[0]) * toRoom[1] > 0.5;
      const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
      const reveal = o && Math.abs(n.getZ(i)) < 0.5 && cx > o.x0 - 0.01 && cx < o.x1 + 0.01 && cy > o.y0 - 0.01 && cy < o.y1 + 0.01;
      const mat = faces || reveal ? 1 : 0;
      const last = geo.groups.at(-1);
      if (last?.materialIndex === mat) last.count += 3;
      else geo.addGroup(i, 3, mat);
    }
    const m = new THREE.Mesh(geo, [plaster, wallMats[id]]);
    m.castShadow = m.receiveShadow = true;
    m.userData = { wall: id, inner: 1 };
    group.add(m);
    wallMeshes.push(m);

    const solid = (x0, x1) => colliders.push(alongZ ? { x0: d0, x1: d0 + T, z0: x0, z1: x1 } : { x0, x1, z0: d0, z1: d0 + T });
    if (o && o.y0 <= 0) { solid(a0, o.x0); solid(o.x1, a1); } // a door: you can walk through
    else solid(a0, a1);
  }
  wall('left', -D, 0, -hw);
  wall('right', -D, 0, hw - T);

  // front wall with a door opening (1.2 x 2.2 m)
  const door = { x: 0.6, h: 2.2 };
  wall('front', ix0 - LAP, ix1 + LAP, -T, { x0: -door.x, x1: door.x, y0: 0, y1: door.h });
  box(-door.x - 0.05, -door.x + 0.01, 0, door.h + 0.05, -T - 0.01, 0.01, frameMat, { shadow: false });
  box(door.x - 0.01, door.x + 0.05, 0, door.h + 0.05, -T - 0.01, 0.01, frameMat, { shadow: false });
  box(-door.x - 0.05, door.x + 0.05, door.h - 0.01, door.h + 0.05, -T - 0.01, 0.01, frameMat, { shadow: false });

  // back wall with the panorama window opening
  const wx = WINDOW.w / 2, wy0 = WINDOW.sill, wy1 = WINDOW.sill + WINDOW.h;
  const bz1 = -D + T, bzc = -D + T / 2;
  wall('back', ix0 - LAP, ix1 + LAP, -D, { x0: -wx, x1: wx, y0: wy0, y1: wy1 });

  /* ---- window frame + glass ---- */
  const fz0 = bzc - 0.045, fz1 = bzc + 0.045, fw = 0.06;
  box(-wx, wx, wy0, wy0 + fw, fz0, fz1, frameMat, { shadow: false });
  box(-wx, wx, wy1 - fw, wy1, fz0, fz1, frameMat, { shadow: false });
  box(-wx, -wx + fw, wy0, wy1, fz0, fz1, frameMat, { shadow: false });
  box(wx - fw, wx, wy0, wy1, fz0, fz1, frameMat, { shadow: false });
  for (const x of [-wx / 3, wx / 3]) box(x - 0.025, x + 0.025, wy0, wy1, fz0, fz1, frameMat, { shadow: false });
  box(-wx - 0.08, wx + 0.08, wy0 - 0.04, wy0, bz1 - 0.02, bz1 + 0.22, darkWood, { shadow: false }); // inner sill

  const cy = (wy0 + wy1) / 2;
  // faint tint
  const tint = new THREE.Mesh(
    new THREE.PlaneGeometry(WINDOW.w, WINDOW.h),
    new THREE.MeshBasicMaterial({ color: 0x9fd0e8, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide })
  );
  tint.position.set(0, cy, bzc);
  tint.renderOrder = 10;
  // sky reflection added on top of what is behind the glass
  const shine = new THREE.Mesh(
    new THREE.PlaneGeometry(WINDOW.w, WINDOW.h),
    new THREE.MeshStandardMaterial({
      color: 0x000000, metalness: 1, roughness: 0.04, envMapIntensity: 0.22,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    })
  );
  shine.position.set(0, cy, bzc + 0.003);
  shine.renderOrder = 11;
  group.add(tint, shine);

  /* ---- portal mask: writes stencil=1 inside the window opening (visible from inside only) ---- */
  const mask = new THREE.Mesh(
    new THREE.PlaneGeometry(WINDOW.w + 0.02, WINDOW.h + 0.02),
    new THREE.MeshBasicMaterial({
      colorWrite: false, depthWrite: false, side: THREE.FrontSide,
      stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc,
      stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.ReplaceStencilOp,
    })
  );
  mask.position.set(0, cy, bzc - 0.05);
  mask.renderOrder = 1;
  group.add(mask);

  /* ---- roof ---- */
  box(-hw - 0.5, hw + 0.5, H, H + 0.25, -D - 0.5, 0.9, roofMat, { parent: roofGroup });
  box(ix0, ix1, H - 0.05, H, -D + T, -T, plaster, { parent: roofGroup, shadow: false }); // light ceiling lining

  /* ---- furniture and finishes come from the design ---- */
  const furniture = new FurnitureView(group);

  function applyDesign(design) {
    for (const w of WALLS) {
      const { color, finish } = design.walls[w.id];
      applySurface(wallMats[w.id], finish, byId(WALL_COLORS, color).hex);
    }
    applySurface(floorMat, design.floor);
    furniture.sync(design.items);
  }

  /** Everything you bump into: the walls plus the solid furniture of this design. */
  function collidersFor(design) {
    return [...colliders, ...design.items.filter((i) => !furnitureType(i.type).layer).map((i) => footprint(i))];
  }

  return { group, roofGroup, floor, wallMeshes, furniture, mask, applyDesign, collidersFor };
}
