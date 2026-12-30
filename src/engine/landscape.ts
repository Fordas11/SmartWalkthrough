/*
 * What is seen through the windows: sky, flat Lithuanian ground, the river and the town,
 * as far below as the floor you are on. No hills.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const SUN_DIR = new THREE.Vector3(-0.45, 0.55, -0.8).normalize();
/** the river runs past this far from the tower, this wide */
const RIVER_AT = 70, RIVER_WIDTH = 55;

/** Deterministic scatter, so the view is the same on every visit. */
function hash(ix: number, iz: number) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const SKY_FRAG = /* glsl */ `
  varying vec3 vDir;
  uniform vec3 sunDir;
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float a = 0.5, s = 0.0;
    for (int i = 0; i < 5; i++) { s += a * n2(p); p *= 2.03; a *= 0.5; }
    return s;
  }
  void main() {
    vec3 d = normalize(vDir);
    vec3 horizon = vec3(0.80, 0.89, 0.96);
    vec3 zenith = vec3(0.20, 0.44, 0.82);
    vec3 col = mix(horizon, zenith, pow(clamp(d.y, 0.0, 1.0), 0.5));
    float s = max(dot(d, normalize(sunDir)), 0.0);
    col += vec3(1.0, 0.85, 0.6) * pow(s, 8.0) * 0.28 + vec3(1.0, 0.95, 0.85) * pow(s, 500.0) * 3.0;
    if (d.y > 0.02) {
      vec2 uv = d.xz / (d.y + 0.18) * 1.4;
      float c = smoothstep(0.48, 0.82, fbm(uv + vec2(3.0, 1.0)));
      col = mix(col, vec3(1.0), c * 0.85 * smoothstep(0.02, 0.25, d.y));
    }
    if (d.y < 0.0) col = mix(horizon, vec3(0.55, 0.62, 0.5), clamp(-d.y * 4.0, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function makeSkyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: SUN_DIR.clone() } },
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
  });
}

/**
 * `drop` is how far the ground is below the floor of the home; the river lies towards +x.
 * Every material can be switched into "portal" mode (visible only where a window mask wrote
 * the stencil buffer), which is what makes it a view through the glass in AR.
 */
export function createLandscape(drop: number) {
  const group = new THREE.Group();
  group.name = 'landscape';
  const materials: THREE.Material[] = [];
  const add = <T extends THREE.Mesh>(mesh: T, order = 3) => {
    mesh.renderOrder = order; // after the building (0) and the portal masks (1)
    group.add(mesh);
    materials.push(mesh.material as THREE.Material);
    return mesh;
  };
  const std = (color: number, roughness = 1) => new THREE.MeshStandardMaterial({ color, roughness });
  const flat = (w: number, d: number, x: number, y: number, mat: THREE.Material) => {
    const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat));
    m.position.set(x, y - drop, 0);
    m.receiveShadow = true;
  };

  const sky = add(new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), makeSkyMaterial()), 2);
  sky.frustumCulled = false;

  flat(900, 900, 0, -0.3, std(0x6d9147));
  flat(RIVER_WIDTH + 8, 900, RIVER_AT, -0.26, std(0xc9ba8c));
  flat(RIVER_WIDTH, 900, RIVER_AT, -0.22, new THREE.MeshStandardMaterial({ color: 0x1f6f9a, roughness: 0.06, metalness: 0.1 }));

  /* trees near the tower and along the banks, buildings further out */
  const dummy = new THREE.Object3D();
  const scatter = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number, place: (i: number) => [number, number, number, number, number] | null) => {
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    let n = 0;
    for (let i = 0; i < count * 3 && n < count; i++) {
      const spot = place(i);
      if (!spot) continue;
      const [x, z, sx, sy, sz] = spot;
      if (Math.abs(x - RIVER_AT) < RIVER_WIDTH / 2 + 5 || Math.hypot(x, z) < 22) continue;
      dummy.position.set(x, -0.3 - drop, z);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(n++, dummy.matrix);
    }
    mesh.count = n;
    add(mesh);
  };
  const tree = mergeGeometries([new THREE.CylinderGeometry(0.15, 0.2, 2, 6).translate(0, 1, 0), new THREE.SphereGeometry(1.7, 8, 6).translate(0, 3, 0)])!;
  scatter(tree, std(0x3f6b32, 0.9), 900, (i) => {
    const a = hash(i, 11) * Math.PI * 2, r = 20 + hash(i, 23) * 200;
    const bank = i % 3 === 0;
    const x = bank ? RIVER_AT + (i % 2 ? -1 : 1) * (RIVER_WIDTH / 2 + 6 + hash(i, 3) * 14) : Math.cos(a) * r;
    const z = bank ? (hash(i, 7) - 0.5) * 600 : Math.sin(a) * r;
    const s = 0.8 + hash(i, 5);
    return [x, z, s, s, s];
  });
  const block = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  for (const [color, seed] of [[0xd8cfc0, 1], [0xa9674f, 2], [0xc4c7c9, 3]] as const) {
    scatter(block, std(color), 110, (i) => {
      const a = hash(i, seed * 101) * Math.PI * 2, r = 80 + Math.sqrt(hash(i, seed * 103)) * 320;
      return [Math.cos(a) * r, Math.sin(a) * r, 8 + hash(i, seed * 107) * 18, 4 + hash(i, seed * 109) ** 3 * 24, 8 + hash(i, seed * 113) * 14];
    });
  }

  /** Show the landscape only where a window mask wrote stencil=1 (AR), or everywhere. */
  function setPortal(on: boolean) {
    for (const m of materials) {
      m.stencilWrite = on;
      m.stencilRef = 1;
      m.stencilFunc = THREE.EqualStencilFunc;
      m.stencilFail = m.stencilZFail = m.stencilZPass = THREE.KeepStencilOp;
      m.needsUpdate = true;
    }
  }
  /** Scene used to bake a reflection / ambient environment map. */
  function createEnvScene() {
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), makeSkyMaterial()));
    return s;
  }
  /** The storeys under your feet. Given in the building's own coordinates, so add it beside `group`. */
  function createTower(footprint: { x0: number; x1: number; z0: number; z1: number }[]) {
    const tower = new THREE.Group();
    const wall = std(0x6e5a48, 0.7), slab = std(0xd8cfc0);
    materials.push(wall, slab);
    for (const c of footprint) {
      for (let y = -0.25; y > -drop - 0.3; y -= 3) {
        const top = y, h = Math.min(3, y + drop + 0.3);
        for (const [mat, from, height, grow] of [[slab, top - 0.3, 0.3, 0.02], [wall, top - h, h - 0.3, 0]] as const) {
          if (height <= 0) continue;
          const m = new THREE.Mesh(new THREE.BoxGeometry(c.x1 - c.x0 + grow, height, c.z1 - c.z0 + grow), mat);
          m.position.set((c.x0 + c.x1) / 2, from + height / 2, (c.z0 + c.z1) / 2);
          m.renderOrder = 3;
          tower.add(m);
        }
      }
    }
    return tower;
  }
  return { group, setPortal, createEnvScene, createTower };
}
