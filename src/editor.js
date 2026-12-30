import * as THREE from 'three';
import { FLOORS, FURNITURE, LAYOUTS, WALL_COLORS, WALL_FINISHES, WALLS, byId, furnitureType } from './catalog.js';
import { MAX_ITEMS, ROOM, cleanDesign, dragTo, findSpot, footprint, isFree, paletteOf } from './design.js';
import { renderThumbnails } from './furniture.js';
import { deleteNamed, savedDesigns, saveNamed, shareUrl } from './storage.js';
import { surface } from './textures.js';

const TABS = [['walls', 'Walls'], ['floor', 'Floor'], ['furniture', 'Furniture'], ['layout', 'Layouts']];

/** Tiny DOM helper: el('button', { class: 'x', onclick }, 'text', child, …). Text is never parsed as HTML. */
function el(tag, props = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'style') Object.assign(n.style, v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...children.filter((c) => c != null));
  return n;
}

/** The Design panel, plus selecting and dragging directly in the 3D view. */
export class Editor {
  constructor({ store, building, camera, stage, scene, onToggle }) {
    Object.assign(this, { store, building, camera, stage, onToggle });
    this.panel = document.querySelector('#editor');
    this.isOpen = false;
    this.tab = 'walls';
    this.sel = null; // { kind: 'wall' | 'floor' | 'item', id }
    this.wholeRoom = true;
    this.ray = new THREE.Raycaster();
    this.drag = null;

    this.outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({ color: 0x7fe3c1, depthTest: false, transparent: true })
    );
    this.outline.renderOrder = 20;
    this.outline.visible = false;
    scene.add(this.outline);

