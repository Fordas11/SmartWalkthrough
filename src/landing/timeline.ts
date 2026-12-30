/**
 * The walk is a chain of stills, one per scene. A scene may have a clip:
 * 'join' starts on this still and ends on the next one, 'own' starts on this still and ends elsewhere,
 * so it fades into the next still. A scene without a clip fades too. Lengths are in screens of scrolling.
 */
const HOLD = 0.7, CLIP = 1.3, FADE = 0.6;

export type ClipKind = 'join' | 'own';
export interface Segment { type: 'still' | 'clip' | 'fade'; i: number; from: number; to: number }
export interface Timeline { segments: Segment[]; length: number }

export function buildTimeline(clips: (ClipKind | undefined)[]): Timeline {
  const segments: Segment[] = [];
  let at = 0;
  const add = (type: Segment['type'], i: number, length: number) => { segments.push({ type, i, from: at, to: at + length }); at += length; };
  clips.forEach((clip, i) => {
    add('still', i, HOLD);
    if (clip) add('clip', i, CLIP);
    if (clip !== 'join' && i < clips.length - 1) add('fade', i, FADE);
  });
  return { segments, length: at };
}

/** The part of the walk at t, and how far through it we are (0..1). */
export function locate({ segments, length }: Timeline, t: number) {
  const x = Math.min(length, Math.max(0, t));
  const s = segments.find((e) => x <= e.to) ?? segments.at(-1)!;
  return { ...s, p: (x - s.from) / (s.to - s.from) };
}

/** Middle of still i: where its text is fully shown. The first and last sit at the very ends. */
export function centreOf({ segments, length }: Timeline, i: number) {
  const s = segments.find((e) => e.type === 'still' && e.i === i)!;
  return s.from === 0 ? 0 : s.to === length ? length : (s.from + s.to) / 2;
}
