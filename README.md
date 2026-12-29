# Smart Walkthrough (prototype)

Walk through a simple AR building in the browser. three.js + WebXR, no build step.

```bash
npm install
npm start        # http://localhost:8000
npm test         # design rules, layouts, share links, routes
```

## The building
A one-room pavilion (8 × 6 m). Origin is the centre of the front door threshold; the room extends toward -z.
The back wall has a 5 × 1.9 m glass window with a landscape behind it (hills, pine forest, lake, mountains, sky).

## Design editor
Press **Design**, then tap a wall, the floor or a piece of furniture.

- **Walls:** 12 colours and 4 finishes, for one wall or all of them. **Floor:** 8 materials.
- **Furniture:** 21 pieces to add, recolour, turn (`R`), swap, drag or remove (`Delete`). Pieces snap to walls, never overlap and block walking.
- **Layouts:** Lounge, Bedroom, Dining and work. A layout replaces the furniture only.
- **Undo / redo** with the buttons or `Ctrl+Z` / `Ctrl+Shift+Z`.
- The current design and the named ones are kept in this browser. **Copy link** puts the whole design in the address after `#`, so it is not sent to the server.

A design is plain data (`src/design.js`). The choices live in `src/catalog.js`; to add a piece, describe it there and model it in `src/furniture.js`.
AR shows the current design, but editing inside AR is not possible yet.

## Modes
| Mode | What it does |
|---|---|
| Walk | First person. WASD + mouse (click to lock / drag), Shift to run. Touch: left thumb moves, right thumb looks. Walls collide. |
| Orbit | Outside view. **Cutaway** hides the roof. |
| Tour | Guided walk with captions. Any input takes over. |
| AR look | Desktop preview of the AR effect: the landscape is drawn *only through the window* over a fake camera backdrop. |
| Motion | Phone in hand (iOS/Android, touch devices only): the gyroscope controls where you look and real steps move you forward along that heading. Needs **HTTPS** for sensor permission, see below. No true position tracking, steps are estimated from accelerometer bounces. The left-thumb joystick still works. |
| Enter AR | Real WebXR immersive-AR (Android Chrome / ARCore). Aim the ring at the floor, tap to place the door threshold, then physically walk in. Scale: life-size, 1:4, 1:20 tabletop. |

## How the window "portal" works
The window opening has an invisible mask that writes `stencil = 1`. In AR mode every landscape material only renders where stencil equals 1,
so the real world shows everywhere except through the glass. See `src/building.js` (`mask`) and `src/landscape.js` (`setPortal`).

## Trying real AR on a phone
WebXR needs a secure context. Easiest: plug in an Android phone with USB debugging, then

```bash
adb reverse tcp:8000 tcp:8000
```

and open `http://localhost:8000` in Chrome on the phone (localhost counts as secure).
iOS Safari has no WebXR immersive-AR, so it only gets Walk / Orbit / Tour / AR look.

## Motion mode on an iPhone (needs HTTPS)
iOS only gives web pages motion sensors on a secure (https) page, so plain `http://<pc-ip>:8000` will not work for Motion. Use a temporary tunnel:

```bash
npm start
npx cloudflared tunnel --url http://localhost:8000
```

Open the printed `https://….trycloudflare.com` link in Safari, tap **Motion**, and allow *Motion & Orientation Access*.

## Scroll page
`/site/` is the public landing page. Visitors first choose a home by pointing at the tower (or with the floor slider and wing buttons), then scroll through a walk to that apartment:
riverbank, tower with the chosen apartment lit, entrance, two of its rooms, evening.

There is one picture of the tower for each wing (`tower` for the park side, `river`, `town`, `courtyard`) and a flight from the park side to each of the others (`turn-river`, `turn-town`, `turn-courtyard`). The floor plans are data in `site/plans.js`; `site/drawing.js` draws them, `site/apartments.js` lights the apartment on the pictures of the tower, and `site/ride.js` plays the walk. The two rooms shown for each home are listed in `site/homes.js`. The plans are concept layouts, not construction drawings.

The pictures and clips in `site/media` were made in Google Flow. The tower is modelled on Kaunorama in Kaunas, and the rooms were described to Flow from the floor plans, so they match only roughly. To replace any of them, name the files
`riverbank`, `tower`, `entrance`, `evening`, `<home>-a` and `<home>-b` (for example `river-a.jpg` and `river-a.mp4`), put them in one folder and run (needs [ffmpeg](https://ffmpeg.org)):

```bash
npm run site:media -- path/to/folder
```

## Layout
- `site/` – scroll page; `timeline.js` decides what is on screen, `ride.js` draws it
- `src/motion.js` – gyro look + step detection for phones
- `src/building.js` – walls, glass window, colliders, portal mask
- `src/landscape.js` – sky shader, terrain, lake, trees, portal switch
- `src/walk.js` – first-person controller + collision
- `src/ar.js` – WebXR session, hit-test reticle, placement
- `src/catalog.js` – colours, finishes, floors, furniture and layouts to choose from
- `src/design.js` – the design as data: placement rules, validation, undo, share links
- `src/editor.js`, `src/editor.css` – Design panel, selecting and dragging
- `src/furniture.js`, `src/textures.js` – 3D models and generated materials
- `src/storage.js` – saving in the browser, reading shared links
- `src/path.js` – walking routes around furniture (tour)
- `src/main.js` – scene, modes, tour, UI wiring

`server.mjs` only serves `index.html`, `src/` and the three.js files. Add new public folders to `isPublic`.
