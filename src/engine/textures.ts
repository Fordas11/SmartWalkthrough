import * as THREE from 'three';

/** Small seeded random generator, so a finish looks the same on every visit. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const S = 512;
type G = CanvasRenderingContext2D;
type Rand = () => number;
type Draw = (g: G, r: Rand) => void;

function speckle(g: G, r: Rand, n: number, colors: string[], min: number, max: number) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[Math.floor(r() * colors.length)]!;
    const s = min + r() * (max - min);
    g.beginPath();
    g.ellipse(r() * S, r() * S, s, s * (0.5 + r() * 0.5), r() * 3, 0, 7);
    g.fill();
  }
}
function planks(h: number, s: number, l: number): Draw {
  return (g, r) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = `hsl(${h} ${s + r() * 8}% ${l + r() * 9}%)`;
      g.fillRect(0, i * 64, S, 64);
      for (let k = 0; k < 40; k++) {
        g.strokeStyle = `hsla(${h - 2} ${s}% ${l * 0.55 + r() * 15}% / ${0.06 + r() * 0.1})`;
        const y = i * 64 + r() * 64;
        g.beginPath(); g.moveTo(0, y); g.lineTo(S, y + (r() - 0.5) * 3); g.stroke();
      }
      g.fillStyle = 'rgba(30,18,8,0.5)';
      g.fillRect(0, i * 64, S, 2);
      g.fillRect(r() * S, i * 64, 2, 64);
    }
  };
}
function tiles(base: string[], vein: string, grout: string, n: number): Draw {
  return (g, r) => {
    const t = S / n;
    for (let i = 0; i < n * n; i++) {
      const x = (i % n) * t, y = Math.floor(i / n) * t;
      g.save();
      g.beginPath(); g.rect(x, y, t, t); g.clip();
      g.fillStyle = base[Math.floor(r() * base.length)]!;
      g.fillRect(x, y, t, t);
      g.strokeStyle = vein;
      for (let k = 0; k < 5; k++) {
        g.lineWidth = 0.5 + r() * 2;
        g.beginPath(); g.moveTo(x + r() * t, y);
        g.bezierCurveTo(x + r() * t, y + t * 0.3, x + r() * t, y + t * 0.6, x + r() * t, y + t);
        g.stroke();
      }
      g.restore();
    }
    g.fillStyle = grout;
    for (let i = 0; i < n; i++) { g.fillRect(i * t, 0, 3, S); g.fillRect(0, i * t, S, 3); }
  };
}
const fill = (c: string) => (g: G) => { g.fillStyle = c; g.fillRect(0, 0, S, S); };
const both = (...fns: Draw[]): Draw => (g, r) => fns.forEach((f) => f(g, r));

/** size = metres covered by one repeat. Wall finishes are grey so the chosen colour can tint them. */
const RECIPES: Record<string, { size: number; roughness: number; draw: Draw | null }> = {
  oak: { size: 2, roughness: 0.55, draw: planks(30, 38, 52) },
  walnut: { size: 2, roughness: 0.5, draw: planks(22, 38, 27) },
  ash: { size: 2, roughness: 0.6, draw: planks(38, 26, 73) },
  marble: { size: 1.2, roughness: 0.18, draw: tiles(['#eceae6', '#e6e4e0', '#f1efec'], 'rgba(130,130,138,.28)', '#c4c1bb', 2) },
  slate: { size: 1.2, roughness: 0.7, draw: tiles(['#4a5055', '#535a5e', '#434a50'], 'rgba(150,160,165,.13)', '#2f3336', 2) },
  terrazzo: { size: 1.5, roughness: 0.3, draw: both(fill('#e5dfd5'), (g, r) => speckle(g, r, 650, ['#b0715a', '#7d8a7c', '#4d5256', '#cdb48c', '#fff'], 2, 8)) },
  concrete: { size: 3, roughness: 0.42, draw: both(fill('#a2a19d'), (g, r) => speckle(g, r, 260, ['rgba(255,255,255,.035)', 'rgba(40,40,40,.035)'], 15, 70)) },
  carpet: { size: 0.8, roughness: 1, draw: both(fill('#b9ae9d'), (g, r) => speckle(g, r, 9000, ['rgba(255,255,255,.16)', 'rgba(60,45,30,.16)'], 0.8, 2)) },
  paint: { size: 1, roughness: 0.92, draw: null },
  limewash: { size: 2.6, roughness: 1, draw: both(fill('#e4e4e4'), (g, r) => speckle(g, r, 420, ['rgba(255,255,255,.09)', 'rgba(70,70,70,.05)'], 12, 60)) },
  brick: {
    size: 1.0, roughness: 0.95,
    draw: (g, r) => {
      fill('#a9a9a9')(g);
      const h = S / 12, w = S / 4;
      for (let y = 0; y < 12; y++) for (let x = -1; x < 4; x++) {
        const v = 208 + r() * 47;
        g.fillStyle = `rgb(${v},${v},${v})`;
        const bx = x * w + (y % 2 ? w / 2 : 0) + 3;
        g.fillRect(bx, y * h + 3, w - 6, h - 6);
        if (x === -1 && y % 2) g.fillRect(bx + S, y * h + 3, w - 6, h - 6); // wrap round the seam
      }
    },
  },
  panel: {
    size: 1.0, roughness: 0.7,
    draw: (g) => {
      fill('#f6f6f6')(g);
      for (let i = 0; i < 8; i++) {
        g.fillStyle = '#8d8d8d'; g.fillRect(i * 64, 0, 4, S);
        g.fillStyle = '#ffffff'; g.fillRect(i * 64 + 4, 0, 3, S);
      }
    },
  },
};

interface Surface { size: number; roughness: number; map: THREE.CanvasTexture | null; canvas: HTMLCanvasElement | null }
const cache = new Map<string, Surface>();
/** { map, bump, size, roughness, canvas } for a floor or wall finish. */
export function surface(id: string): Surface {
  const known = cache.get(id);
  if (known) return known;
  const { draw, size, roughness } = RECIPES[id]!;
  const out: Surface = { size, roughness, map: null, canvas: null };
  if (draw) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    draw(cv.getContext('2d')!, rng([...id].reduce((h, c) => h * 31 + c.charCodeAt(0), 7)));
    const map = new THREE.CanvasTexture(cv);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    map.repeat.setScalar(1 / size); // UVs are in metres
    out.map = map;
    out.canvas = cv;
  }
  cache.set(id, out);
  return out;
}

/** Dress a standard material in a finish, optionally tinted. */
export function applySurface(material: THREE.MeshStandardMaterial, id: string, tint = '#ffffff') {
  const s = surface(id);
  material.map = s.map;
  material.roughness = s.roughness;
  material.color.set(tint);
  material.needsUpdate = true;
}
