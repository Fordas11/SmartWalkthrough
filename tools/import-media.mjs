// Puts finished pictures and clips into the scroll page. Needs ffmpeg on the PATH.
// Usage: npm run site:media -- <folder>
// The folder may hold any of: still0 … still6 (.png .jpg .webp) and clip0 … clip4 (.mp4 .mov .webm).
// Anything that is not there keeps its current stand-in.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FRAMES = 60; // per clip
const from = process.argv[2];
if (!from) {
  console.error('Usage: npm run site:media -- <folder with still0…6 and clip0…4>');
  process.exit(1);
}
const media = fileURLToPath(new URL('../site/media/', import.meta.url));
const manifestPath = join(media, 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const files = readdirSync(from);
const find = (name, types) => files.find((f) => new RegExp(`^${name}\\.(${types})$`, 'i').test(f));
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
const cover = (w, h) => `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`;

manifest.stills.forEach((name, i) => {
  const file = find(`still${i}`, 'png|jpe?g|webp');
  if (!file) return;
  ffmpeg('-i', join(from, file), '-vf', cover(1920, 1080), '-frames:v', '1', '-q:v', '3', join(media, name));
  console.log(`still ${i}: ${file}`);
});

manifest.frames.forEach((_, c) => {
  const file = find(`clip${c}`, 'mp4|mov|webm');
  if (!file) return;
  const input = join(from, file);
  const total = Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', input], { encoding: 'utf8' }).match(/\d+/)[0]);
  const count = Math.min(FRAMES, total);
  // evenly spaced frames, always including the first and the very last one
  const pick = count < 2 ? '1' : `eq(n,0)+gt(floor(n*${count - 1}/${total - 1}),floor((n-1)*${count - 1}/${total - 1}))`;
  const next = join(media, `clip${c}.new`), dir = join(media, `clip${c}`);
  rmSync(next, { recursive: true, force: true });
  mkdirSync(next);
  ffmpeg('-i', input, '-vf', `select='${pick}',${cover(1280, 720)}`, '-fps_mode', 'passthrough', '-an', '-c:v', 'libwebp', '-quality', '72', '-start_number', '0', join(next, '%03d.webp'));
  rmSync(dir, { recursive: true, force: true });
  renameSync(next, dir);
  manifest.frames[c] = readdirSync(dir).length;
  console.log(`clip ${c}: ${file}, ${manifest.frames[c]} of ${total} frames`);
});
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
