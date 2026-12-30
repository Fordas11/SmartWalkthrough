import * as THREE from 'three';
import { deleteNamed, savedDesigns, saveNamed, shareUrl } from '../app/storage.ts';
import { arrangeRoom, arrangementsFor } from '../domain/arrange.ts';
import { FLOORS, FURNITURE, WALL_COLORS, WALL_FINISHES, byId, furnitureType, paletteOf, type Choice, type Color, type FurnitureType } from '../domain/catalog.ts';
import { MAX_ITEMS, cleanDesign, colorFor, dragTo, findSpot, floorOf, footprint, isFree, wallOf, type DesignStore, type Item, type WallLook } from '../domain/design.ts';
import { HEIGHT, roomAt, type Room, type Space } from '../domain/space.ts';
import type { Building } from '../engine/building.ts';
import { renderThumbnails } from '../engine/furniture.ts';
import { surface } from '../engine/textures.ts';

const TABS = [['walls', 'Walls'], ['floor', 'Floor'], ['furniture', 'Furniture'], ['layout', 'Layouts']] as const;
type Tab = (typeof TABS)[number][0];
/** How much a wall or floor choice covers. */
type Scope = 'one' | 'room' | 'home';
export type Selection = { kind: 'wall' | 'floor' | 'item'; id: string; point?: THREE.Vector3 };

type Child = Node | string | null;
/** Tiny DOM helper: el('button', { class: 'x', onclick }, 'text', child, …). Text is never parsed as HTML. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Child[]) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'style') Object.assign(n.style, v as object);
    else n.setAttribute(k, v === true ? '' : String(v));
  }
  n.append(...children.filter((c) => c != null));
  return n;
}
const chip = (key: string, label: string, on: boolean, onclick: () => void) =>
  el('button', { type: 'button', 'data-key': key, class: on ? 'on' : null, 'aria-pressed': String(on), onclick }, label);

interface EditorDeps {
  store: DesignStore; space: Space; building: Building; camera: THREE.PerspectiveCamera;
  stage: HTMLElement; scene: THREE.Scene; onToggle: (open: boolean) => void;
}
interface Drag { pointer: number; item: Item; moved: boolean; plane: THREE.Plane; dx: number; dz: number }

/** The Design panel, plus selecting and dragging directly in the 3D view. */
export class Editor {
  private store: DesignStore; private space: Space; private building: Building;
  private camera: THREE.PerspectiveCamera; private stage: HTMLElement; private onToggle: (open: boolean) => void;
  panel = document.querySelector<HTMLElement>('#editor')!;
  isOpen = false;
  private tab: Tab = 'walls';
  private sel: Selection | null = null;
  private scope: Scope = 'room';
  private room: string;
  private message = '';
  private sayTimer = 0;
  private ray = new THREE.Raycaster();
  private drag: Drag | null = null;
  private outline: THREE.LineSegments;
  private thumbs: Record<string, string> | null = null;
  private pics: Record<string, string> = {};

