import assert from 'node:assert/strict';
import { test } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { buildTimeline, centreOf, locate } from '../src/landing/timeline.ts';
import { ROOMS } from '../src/domain/rooms.ts';
import { PLANS, type HomeId } from '../src/domain/plans.ts';

const media = new URL('../public/media/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', media), 'utf8'));

test('every picture and clip the walk can ask for is there', () => {
  for (const s of ['0-riverbank.jpg', '1-tower.jpg', '2-entrance.jpg', '6-evening.jpg']) assert.ok(existsSync(new URL(s, media)), s);
  for (const room of manifest.rooms) {
    const [home, k] = room.split('-');
    assert.ok(ROOMS[home as HomeId], room);
    assert.ok(existsSync(new URL(`homes/${home}/${k}.jpg`, media)), room);
  }
  for (const [dir, n] of Object.entries<number>(manifest.frames)) assert.equal(readdirSync(new URL(`${dir}/`, media)).length, n, dir);
});

test('the rooms the walk visits are in the floor plan of that home', () => {
  assert.deepEqual(Object.keys(ROOMS).sort(), Object.keys(PLANS).sort());
  for (const [home, names] of Object.entries(ROOMS)) {
    const plan = PLANS[home as HomeId];
    for (const name of names) assert.ok(plan.rooms.some((r) => r[0] === name && (!plan.own || r[4] === plan.own)), `${home}: ${name}`);
  }
});

test('the walk runs from the first still to the last without gaps', () => {
  const t = buildTimeline(['join', 'join', undefined, 'own', 'own', undefined]);
  assert.equal(t.segments[0].from, 0);
  t.segments.slice(1).forEach((s, i) => assert.equal(s.from, t.segments[i].to));
  assert.equal(t.segments.map((s) => s.type[0]).join(''), 'scscsfscfscfs');
  assert.equal(locate(t, -1).i, 0);
  assert.deepEqual([locate(t, 999).type, locate(t, 999).i, locate(t, 999).p], ['still', 5, 1]);
  for (let i = 0; i < 6; i++) assert.deepEqual([locate(t, centreOf(t, i)).type, locate(t, centreOf(t, i)).i], ['still', i]);
});
