/* Builds the 3D home from a Space: the same data the floor plan and the placement rules use. */
import * as THREE from 'three';
import { WALL_COLORS, byId, furnitureType } from '../domain/catalog.ts';
import { floorOf, footprint, wallOf, type Design } from '../domain/design.ts';
import { HEIGHT, pieces, type Axis, type Rect, type Space, type Wall } from '../domain/space.ts';
import { FurnitureView } from './furniture.ts';
import { applySurface } from './textures.ts';

/** Boxes get UVs in metres from their position, so finishes line up across neighbouring boxes. */
function metreUVs(geo: THREE.BufferGeometry, cx: number, cy: number, cz: number) {
  const { position: p, normal: n, uv } = geo.attributes as Record<string, THREE.BufferAttribute>;
  for (let i = 0; i < p!.count; i++) {
    const x = p!.getX(i) + cx, y = p!.getY(i) + cy, z = p!.getZ(i) + cz;
    if (Math.abs(n!.getY(i)) > 0.5) uv!.setXY(i, x, z);
    else uv!.setXY(i, Math.abs(n!.getX(i)) > 0.5 ? z : x, y);
  }
}

export type Building = ReturnType<typeof createBuilding>;

export function createBuilding(space: Space) {
  const group = new THREE.Group();
  group.name = 'building';
  const roofGroup = new THREE.Group();
  group.add(roofGroup);

  const plaster = new THREE.MeshStandardMaterial({ color: 0xf0ebe2, roughness: 0.92, shadowSide: THREE.DoubleSide });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x20252a, roughness: 0.4, metalness: 0.6 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x383c42, roughness: 0.8 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x000000, metalness: 1, roughness: 0.04, envMapIntensity: 0.22,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    // adds the reflection's colour but leaves alpha alone, or in AR the pane would turn the real view black
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const maskMat = new THREE.MeshBasicMaterial({
    colorWrite: false, depthWrite: false, side: THREE.FrontSide,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc,
    stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.ReplaceStencilOp,
  });

  function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: THREE.Material, parent: THREE.Object3D = group, shadow = true) {
    const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    metreUVs(geo, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const m = new THREE.Mesh(geo, mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  /** A box along a wall: s0..s1 along it, t wide, centred on `at`. */
  const along = (axis: Axis, at: number, t: number, s0: number, s1: number, y0: number, y1: number, mat: THREE.Material) => (axis === 'x'
    ? box(s0, s1, y0, y1, at - t / 2, at + t / 2, mat)
    : box(at - t / 2, at + t / 2, y0, y1, s0, s1, mat));

  /* ---- floors, one material for each room ---- */
  const floors: THREE.Mesh[] = [];
  const floorMats = new Map<string, THREE.MeshStandardMaterial>();
  for (const room of space.rooms) {
    const mat = new THREE.MeshStandardMaterial();
    floorMats.set(room.id, mat);
    for (const c of room.cells) {
      const m = box(c.x0, c.x1, -0.25, 0, c.z0, c.z1, mat);
      m.userData.room = room.id;
      floors.push(m);
    }
    for (const c of room.cells) {
      if (room.kind !== 'out') box(c.x0, c.x1, HEIGHT, HEIGHT + 0.2, c.z0, c.z1, plaster, roofGroup);
    }
  }
  const l = space.landing;
  box(l.x0, l.x1, -0.25, -0.01, l.z0, l.z1, roofMat);

  /* ---- wall bodies, windows and railings ---- */
  const glassPane = (w: Wall, s0: number, s1: number, y0: number, y1: number, mat: THREE.Material, shift: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s1 - s0, y1 - y0), mat);
    const mid = (s0 + s1) / 2;
    m.position.set(w.axis === 'x' ? mid : w.at + shift, (y0 + y1) / 2, w.axis === 'x' ? w.at + shift : mid);
    // the front of the pane looks into the room
    m.rotation.y = w.axis === 'x' ? (w.inward > 0 ? 0 : Math.PI) : (w.inward > 0 ? Math.PI / 2 : -Math.PI / 2);
    group.add(m);
    return m;
  };
  for (const w of space.walls) {
    const t = w.thickness;
    if (w.railing) {
      along(w.axis, w.at, 0.06, w.from, w.to, 1.0, 1.08, frameMat);
      for (let s = w.from; s <= w.to; s += 0.12) along(w.axis, w.at, 0.02, s, s + 0.02, 0, 1.0, frameMat);
      // the open side of a loggia is a view too
      glassPane(w, w.from, w.to, 0, HEIGHT, maskMat, -0.05 * w.inward).renderOrder = 1;
      continue;
    }
    const { solid, glass } = pieces(w.from, w.to, w.openings);
    for (const p of solid) {
      // ends reach into the walls they meet, so no light slips through the joints
      const s0 = p.s0 === w.from ? p.s0 - t / 2 : p.s0, s1 = p.s1 === w.to ? p.s1 + t / 2 : p.s1;
      const open = w.openings.some((o) => !o.glass && ((Math.abs(o.from - p.s0) < 1e-3 && p.s0 === w.from) || (Math.abs(o.to - p.s1) < 1e-3 && p.s1 === w.to)));
      along(w.axis, w.at, t, open ? p.s0 : s0, open ? p.s1 : s1, p.y0, p.y1 === HEIGHT ? HEIGHT + 0.05 : p.y1, plaster);
    }
    for (const g of glass) {
      const F = 0.05;
      along(w.axis, w.at, 0.09, g.s0, g.s1, g.y0, g.y0 + F, frameMat);
      along(w.axis, w.at, 0.09, g.s0, g.s1, g.y1 - F, g.y1, frameMat);
      const n = Math.max(1, Math.round((g.s1 - g.s0) / 1.4));
      for (let i = 0; i <= n; i++) {
        const s = g.s0 + ((g.s1 - g.s0 - F) * i) / n;
        along(w.axis, w.at, 0.09, s, s + F, g.y0, g.y1, frameMat);
      }
      glassPane(w, g.s0, g.s1, g.y0, g.y1, glassMat, 0).renderOrder = 11;
      // portal mask: writes stencil=1 inside the window, seen from indoors only
      if (w.outer) glassPane(w, g.s0, g.s1, g.y0, g.y1, maskMat, -0.05 * w.inward).renderOrder = 1;
    }
  }

  /* ---- the faces people decorate: a thin lining on the room side of each wall ---- */
  const wallMeshes: THREE.Mesh[] = [];
  const faceMats = new Map<string, THREE.MeshStandardMaterial>();
  for (const f of space.faces) {
    const mat = new THREE.MeshStandardMaterial({ shadowSide: THREE.DoubleSide });
    faceMats.set(f.id, mat);
    for (const p of pieces(f.from, f.to, f.openings).solid) {
      const m = along(f.axis, f.at + f.side * 0.004, 0.008, p.s0, p.s1, p.y0, p.y1, mat);
      m.castShadow = false;
      m.userData.face = f.id;
      wallMeshes.push(m);
    }
  }

  const furniture = new FurnitureView(group);

  function applyDesign(design: Design) {
    for (const [id, mat] of faceMats) {
      const { color, finish } = wallOf(design, id);
      applySurface(mat, finish, byId(WALL_COLORS, color)!.hex);
    }
    for (const [id, mat] of floorMats) applySurface(mat, floorOf(design, id));
    furniture.sync(design.items);
  }

  /** Everything you bump into: the walls plus the solid furniture of this design. */
  function collidersFor(design: Design): Rect[] {
    return [...space.colliders, ...design.items.filter((i) => !furnitureType(i.type).layer).map((i) => footprint(i))];
  }

  return { group, roofGroup, floors, wallMeshes, furniture, applyDesign, collidersFor };
}