  constructor({ store, space, building, camera, stage, scene, onToggle }: EditorDeps) {
    this.store = store; this.space = space; this.building = building;
    this.camera = camera; this.stage = stage; this.onToggle = onToggle;
    this.room = space.rooms.find((r) => r.kind === 'live')?.id ?? space.rooms[0]!.id;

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
    // start in the room you are standing in
    const here = roomAt(this.space, this.camera.position.x, this.camera.position.z);
    if (here && this.camera.position.y < HEIGHT) this.room = here.id;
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

  select(sel: Selection | null) {
    this.sel = sel;
    if (sel?.kind === 'wall') { this.tab = 'walls'; this.scope = 'one'; this.room = sel.id.split('.')[0]!; }
    if (sel?.kind === 'floor') { this.tab = 'floor'; this.room = sel.id; if (this.scope === 'one') this.scope = 'room'; }
    if (sel?.kind === 'item') {
      this.tab = 'furniture';
      const item = this.store.item(sel.id)!;
      this.room = roomAt(this.space, item.x, item.z)?.id ?? this.room;
    }
    this.render();
    if (sel) this.panel.querySelector('.body')!.scrollTop = 0;
  }

  /* ---------------------------------------------------------------- changes */
  private _faces() {
    if (this.scope === 'one' && this.sel?.kind === 'wall') return [this.sel.id];
    return this.space.faces.filter((f) => this.scope === 'home' || f.room === this.room).map((f) => f.id);
  }
  private _wall(prop: keyof WallLook, value: string) {
    const faces = this._faces();
    this.store.change((d) => { for (const id of faces) d.walls[id] = { ...wallOf(d, id), [prop]: value }; });
  }
  private _setFloor(floor: string) {
    const rooms = this.scope === 'home' ? this.space.rooms.map((r) => r.id) : [this.room];
    this.store.change((d) => { for (const id of rooms) d.floors[id] = floor; });
  }
  private _updateItem(id: string, patch: Partial<Item>) {
    this.store.change((d) => { Object.assign(d.items.find((i) => i.id === id)!, patch); });
  }
  addItem(type: string) {
    const { items } = this.store.design;
    if (items.length >= MAX_ITEMS) return this.say(`A home can hold up to ${MAX_ITEMS} pieces.`);
    const item: Item = { id: this.store.newId(), type, x: 0, z: 0, rot: 0, color: colorFor(type) };
    // about 1.5 m ahead of you, or the middle of the chosen room when looking in from outside
    const dir = this.camera.getWorldDirection(new THREE.Vector3());
    const eye = this.camera.position;
    let x = eye.x + dir.x * 1.5, z = eye.z + dir.z * 1.5;
    if (eye.y > HEIGHT || !roomAt(this.space, x, z)) ({ x, z } = this._room().label);
    const spot = findSpot(this.space, item, x, z, items, 4);
    if (!spot) return this.say('No free space for that. Move or remove something first.');
    this.sel = { kind: 'item', id: item.id };
    this.store.change((d) => { d.items.push({ ...item, ...spot }); });
    this.panel.querySelector('.body')!.scrollTop = 0;
  }
  swapItem(id: string, type: string) {
    const old = this.store.item(id)!;
    const colors = paletteOf(type);
    const next: Item = { ...old, type, w: undefined, d: undefined, color: byId(colors, old.color) ? old.color : colorFor(type) };
    const spot = findSpot(this.space, next, old.x, old.z, this.store.design.items, 1.5);
    if (!spot) return this.say('That piece does not fit here. Make some room first.');
    this._updateItem(id, { ...next, ...spot });
  }
  rotateItem(id: string) {
    const old = this.store.item(id)!;
    const next = { ...old, rot: (old.rot + 1) % 4 };
    const spot = findSpot(this.space, next, old.x, old.z, this.store.design.items, 1);
    if (!spot) return this.say('Not enough space to turn it here.');
    this._updateItem(id, { rot: next.rot, ...spot });
  }
  /** right / forward as seen from the camera, squared to the room, in 10 cm steps. */
  nudgeItem(id: string, right: number, forward: number) {
    const d = this.camera.getWorldDirection(new THREE.Vector3());
    const [fx, fz] = Math.abs(d.x) > Math.abs(d.z) ? [Math.sign(d.x), 0] : [0, Math.sign(d.z) || -1];
    const item = this.store.item(id)!;
    const to = { x: item.x + (fx * forward - fz * right) * 0.1, z: item.z + (fz * forward + fx * right) * 0.1 };
    if (!isFree(this.space, { ...item, ...to }, this.store.design.items)) return this.say('Something is in the way.');
    this._updateItem(id, to);
  }
  removeItem(id: string) {
    this.store.change((d) => { d.items = d.items.filter((i) => i.id !== id); });
  }

  /* ---------------------------------------------------------------- picking in the 3D view */
  private _aim(e: PointerEvent) {
    const r = this.stage.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera);
  }
  private _pick(e: PointerEvent): Selection | null {
    this._aim(e);
    const targets: THREE.Object3D[] = [...this.building.floors, ...this.building.wallMeshes, this.building.furniture.group];
    if (this.building.roofGroup.visible) targets.push(this.building.roofGroup);
    const hit = this.ray.intersectObjects(targets, true)[0];
    if (!hit) return null;
    const { face, room } = hit.object.userData as { face?: string; room?: string };
    if (face) return { kind: 'wall', id: face, point: hit.point };
    if (room) return { kind: 'floor', id: room, point: hit.point };
    for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) if (o.userData.itemId) return { kind: 'item', id: o.userData.itemId as string, point: hit.point };
    return null;
  }

  private _bindStage() {
    const { stage } = this;
    let tap: { id: number; x: number; y: number; t: number } | null = null;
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
      const item = this.store.item(hit.id)!;
      this.drag = {
        pointer: e.pointerId, item: { ...item }, moved: false,
        plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -hit.point!.y),
        dx: item.x - hit.point!.x, dz: item.z - hit.point!.z,
      };
    }, true);

    stage.addEventListener('pointermove', (e) => {
      const g = this.drag;
      if (!g || e.pointerId !== g.pointer) return;
      e.stopImmediatePropagation();
      if (!g.moved && Math.hypot(e.clientX - tap!.x, e.clientY - tap!.y) < 6) return;
      this._aim(e);
      const p = this.ray.ray.intersectPlane(g.plane, new THREE.Vector3());
      if (!p || p.distanceTo(this.camera.position) > 40) return;
      g.moved = true;
      Object.assign(g.item, dragTo(this.space, g.item, p.x + g.dx, p.z + g.dz, this.store.design.items));
      this.building.furniture.object(g.item.id)!.position.set(g.item.x, 0, g.item.z);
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
  private _cancelDrag() {
    if (!this.drag) return;
    this.drag = null;
    this.building.furniture.sync(this.store.design.items);
    this._outline();
  }

  private _outline(moving?: Item) {
    const o = this.outline, s = this.sel;
    o.visible = !!s;
    if (!s) return;
    let b: number[]; // x0 x1 y0 y1 z0 z1
    if (s.kind === 'item') {
      const item = moving ?? this.store.item(s.id)!;
      const f = footprint(item), t = furnitureType(item.type);
      b = [f.x0, f.x1, t.layer === 'ceiling' ? 2.95 - t.h : 0, t.layer === 'ceiling' ? 2.95 : t.h, f.z0, f.z1];
    } else if (s.kind === 'floor') {
      const all = this.space.rooms.find((r) => r.id === s.id)!.polygon;
      const xs = all.map((p) => p.x), zs = all.map((p) => p.z);
      b = [Math.min(...xs), Math.max(...xs), 0, 0.01, Math.min(...zs), Math.max(...zs)];
    } else {
      const f = this.space.faces.find((e) => e.id === s.id)!;
      b = f.axis === 'x' ? [f.from, f.to, 0, HEIGHT, f.at - 0.01, f.at + 0.01] : [f.at - 0.01, f.at + 0.01, 0, HEIGHT, f.from, f.to];
    }
    o.position.set((b[0]! + b[1]!) / 2, (b[2]! + b[3]!) / 2, (b[4]! + b[5]!) / 2);
    o.scale.set(b[1]! - b[0]!, b[3]! - b[2]!, b[5]! - b[4]!);
  }

  private _room(): Room { return this.space.rooms.find((r) => r.id === this.room)!; }
  /** Buttons to pick the room being worked on. */
  private _rooms(rooms: Room[]) {
    return el('div', { class: 'chips' }, ...rooms.map((r) => chip(`r-${r.id}`, r.name, r.id === this.room, () => { this.room = r.id; this.sel = null; if (this.scope !== 'room') this.scope = 'room'; this.render(); })));
  }

  /* ---------------------------------------------------------------- panel */
  say(text: string) {
    this.message = text;
    this.render();
    clearTimeout(this.sayTimer);
    this.sayTimer = window.setTimeout(() => { this.message = ''; const m = this.panel.querySelector('.say'); if (m) m.textContent = ''; }, 5000);
  }

  render() {
    const { store } = this;
    const scroll = this.panel.querySelector('.body')?.scrollTop ?? 0;
    const focus = this.panel.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : null;
    const btn = (key: string, label: string, onclick: () => void, extra = {}) => el('button', { type: 'button', 'data-key': key, onclick, ...extra }, label);
    this.panel.replaceChildren(
      el('div', { class: 'head' },
        el('strong', {}, 'Design'),
        btn('undo', 'Undo', () => store.undo(), { disabled: !store.past.length }),
        btn('redo', 'Redo', () => store.redo(), { disabled: !store.future.length }),
        btn('close', '✕', () => this.close(), { 'aria-label': 'Close the design panel' })),
      el('div', { class: 'tabs' }, ...TABS.map(([id, name]) =>
        btn(`tab-${id}`, name, () => { this.tab = id; if (id !== 'furniture' || this.sel?.kind !== 'item') this.sel = null; if (this.scope === 'one') this.scope = 'room'; this.render(); },
          { class: this.tab === id ? 'on' : null, 'aria-pressed': String(this.tab === id) }))),
      el('div', { class: 'say', role: 'status' }, this.message || ''),
      el('div', { class: 'body' }, ...{ walls: () => this._walls(), floor: () => this._floor(), furniture: () => this._furniture(), layout: () => this._layout() }[this.tab]())
    );
    this.panel.querySelector('.body')!.scrollTop = scroll;
    if (focus) this.panel.querySelector<HTMLElement>(`[data-key="${CSS.escape(focus)}"]`)?.focus();
    this._outline();
  }

  private _swatches(prefix: string, colors: Color[], current: string | null, pick: (id: string) => void) {
    return el('div', { class: 'swatches' }, ...colors.map((c) => el('button', {
      type: 'button', 'data-key': `${prefix}-${c.id}`, class: current === c.id ? 'swatch on' : 'swatch', title: c.name,
      'aria-label': c.name, 'aria-pressed': String(current === c.id), style: { background: c.hex }, onclick: () => pick(c.id),
    })));
  }
  /** Picture + name cards. `picture` returns CSS for the thumbnail. */
  private _cards<T extends Choice>(prefix: string, list: T[], current: string | null | undefined, picture: (e: T) => object, pick: (id: string) => void) {
    return el('div', { class: 'cards' }, ...list.map((e) => el('button', {
      type: 'button', 'data-key': `${prefix}-${e.id}`, class: current === e.id ? 'card on' : 'card',
      'aria-pressed': current === undefined ? null : String(current === e.id), onclick: () => pick(e.id),
    }, el('span', { class: 'pic', style: picture(e) }), e.name)));
  }
  private _texture(id: string, tint = '#fff') {
    const cv = surface(id).canvas;
    if (cv) this.pics[id] ??= `url(${cv.toDataURL('image/jpeg', 0.7)})`;
    return { backgroundColor: tint, backgroundImage: this.pics[id] ?? 'none', backgroundSize: '90px', backgroundBlendMode: 'multiply' };
  }

  private _scopes(withOne: boolean) {
    const scopes: [Scope, string][] = [...(withOne && this.sel?.kind === 'wall' ? [['one', 'This wall'] as [Scope, string]] : []), ['room', 'This room'], ['home', 'Whole home']];
    return el('div', { class: 'chips scope' }, ...scopes.map(([id, name]) => chip(`scope-${id}`, name, this.scope === id, () => { this.scope = id; if (id !== 'one') this.sel = null; this.render(); })));
  }

  private _walls() {
    const faces = this._faces();
    const same = (prop: keyof WallLook) => {
      const all = new Set(faces.map((id) => wallOf(this.store.design, id)[prop]));
      return all.size === 1 ? [...all][0]! : null;
    };
    const color = same('color');
    const tint = byId(WALL_COLORS, color)?.hex ?? '#e8e4dc';
    return [
      this._rooms(this.space.rooms.filter((r) => r.kind !== 'out')),
      this._scopes(true),
      el('p', {}, 'Click a wall in the view to colour just that one.'),
      el('h3', {}, 'Colour', el('small', {}, byId(WALL_COLORS, color)?.name ?? 'Mixed')),
      this._swatches('wc', WALL_COLORS, color, (id) => this._wall('color', id)),
      el('h3', {}, 'Finish'),
      this._cards('wf', WALL_FINISHES, same('finish'), (f) => this._texture(f.id, tint), (id) => this._wall('finish', id)),
    ];
  }

  private _floor() {
    return [
      this._rooms(this.space.rooms),
      this._scopes(false),
      this._cards('f', FLOORS, floorOf(this.store.design, this.room), (f) => this._texture(f.id), (id) => this._setFloor(id)),
    ];
  }

  private _furniture() {
    const pic = (t: FurnitureType) => ({ backgroundImage: this.thumbs?.[t.id] ? `url(${this.thumbs[t.id]})` : 'none', backgroundSize: 'contain' });
    const item = this.sel?.kind === 'item' ? this.store.item(this.sel.id) : null;
    if (item) {
      const type = furnitureType(item.type);
      const act = (key: string, label: string, onclick: () => void, aria?: string) => el('button', { type: 'button', 'data-key': key, onclick, 'aria-label': aria }, label);
      const alike = FURNITURE.filter((f) => f.cat === type.cat && f.id !== type.id && (f.layer || '') === (type.layer || ''));
      return [
        el('h3', {}, type.name, el('small', {}, `${item.w ?? type.w} × ${item.d ?? type.d} m`)),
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

  private _layout() {
    const { design } = this.store;
    const saved = savedDesigns(design.home);
    const rooms = this.space.rooms.filter((r) => arrangementsFor(r).length);
    const room = rooms.find((r) => r.id === this.room) ?? rooms[0]!;
    this.room = room.id;
    const input = el('input', { type: 'text', maxlength: 40, placeholder: 'Name this design', 'aria-label': 'Design name', 'data-key': 'name' });
    const save = (e: Event) => {
      e.preventDefault();
      const name = input.value.trim() || `Design ${saved.length + 1}`;
      this.say(saveNamed(name, this.store.design) ? `Saved “${name}” in this browser.` : 'This browser would not store the design. Copy the link instead.');
    };
    const arrange = (id: string) => this.store.change((d) => { d.items = arrangeRoom(this.space, d, room, id); });
    return [
      this._rooms(rooms),
      el('p', {}, 'Refurnishes this room. Your wall and floor choices stay.'),
      ...[{ id: 'plan', name: 'As on the floor plan', about: 'The architect’s furniture' }, ...arrangementsFor(room)].map((a) =>
        el('button', { type: 'button', 'data-key': `l-${a.id}`, class: 'row', onclick: () => arrange(a.id) }, el('b', {}, a.name), el('small', {}, a.about))),
      el('h3', {}, 'Saved designs'),
      el('form', { class: 'save', onsubmit: save }, input, el('button', { type: 'submit', class: 'cta', 'data-key': 'save' }, 'Save')),
      ...saved.map((s, i) => el('div', { class: 'saved' },
        el('button', { type: 'button', class: 'row', 'data-key': `s-${i}`, onclick: () => { const next = cleanDesign(s.design, design.home); this.store.change((cur) => { Object.assign(cur, next); }); } }, el('b', {}, s.name)),
        el('button', { type: 'button', 'data-key': `sd-${i}`, 'aria-label': `Delete ${s.name}`, onclick: () => { deleteNamed(design.home, s.name); this.render(); } }, '✕'))),
      el('h3', {}, 'Share'),
      el('button', { type: 'button', class: 'row', 'data-key': 'share', onclick: () => this._share() }, el('b', {}, 'Copy link'), el('small', {}, 'Opens this exact design')),
    ];
  }
  private async _share() {
    const url = shareUrl(this.store.design);
    try {
      await navigator.clipboard.writeText(url);
      this.say('Link copied.');
    } catch {
      prompt('Copy this link:', url); // clipboard needs https or localhost
    }
  }
}
