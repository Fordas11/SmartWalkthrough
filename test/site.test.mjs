import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { buildTimeline, centreOf, locate } from '../site/timeline.js';

const media = new URL('../site/media/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', media), 'utf8'));

test('every picture the scroll page lists is there', () => {
  for (const s of manifest.stills) assert.ok(existsSync(new URL(s, media)), s);
  manifest.frames.forEach((n, c) => assert.equal(readdirSync(new URL(`clip${c}/`, media)).length, n, `clip${c}`));
});

test('the walk runs from the first still to the last without gaps', () => {
  const t = buildTimeline(7, 5);
  assert.equal(t.segments[0].from, 0);
  t.segments.slice(1).forEach((s, i) => assert.equal(s.from, t.segments[i].to));
  assert.deepEqual(t.segments.map((s) => s.type[0]).join(''), 'scscscscscsfs');
  assert.equal(locate(t, -1).i, 0);
  assert.deepEqual([locate(t, 999).type, locate(t, 999).i, locate(t, 999).p], ['still', 6, 1]);
  for (let i = 0; i < 7; i++) assert.deepEqual([locate(t, centreOf(t, i)).type, locate(t, centreOf(t, i)).i], ['still', i]);
});
