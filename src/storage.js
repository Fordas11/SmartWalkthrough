import { cleanDesign, decodeDesign, defaultDesign, encodeDesign } from './design.js';

const CURRENT = 'sw.current.v1';
const SAVED = 'sw.saved.v1';

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
/** false when the browser refuses to store (private mode, storage full). */
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

export const loadCurrent = () => { const d = read(CURRENT); return d ? cleanDesign(d) : defaultDesign(); };
export const saveCurrent = (design) => write(CURRENT, design);

/** Named designs kept in this browser: [{ name, design }], newest first. */
export function savedDesigns() {
  const list = read(SAVED);
  return Array.isArray(list) ? list.filter((s) => typeof s?.name === 'string') : [];
}
export const saveNamed = (name, design) => write(SAVED, [{ name, design }, ...savedDesigns().filter((s) => s.name !== name)]);
export const deleteNamed = (name) => write(SAVED, savedDesigns().filter((s) => s.name !== name));

export function shareUrl(design) {
  const url = new URL(location.href);
  url.hash = `design=${encodeDesign(design)}`;
  return url.href;
}
/** Reads a shared design, then clears the address so a reload shows your own later edits. */
export function designFromUrl() {
  const m = /^#design=(.+)$/.exec(location.hash);
  if (!m) return null;
  history.replaceState(null, '', location.pathname + location.search);
  const design = decodeDesign(m[1]);
  if (design) {
    // opening someone's link must not lose what you were working on
    const mine = read(CURRENT);
    if (mine && encodeDesign(cleanDesign(mine)) !== encodeDesign(design)) saveNamed('Before opening a link', cleanDesign(mine));
    saveCurrent(design);
  }
  return design;
}
