/* Keeps designs in this browser, one set for each kind of home, and reads shared links. */
import { cleanDesign, decodeDesign, defaultDesign, encodeDesign, type Design } from '../domain/design.ts';
import type { HomeId } from '../domain/plans.ts';

const currentKey = (home: HomeId) => `sw.current.v2.${home}`;
const savedKey = (home: HomeId) => `sw.saved.v2.${home}`;

function read(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; }
}
/** false when the browser refuses to store (private mode, storage full). */
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

export const loadCurrent = (home: HomeId) => { const d = read(currentKey(home)); return d ? cleanDesign(d, home) : defaultDesign(home); };
export const saveCurrent = (design: Design) => write(currentKey(design.home), design);

export interface Saved { name: string; design: unknown }
/** Named designs, newest first. */
export function savedDesigns(home: HomeId): Saved[] {
  const list = read(savedKey(home));
  return Array.isArray(list) ? (list as Saved[]).filter((s) => typeof s?.name === 'string') : [];
}
export const saveNamed = (name: string, design: Design) => write(savedKey(design.home), [{ name, design }, ...savedDesigns(design.home).filter((s) => s.name !== name)]);
export const deleteNamed = (home: HomeId, name: string) => write(savedKey(home), savedDesigns(home).filter((s) => s.name !== name));

export function shareUrl(design: Design) {
  const url = new URL(location.href);
  url.hash = `design=${encodeDesign(design)}`;
  return url.href;
}
/** Reads a shared design, then clears the address so a reload shows your own later edits. */
export function designFromUrl(home: HomeId) {
  const m = /^#design=(.+)$/.exec(location.hash);
  if (!m) return null;
  history.replaceState(null, '', location.pathname + location.search);
  const design = decodeDesign(m[1]!, home);
  if (design) {
    // opening someone's link must not lose what you were working on
    const mine = read(currentKey(home));
    if (mine && encodeDesign(cleanDesign(mine, home)) !== encodeDesign(design)) saveNamed('Before opening a link', cleanDesign(mine, home));
    saveCurrent(design);
  }
  return design;
}
