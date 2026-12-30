import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { byId, furnitureType, paletteOf, type FurnitureType } from '../domain/catalog.ts';
import type { Item } from '../domain/design.ts';

const CEILING = 2.95;
const std = (color: string, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const shared = {
  metal: std('#2a2d30', 0.4, 0.6), linen: std('#eeeae2', 1), leaf: std('#3f7d3a', 0.8), soil: std('#3a2a1e', 1),
  hob: std('#14161a', 0.15, 0.3), water: std('#cfe3e8', 0.1),
  glow: new THREE.MeshStandardMaterial({ color: '#fff1d6', emissive: '#ffd9a0', emissiveIntensity: 2.2 }),
  books: ['#7a3b34', '#38536b', '#c9a45b', '#5d6b4d', '#d8d2c4'].map((c) => std(c, 0.9)),
};
const tinted = new Map<string, THREE.MeshStandardMaterial>();
function tint(kind: string, hex: string) {
  const key = kind + hex;
  if (!tinted.has(key)) tinted.set(key, std(hex, kind === 'fabric' ? 1 : 0.6));
  return tinted.get(key)!;
}

/** Small modelling kit. y is always the underside of a part. */
function kit(group: THREE.Group) {
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };
  return {
    box: (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => add(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z),
    soft: (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => add(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.28), mat, x, y + h / 2, z),
    tube: (r1: number, r2: number, h: number, x: number, y: number, z: number, mat: THREE.Material, n = 24) => add(new THREE.CylinderGeometry(r1, r2, h, n), mat, x, y + h / 2, z),
    ball: (r: number, x: number, y: number, z: number, mat: THREE.Material) => add(new THREE.SphereGeometry(r, 20, 14), mat, x, y, z),
    legs(w: number, d: number, h: number, r: number, mat: THREE.Material) {
      for (const x of [-1, 1]) for (const z of [-1, 1]) this.box(r, h, r, x * (w / 2 - r / 2), 0, z * (d / 2 - r / 2), mat);
    },
    light(y: number, power: number, dist: number) {
      const l = new THREE.PointLight(0xffe0b0, power, dist, 2);
      l.position.y = y;
      group.add(l);
    },
  };
}

type Kit = ReturnType<typeof kit>;
type Mat = THREE.Material;
/** Models face +z with their back to -z; w and d are their size in metres. */
type Builder = (k: Kit, m: Mat, w: number, d: number) => void;

const sofa: Builder = (k, m, w, d) => {
  const seats = Math.max(1, Math.round((w - 0.42) / 0.6));
  k.box(w - 0.1, 0.12, d - 0.1, 0, 0.06, 0, shared.metal);
  k.soft(w, 0.24, d, 0, 0.12, 0, m);
  k.soft(w, 0.62, 0.22, 0, 0.23, -d / 2 + 0.11, m);
  for (const s of [-1, 1]) k.soft(0.2, 0.42, d, s * (w / 2 - 0.1), 0.18, 0, m);
  const cw = (w - 0.42) / seats;
  for (let i = 0; i < seats; i++) k.soft(cw - 0.01, 0.16, d - 0.26, -w / 2 + 0.21 + cw * (i + 0.5), 0.32, 0.1, m);
};
const table = (h: number): Builder => (k, m, w, d) => {
  k.box(w, 0.045, d, 0, h - 0.045, 0, m);
  k.legs(w - 0.08, d - 0.08, h - 0.045, 0.06, m);
};
const basin: Builder = (k, m, w, d) => {
  k.box(w, 0.34, d, 0, 0.46, 0, m);
  k.box(w, 0.04, d, 0, 0.8, 0, shared.linen);
  k.tube(Math.min(w, d) * 0.34, Math.min(w, d) * 0.28, 0.08, 0, 0.84, 0.02, shared.linen);
  k.tube(0.015, 0.015, 0.18, 0, 0.84, -d / 2 + 0.07, shared.metal, 10);
};

const BUILD: Record<string, Builder> = {
  sofa, loveseat: sofa,
  armchair: (k, m) => { const s = 0.85; k.soft(s, 0.3, s, 0, 0.1, 0, m); k.soft(s, 0.6, 0.2, 0, 0.25, -0.32, m); for (const x of [-1, 1]) k.soft(0.16, 0.42, s, x * 0.345, 0.18, 0, m); k.soft(0.52, 0.14, 0.6, 0, 0.36, 0.1, m); k.legs(0.7, 0.7, 0.12, 0.05, shared.metal); },
  ottoman: (k, m) => { k.soft(0.7, 0.32, 0.7, 0, 0.1, 0, m); k.legs(0.56, 0.56, 0.12, 0.04, shared.metal); },
  diningChair: (k, m) => { k.box(0.45, 0.04, 0.45, 0, 0.44, 0.025, m); k.legs(0.43, 0.45, 0.44, 0.04, m); for (const x of [-1, 1]) k.box(0.04, 0.44, 0.04, x * 0.195, 0.44, -0.205, m); k.box(0.43, 0.2, 0.025, 0, 0.66, -0.205, m); },
  officeChair: (k, m) => { k.soft(0.52, 0.1, 0.5, 0, 0.42, 0.02, m); k.soft(0.48, 0.48, 0.08, 0, 0.5, -0.24, m); k.tube(0.03, 0.03, 0.36, 0, 0.07, 0, shared.metal); k.box(0.58, 0.04, 0.06, 0, 0.04, 0, shared.metal); k.box(0.06, 0.04, 0.58, 0, 0.04, 0, shared.metal); },
  coffeeTable: table(0.41),
  roundTable: (k, m) => { k.tube(0.4, 0.4, 0.04, 0, 0.36, 0, m, 40); k.tube(0.05, 0.05, 0.34, 0, 0.02, 0, m); k.tube(0.24, 0.24, 0.025, 0, 0, 0, m, 32); },
  sideTable: (k, m, w) => { const r = w / 2; k.tube(r, r, 0.03, 0, 0.49, 0, m, 32); k.tube(0.02, 0.02, 0.47, 0, 0.02, 0, shared.metal); k.tube(r * 0.66, r * 0.66, 0.02, 0, 0, 0, shared.metal, 28); },
  diningTable: table(0.75),
  desk: (k, m, w, d) => { table(0.75)(k, m, w, d); k.box(0.36, 0.14, d - 0.1, w / 2 - 0.25, 0.565, 0, m); k.box(0.5, 0.3, 0.02, -0.1, 0.83, -d / 2 + 0.14, shared.metal); k.box(0.16, 0.08, 0.1, -0.1, 0.75, -d / 2 + 0.14, shared.metal); },
  bed: (k, m, w, d) => {
    k.box(w, 0.22, d - 0.1, 0, 0.08, 0.05, m);
    k.soft(w, 1.05, 0.1, 0, 0, -d / 2 + 0.05, m);
    k.soft(w - 0.08, 0.22, d - 0.16, 0, 0.28, 0.05, shared.linen);
    k.soft(w - 0.02, 0.1, d * 0.62, 0, 0.43, d * 0.18, m);
    const n = w > 1.2 ? 2 : 1;
    for (let i = 0; i < n; i++) k.soft((w - 0.24) / n - 0.04, 0.14, 0.4, (i - (n - 1) / 2) * ((w - 0.2) / n), 0.48, -d / 2 + 0.39, shared.linen);
  },
  nightstand: (k, m) => { k.box(0.45, 0.42, 0.38, 0, 0.08, -0.01, m); k.box(0.12, 0.02, 0.02, 0, 0.33, 0.19, shared.metal); k.legs(0.42, 0.34, 0.08, 0.03, shared.metal); },
  wardrobe: (k, m, w, d) => {
    k.box(w, 2.1, d - 0.03, 0, 0, -0.015, m);
    const doors = Math.max(2, Math.round(w / 0.6));
    for (let i = 1; i < doors; i++) k.box(0.008, 2.0, 0.004, -w / 2 + (w * i) / doors, 0.05, d / 2 - 0.028, shared.metal);
    for (let i = 0; i < doors; i++) k.box(0.015, 0.3, 0.025, -w / 2 + (w * (i + 0.5)) / doors, 0.95, d / 2 - 0.018, shared.metal);
  },
  bookshelf: (k, m) => {
    k.box(1.8, 1.9, 0.02, 0, 0, -0.19, m);
    for (const x of [-0.885, 0, 0.885]) k.box(0.03, 1.9, 0.38, x, 0, 0.01, m);
    for (let i = 0; i < 6; i++) k.box(1.8, 0.03, 0.38, 0, i * 0.374, 0.01, m);
    for (let i = 0; i < 5; i++) for (const side of [-1, 1]) {
      const n = 3 + ((i * 2 + side + 3) % 4);
      for (let b = 0; b < n; b++) k.box(0.05, 0.2 + ((b * 7 + i * 3) % 5) * 0.02, 0.22, side * 0.44 - 0.36 + b * 0.055, i * 0.374 + 0.03, 0, shared.books[(b + i) % 5]!);
    }
  },
  sideboard: (k, m) => { k.box(1.6, 0.46, 0.385, 0, 0.14, -0.007, m); for (const x of [-0.27, 0.27]) k.box(0.006, 0.42, 0.004, x, 0.16, 0.187, shared.metal); k.legs(1.4, 0.34, 0.14, 0.035, shared.metal); },
  kitchen: (k, m, w, d) => {
    k.box(w, 0.86, d - 0.04, 0, 0, -0.02, m);
    k.box(w, 0.04, d, 0, 0.86, 0, shared.linen);
    for (let i = 1; i < Math.round(w / 0.6); i++) k.box(0.006, 0.8, 0.004, -w / 2 + i * 0.6, 0.03, d / 2 - 0.038, shared.metal);
    k.box(0.5, 0.008, d * 0.65, -w * 0.2, 0.9, 0, shared.metal); // sink
    k.tube(0.015, 0.015, 0.28, -w * 0.2, 0.9, -d / 2 + 0.08, shared.metal, 10);
    k.box(0.56, 0.008, d * 0.75, w * 0.22, 0.9, 0, shared.hob);
  },
  island: (k, m, w, d) => { k.box(w - 0.06, 0.86, d - 0.16, 0, 0, 0, m); k.box(w, 0.04, d, 0, 0.86, 0, shared.linen); },
  bath: (k, m, w, d) => {
    k.soft(w, 0.56, d, 0, 0, 0, m);
    k.box(w - 0.14, 0.012, d - 0.14, 0, 0.555, 0, shared.water);
    k.tube(0.018, 0.018, 0.2, -w / 2 + 0.1, 0.56, 0, shared.metal, 10);
  },
  basin,
  wc: (k, m, w, d) => {
    k.soft(w, 0.4, 0.18, 0, 0.4, -d / 2 + 0.09, m);
    k.soft(w * 0.8, 0.4, d - 0.16, 0, 0, 0.08, m);
    k.soft(w * 0.82, 0.04, d - 0.15, 0, 0.4, 0.075, shared.linen);
  },
  washer: (k, m, w, d) => {
    k.box(w, 0.85, d - 0.02, 0, 0, -0.01, m);
    const door = k.tube(0.2, 0.2, 0.02, 0, 0.4, d / 2 - 0.015, shared.metal, 28);
    door.rotation.x = Math.PI / 2;
    door.position.y = 0.42;
  },
  plant: (k, m) => {
    k.tube(0.22, 0.16, 0.4, 0, 0, 0, m); k.tube(0.2, 0.2, 0.01, 0, 0.395, 0, shared.soil); k.tube(0.02, 0.025, 0.4, 0, 0.4, 0, shared.soil, 8);
    for (const [x, y, z, r] of [[0, 0.95, 0, 0.24], [0.09, 0.78, 0.08, 0.16], [-0.1, 0.8, 0.04, 0.15], [0.02, 0.76, -0.1, 0.15], [0.04, 1.17, 0, 0.17]] as const) k.ball(r, x, y, z, shared.leaf);
  },
  floorLamp: (k, m) => { k.tube(0.15, 0.15, 0.025, 0, 0, 0, m, 28); k.tube(0.012, 0.012, 1.3, 0, 0.02, 0, m, 10); k.tube(0.13, 0.2, 0.28, 0, 1.32, 0, shared.glow, 28); k.light(1.4, 2.5, 6); },
  pendant: (k, m) => { k.tube(0.008, 0.008, 0.66, 0, CEILING - 0.66, 0, m, 8); k.ball(0.16, 0, CEILING - 0.8, 0, shared.glow); k.light(CEILING - 0.9, 5, 9); },
  rug: (k, m, w, d) => { k.box(w, 0.016, d, 0, 0.002, 0, m).castShadow = false; },
  roundRug: (k, m, w) => { k.tube(w / 2, w / 2, 0.016, 0, 0.002, 0, m, 56).castShadow = false; },
};

export function buildFurniture(type: string, color: string, w?: number, d?: number) {
  const g = new THREE.Group();
  const t = furnitureType(type);
  BUILD[type]!(kit(g), tint(t.palette, byId(paletteOf(type), color)!.hex), w ?? t.w, d ?? t.d);
  return g;
}
function dispose(group: THREE.Object3D) {
  group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
}

/** Keeps the 3D furniture in step with the items of a design. */
interface Entry { look: string; object: THREE.Group }

export class FurnitureView {
  group = new THREE.Group();
  private byItem = new Map<string, Entry>();
  constructor(parent: THREE.Object3D) {
    this.group.name = 'furniture';
    parent.add(this.group);
  }
  sync(items: Item[]) {
    const keep = new Set(items.map((i) => i.id));
    for (const [id, e] of this.byItem) if (!keep.has(id)) this._drop(id, e);
    for (const item of items) {
      const look = `${item.type}/${item.color}/${item.w}/${item.d}`;
      let e = this.byItem.get(item.id);
      if (e && e.look !== look) { this._drop(item.id, e); e = undefined; }
      if (!e) {
        e = { look, object: buildFurniture(item.type, item.color, item.w, item.d) };
        e.object.userData.itemId = item.id;
        this.group.add(e.object);
        this.byItem.set(item.id, e);
      }
      e.object.position.set(item.x, 0, item.z);
      e.object.rotation.y = (item.rot * Math.PI) / 2;
    }
  }
  private _drop(id: string, e: Entry) {
    this.group.remove(e.object);
    dispose(e.object);
    this.byItem.delete(id);
  }
  object(id: string) { return this.byItem.get(id)?.object; }
}

/** Small pictures of every piece for the catalogue, drawn once with a throwaway renderer. */
export function renderThumbnails(types: FurnitureType[]) {
  const out: Record<string, string> = {};
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return out;
  }
  renderer.setSize(192, 144, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f96, 2.4));
  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(2, 4, 3);
  scene.add(key);
  const cam = new THREE.PerspectiveCamera(28, 4 / 3, 0.1, 50);
  for (const t of types) {
    const g = buildFurniture(t.id, paletteOf(t.id)[t.palette === 'wood' ? 2 : 0].id);
    g.traverse((o) => { if (o instanceof THREE.Light) o.visible = false; });
    scene.add(g);
    const ball = new THREE.Box3().setFromObject(g).getBoundingSphere(new THREE.Sphere());
    cam.position.set(0.7, 0.55, 1).normalize().multiplyScalar(ball.radius / Math.sin(0.24)).add(ball.center);
    cam.lookAt(ball.center);
    renderer.render(scene, cam);
    out[t.id] = renderer.domElement.toDataURL('image/png');
    scene.remove(g);
    dispose(g);
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}
