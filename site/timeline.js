/**
 * The walk is a chain: still, clip, still, clip … Clip i starts on still i and ends on still i + 1.
 * A still without a clip after it fades into the next one. Lengths are in screens of scrolling.
 */
const HOLD = 0.7, CLIP = 1.3, FADE = 0.6;

export function buildTimeline(stillCount, clipCount) {
  const segments = [];
  let at = 0;
  const add = (type, i, length) => { segments.push({ type, i, from: at, to: at + length }); at += length; };
  for (let i = 0; i < stillCount; i++) {
    add('still', i, HOLD);
    if (i < stillCount - 1) add(i < clipCount ? 'clip' : 'fade', i, i < clipCount ? CLIP : FADE);
  }
  return { segments, length: at };
}

/** The part of the walk at t, and how far through it we are (0..1). */
export function locate({ segments, length }, t) {
  const x = Math.min(length, Math.max(0, t));
  const s = segments.find((e) => x <= e.to) ?? segments.at(-1);
  return { ...s, p: (x - s.from) / (s.to - s.from) };
}

/** Middle of still i: where its text is fully shown. The first and last sit at the very ends. */
export function centreOf({ segments, length }, i) {
  const s = segments.find((e) => e.type === 'still' && e.i === i);
  return s.from === 0 ? 0 : s.to === length ? length : (s.from + s.to) / 2;
}
