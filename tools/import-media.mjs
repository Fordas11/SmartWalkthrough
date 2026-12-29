// Puts finished pictures and clips into the scroll page. Needs ffmpeg on the PATH.
// Usage: npm run site:media -- <folder>
// The folder may hold pictures (.png .jpg .webp) and clips (.mp4 .mov .webm) named:
//   riverbank, tower, entrance, evening     the shared part of the walk (clips: riverbank, tower)
//   courtyard, turn                         the far side of the tower, and the flight round to it
//   <home>-a, <home>-b                      the two rooms of a home, e.g. river-a (see site/homes.js)
// Anything that is not there keeps what the page already has.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOMS } from '../site/homes.js';

const from = process.argv[2];
if (!from) {
  console.error('Usage: npm run site:media -- <folder of pictures and clips>');
  process.exit(1);
}
const media = fileURLToPath(new URL('../site/media/', import.meta.url));
const manifestPath = join(media, 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const files = readdirSync(from);
const find = (name, types) => files.find((f) => new RegExp(`^${name}\\.(${types})$`, 'i').test(f));
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
const cover = (w, h) => `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`;

// name in the folder -> [still in site/media, frame folder, frames to keep, webp quality]
const slots = {
  riverbank: ['0-riverbank.jpg', 'clip0', 60, 72],
  tower: ['1-tower.jpg', 'clip1', 60, 72],
  entrance: ['2-entrance.jpg'],
  evening: ['6-evening.jpg'],
  courtyard: ['7-courtyard.jpg'],
  turn: [null, 'turn', 72, 72],
};
for (const home of Object.keys(ROOMS)) for (const k of ['a', 'b']) slots[`${home}-${k}`] = [`homes/${home}/${k}.jpg`, `homes/${home}/${k}`, 48, 68];

for (const [name, [still, frames, keep, quality]] of Object.entries(slots)) {
  const picture = still && find(name, 'png|jpe?g|webp');
  if (picture) {
    mkdirSync(dirname(join(media, still)), { recursive: true });
    ffmpeg('-i', join(from, picture), '-vf', cover(1920, 1080), '-frames:v', '1', '-q:v', '3', join(media, still));
    console.log(`${name}: ${picture}`);
    if (name === 'courtyard') manifest.courtyard = true;
    if (still.startsWith('homes/') && !manifest.rooms.includes(name)) manifest.rooms.push(name);
  }
  const clip = frames && find(name, 'mp4|mov|webm');
  if (!clip) continue;
  const input = join(from, clip);
  const total = Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', input], { encoding: 'utf8' }).match(/\d+/)[0]);
  const count = Math.min(keep, total);
  // evenly spaced frames, always including the first and the very last one
  const pick = count < 2 ? '1' : `eq(n,0)+gt(floor(n*${count - 1}/${total - 1}),floor((n-1)*${count - 1}/${total - 1}))`;
  const dir = join(media, frames), next = `${dir}.new`;
  rmSync(next, { recursive: true, force: true });
  mkdirSync(next, { recursive: true });
  ffmpeg('-i', input, '-vf', `select='${pick}',${cover(1280, 720)}`, '-fps_mode', 'passthrough', '-an', '-c:v', 'libwebp', '-quality', String(quality), '-start_number', '0', join(next, '%03d.webp'));
  rmSync(dir, { recursive: true, force: true });
  renameSync(next, dir);
  manifest.frames[frames] = readdirSync(dir).length;
  console.log(`${name}: ${clip}, ${manifest.frames[frames]} of ${total} frames`);
}
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