    store.subscribe(() => {
      if (this.sel?.kind === 'item' && !store.item(this.sel.id)) this.sel = null;
      if (this.isOpen) this.render();
    });
    this._bindStage();
  }

  open() {
    this.isOpen = true;
    this.panel.hidden = false;
    document.body.classList.add('editing');
    this.thumbs ??= renderThumbnails(FURNITURE);
    this.render();
    this.onToggle(true);
  }
  close() {
    if (!this.isOpen) return;
    this._cancelDrag();
    this.isOpen = false;
    this.sel = null;
    this.outline.visible = false;
    this.panel.hidden = true;
    document.body.classList.remove('editing');
    this.onToggle(false);
  }

  select(sel) {
    this.sel = sel;
    if (sel?.kind === 'wall') { this.tab = 'walls'; this.wholeRoom = false; }
    if (sel?.kind === 'floor') this.tab = 'floor';
    if (sel?.kind === 'item') this.tab = 'furniture';
    this.render();
    if (sel) this.panel.querySelector('.body').scrollTop = 0;
  }

  /* ---------------------------------------------------------------- changes */
  _wall(prop, value) {
    const one = !this.wholeRoom && this.sel?.kind === 'wall' ? this.sel.id : null;
    this.store.change((d) => {
      for (const w of WALLS) if (!one || w.id === one) d.walls[w.id][prop] = value;
    });
  }
  _updateItem(id, patch) {
    this.store.change((d) => { Object.assign(d.items.find((i) => i.id === id), patch); });
  }
  addItem(type) {
    const { items } = this.store.design;
    if (items.length >= MAX_ITEMS) return this.say(`A room can hold up to ${MAX_ITEMS} pieces.`);
    const item = { id: this.store.newId(), type, x: 0, z: 0, rot: 0, color: paletteOf(type)[0].id };
    // about 2.5 m ahead of you, or the middle of the room when looking in from outside
    const dir = this.camera.getWorldDirection(new THREE.Vector3());
    const eye = this.camera.position;
    let x = eye.x + dir.x * 2.5, z = eye.z + dir.z * 2.5;
    if (x < ROOM.x0 || x > ROOM.x1 || z < ROOM.z0 || z > ROOM.z1) { x = 0; z = -3; }
    const spot = findSpot(item, x, z, items);
    if (!spot) return this.say('No free space for that. Move or remove something first.');
    this.sel = { kind: 'item', id: item.id };
    this.store.change((d) => { d.items.push({ ...item, ...spot }); });
    this.panel.querySelector('.body').scrollTop = 0;
  }
  swapItem(id, type) {
    const { items } = this.store.design;
    const old = this.store.item(id);
    const colors = paletteOf(type);
    const next = { ...old, type, color: byId(colors, old.color) ? old.color : colors[0].id };
    const spot = findSpot(next, old.x, old.z, items, 1.5);
    if (!spot) return this.say('That piece does not fit here. Make some room first.');
    this._updateItem(id, { ...next, ...spot });
  }
  rotateItem(id) {
    const old = this.store.item(id);
    const next = { ...old, rot: (old.rot + 1) % 4 };
    const spot = findSpot(next, old.x, old.z, this.store.design.items, 1);
    if (!spot) return this.say('Not enough space to turn it here.');
    this._updateItem(id, { rot: next.rot, ...spot });
  }
  /** right / forward as seen from the camera, squared to the room, in 10 cm steps. */
  nudgeItem(id, right, forward) {
    const d = this.camera.getWorldDirection(new THREE.Vector3());
    const [fx, fz] = Math.abs(d.x) > Math.abs(d.z) ? [Math.sign(d.x), 0] : [0, Math.sign(d.z) || -1];
    const item = this.store.item(id);
    const to = { x: item.x + (fx * forward - fz * right) * 0.1, z: item.z + (fz * forward + fx * right) * 0.1 };
    if (!isFree({ ...item, ...to }, this.store.design.items)) return this.say('Something is in the way.');
    this._updateItem(id, to);
  }
  removeItem(id) {
    this.store.change((d) => { d.items = d.items.filter((i) => i.id !== id); });
  }

  /* ---------------------------------------------------------------- picking in the 3D view */
  _pick(e) {
    const r = this.stage.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    this.ray.setFromCamera(ndc, this.camera);
    const targets = [this.building.floor, ...this.building.wallMeshes, this.building.furniture.group];
    if (this.building.roofGroup.visible) targets.push(this.building.roofGroup);
    const hit = this.ray.intersectObjects(targets, true)[0];
    if (!hit) return null;
    if (hit.object === this.building.floor) return { kind: 'floor', id: 'floor', point: hit.point };
    const { wall, inner } = hit.object.userData;
    if (wall) return hit.face.materialIndex === inner ? { kind: 'wall', id: wall, point: hit.point } : null;
    for (let o = hit.object; o; o = o.parent) if (o.userData.itemId) return { kind: 'item', id: o.userData.itemId, point: hit.point };
    return null;
  }

  _bindStage() {
    const { stage } = this;
    let tap = null;
    // Capture phase: a drag that starts on the selected piece must not also turn the camera.
    stage.addEventListener('pointerdown', (e) => {
      if (!this.isOpen || e.button !== 0) return;
      if (this.drag) return e.stopImmediatePropagation();
      tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
      if (this.sel?.kind !== 'item') return;
      const hit = this._pick(e);
      if (hit?.kind !== 'item' || hit.id !== this.sel.id) return;
      e.stopImmediatePropagation();
      stage.setPointerCapture(e.pointerId);
      const item = this.store.item(hit.id);
      this.drag = {
        pointer: e.pointerId, item: { ...item }, moved: false,
        plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -hit.point.y),
        dx: item.x - hit.point.x, dz: item.z - hit.point.z,
      };
    }, true);

    stage.addEventListener('pointermove', (e) => {
      const g = this.drag;
      if (!g || e.pointerId !== g.pointer) return;
      e.stopImmediatePropagation();
      if (!g.moved && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 6) return;
      const r = stage.getBoundingClientRect();
      this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera);
      const p = this.ray.ray.intersectPlane(g.plane, new THREE.Vector3());
      if (!p || p.distanceTo(this.camera.position) > 40) return;
      g.moved = true;
      Object.assign(g.item, dragTo(g.item, p.x + g.dx, p.z + g.dz, this.store.design.items));
      this.building.furniture.object(g.item.id).position.set(g.item.x, 0, g.item.z);
      this._outline(g.item);
    }, true);

    stage.addEventListener('pointerup', (e) => {
      const g = this.drag;
      if (g && e.pointerId === g.pointer) {
        e.stopImmediatePropagation();
        this.drag = null;
        if (g.moved) this._updateItem(g.item.id, { x: g.item.x, z: g.item.z });
        return;
      }
      if (!this.isOpen || tap?.id !== e.pointerId) return;
      const still = Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 6 && e.timeStamp - tap.t < 600;
      tap = null;
      if (still) this.select(this._pick(e));
    }, true);
    stage.addEventListener('pointercancel', () => this._cancelDrag(), true);

    addEventListener('keydown', (e) => {
      if (!this.isOpen || e.target instanceof HTMLInputElement) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.code === 'KeyZ') {
        e.preventDefault();
        this._cancelDrag();
        if (e.shiftKey) this.store.redo(); else this.store.undo();
      } else if (mod) return;
      else if (e.code === 'Escape') { if (this.sel) this.select(null); else this.close(); }
      else if (this.sel?.kind === 'item' && !this.drag) {
        if (e.code === 'Delete' || e.code === 'Backspace') this.removeItem(this.sel.id);
        if (e.code === 'KeyR') this.rotateItem(this.sel.id);
      }
    });
  }
  _cancelDrag() {
    if (!this.drag) return;
    this.drag = null;
    this.building.furniture.sync(this.store.design.items);
    this._outline();
  }

  _outline(moving) {
    const o = this.outline, s = this.sel;
    o.visible = !!s;
    if (!s) return;
    let b; // x0 x1 y0 y1 z0 z1
    if (s.kind === 'item') {
      const item = moving ?? this.store.item(s.id);
      const f = footprint(item), t = furnitureType(item.type);
      b = [f.x0, f.x1, t.layer === 'ceiling' ? 2.95 - t.h : 0, t.layer === 'ceiling' ? 2.95 : t.h, f.z0, f.z1];
    } else if (s.kind === 'floor') b = [ROOM.x0, ROOM.x1, 0, 0.01, ROOM.z0, ROOM.z1];
    else {
      b = [ROOM.x0, ROOM.x1, 0, 2.95, ROOM.z0, ROOM.z1];
      if (s.id === 'left') b[1] = b[0] + 0.01;
      if (s.id === 'right') b[0] = b[1] - 0.01;
      if (s.id === 'back') b[5] = b[4] + 0.01;
      if (s.id === 'front') b[4] = b[5] - 0.01;
    }
    o.position.set((b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2);
    o.scale.set(b[1] - b[0], b[3] - b[2], b[5] - b[4]);
  }

  /* ---------------------------------------------------------------- panel */
  say(text) {
    this.message = text;
    this.render();
    clearTimeout(this._sayTimer);
    this._sayTimer = setTimeout(() => { this.message = ''; const m = this.panel.querySelector('.say'); if (m) m.textContent = ''; }, 5000);
  }

  render() {
    const { store } = this;
    const scroll = this.panel.querySelector('.body')?.scrollTop ?? 0;
    const focus = this.panel.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const btn = (key, label, onclick, extra = {}) => el('button', { type: 'button', 'data-key': key, onclick, ...extra }, label);
    this.panel.replaceChildren(
      el('div', { class: 'head' },
        el('strong', {}, 'Design'),
        btn('undo', 'Undo', () => store.undo(), { disabled: !store.past.length }),
        btn('redo', 'Redo', () => store.redo(), { disabled: !store.future.length }),
        btn('close', '✕', () => this.close(), { 'aria-label': 'Close the design panel' })),
      el('div', { class: 'tabs' }, ...TABS.map(([id, name]) =>
        btn(`tab-${id}`, name, () => { this.tab = id; if (id !== 'furniture' || this.sel?.kind !== 'item') this.sel = null; if (id === 'walls') this.wholeRoom = true; this.render(); },
          { class: this.tab === id ? 'on' : null, 'aria-pressed': String(this.tab === id) }))),
      el('div', { class: 'say', role: 'status' }, this.message || ''),
      el('div', { class: 'body' }, ...this[`_${this.tab}`]())
    );
    this.panel.querySelector('.body').scrollTop = scroll;
    if (focus) this.panel.querySelector(`[data-key="${CSS.escape(focus)}"]`)?.focus();
    this._outline();
  }

  _swatches(prefix, colors, current, pick) {
    return el('div', { class: 'swatches' }, ...colors.map((c) => el('button', {
      type: 'button', 'data-key': `${prefix}-${c.id}`, class: current === c.id ? 'swatch on' : 'swatch', title: c.name,
      'aria-label': c.name, 'aria-pressed': String(current === c.id), style: { background: c.hex }, onclick: () => pick(c.id),
    })));
  }
  /** Picture + name cards. `picture` returns CSS for the thumbnail. */
  _cards(prefix, list, current, picture, pick) {
    return el('div', { class: 'cards' }, ...list.map((e) => el('button', {
      type: 'button', 'data-key': `${prefix}-${e.id}`, class: current === e.id ? 'card on' : 'card',
      'aria-pressed': current === undefined ? null : String(current === e.id), onclick: () => pick(e.id),
    }, el('span', { class: 'pic', style: picture(e) }), e.name)));
  }
  _texture(id, tint = '#fff') {
    const cv = surface(id).canvas;
    this.pics ??= {};
    if (cv) this.pics[id] ??= `url(${cv.toDataURL('image/jpeg', 0.7)})`;
    return { backgroundColor: tint, backgroundImage: this.pics[id] ?? 'none', backgroundSize: '90px', backgroundBlendMode: 'multiply' };
  }

  _walls() {
    const one = !this.wholeRoom && this.sel?.kind === 'wall' ? this.sel.id : null;
    const walls = this.store.design.walls;
    const same = (prop) => (one ? walls[one][prop] : WALLS.every((w) => walls[w.id][prop] === walls.back[prop]) ? walls.back[prop] : null);
    const color = same('color');
    const tint = byId(WALL_COLORS, color)?.hex ?? '#e8e4dc';
    return [
      el('div', { class: 'chips' },
        el('button', { type: 'button', 'data-key': 'w-all', class: one ? null : 'on', 'aria-pressed': String(!one), onclick: () => { this.sel = null; this.wholeRoom = true; this.render(); } }, 'All walls'),
        ...WALLS.map((w) => el('button', { type: 'button', 'data-key': `w-${w.id}`, class: one === w.id ? 'on' : null, 'aria-pressed': String(one === w.id), onclick: () => this.select({ kind: 'wall', id: w.id }) }, w.name))),
      el('h3', {}, 'Colour', el('small', {}, byId(WALL_COLORS, color)?.name ?? 'Mixed')),
      this._swatches('wc', WALL_COLORS, color, (id) => this._wall('color', id)),
      el('h3', {}, 'Finish'),
      this._cards('wf', WALL_FINISHES, same('finish'), (f) => this._texture(f.id, tint), (id) => this._wall('finish', id)),
    ];
  }

  _floor() {
    return [this._cards('f', FLOORS, this.store.design.floor, (f) => this._texture(f.id), (id) => this.store.change((d) => { d.floor = id; }))];
  }

  _furniture() {
    const pic = (t) => ({ backgroundImage: this.thumbs[t.id] ? `url(${this.thumbs[t.id]})` : 'none', backgroundSize: 'contain' });
    const item = this.sel?.kind === 'item' ? this.store.item(this.sel.id) : null;
    if (item) {
      const type = furnitureType(item.type);
      const act = (key, label, onclick, aria) => el('button', { type: 'button', 'data-key': key, onclick, 'aria-label': aria }, label);
      const alike = FURNITURE.filter((f) => f.cat === type.cat && f.id !== type.id && (f.layer || '') === (type.layer || ''));
      return [
        el('h3', {}, type.name, el('small', {}, `${type.w} × ${type.d} m`)),
        this._swatches('ic', paletteOf(item.type), item.color, (color) => this._updateItem(item.id, { color })),
        el('div', { class: 'chips' },
          act('i-rot', 'Turn', () => this.rotateItem(item.id)),
          act('i-l', '←', () => this.nudgeItem(item.id, -1, 0), 'Move left'),
          act('i-f', '↑', () => this.nudgeItem(item.id, 0, 1), 'Move away'),
          act('i-b', '↓', () => this.nudgeItem(item.id, 0, -1), 'Move closer'),
          act('i-r', '→', () => this.nudgeItem(item.id, 1, 0), 'Move right'),
          act('i-del', 'Remove', () => this.removeItem(item.id))),
        ...(alike.length ? [el('h3', {}, 'Swap for'), this._cards('sw', alike, undefined, pic, (t) => this.swapItem(item.id, t))] : []),
        el('div', { class: 'chips' }, act('i-add', 'Add another piece', () => this.select(null))),
      ];
    }
    const cats = [...new Set(FURNITURE.map((f) => f.cat))];
    return cats.flatMap((c) => [el('h3', {}, c), this._cards('add', FURNITURE.filter((f) => f.cat === c), undefined, pic, (t) => this.addItem(t))]);
  }

  _layout() {
    const saved = savedDesigns();
    const input = el('input', { type: 'text', maxlength: 40, placeholder: 'Name this design', 'aria-label': 'Design name', 'data-key': 'name' });
    const save = (e) => {
      e.preventDefault();
      const name = input.value.trim() || `Design ${saved.length + 1}`;
      this.say(saveNamed(name, this.store.design) ? `Saved “${name}” in this browser.` : 'This browser would not store the design. Copy the link instead.');
    };
    return [
      el('p', {}, 'Replaces the furniture. Your wall and floor choices stay.'),
      ...LAYOUTS.map((l) => el('button', {
        type: 'button', 'data-key': `l-${l.id}`, class: this.store.design.layout === l.id ? 'row on' : 'row',
        'aria-pressed': String(this.store.design.layout === l.id), onclick: () => this.store.applyLayout(l.id),
      }, el('b', {}, l.name), el('small', {}, l.about))),
      el('h3', {}, 'Saved designs'),
      el('form', { class: 'save', onsubmit: save }, input, el('button', { type: 'submit', class: 'cta', 'data-key': 'save' }, 'Save')),
      ...saved.map((s, i) => el('div', { class: 'saved' },
        el('button', { type: 'button', class: 'row', 'data-key': `s-${i}`, onclick: () => { const d = cleanDesign(s.design); this.store.change((cur) => { Object.assign(cur, d); }); } }, el('b', {}, s.name)),
        el('button', { type: 'button', 'data-key': `sd-${i}`, 'aria-label': `Delete ${s.name}`, onclick: () => { deleteNamed(s.name); this.render(); } }, '✕'))),
      el('h3', {}, 'Share'),
      el('button', { type: 'button', class: 'row', 'data-key': 'share', onclick: () => this._share() }, el('b', {}, 'Copy link'), el('small', {}, 'Opens this exact design')),
    ];
  }
  async _share() {
    const url = shareUrl(this.store.design);
    try {
      await navigator.clipboard.writeText(url);
      this.say('Link copied.');
    } catch {
      prompt('Copy this link:', url); // clipboard needs https or localhost
    }
  }
}
