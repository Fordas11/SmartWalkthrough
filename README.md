# Kaunorama analog (Smart Walkthrough)

**A portfolio piece, not a real website.** It is an independent concept modelled on [Kaunorama](https://kaunorama.lt/) in Kaunas, not affiliated with or endorsed by its developer.

Choose an apartment in a planned riverside tower, walk to it, then walk through it in 3D or AR and change its walls, floors, furniture and layouts.

Needs [Node.js](https://nodejs.org) 22.18 or newer.

```bash
npm install
npm start          # http://localhost:8000, reloads as you edit
npm run check      # type check, tests and production build (CI runs the same)
npm run preview    # serve the built site from dist/
```

## How it fits together

One set of floor plans drives everything: the plan sheet on the tower page, the 3D home, where furniture may stand and the guided tour.

```
index.html               the tower page: choose a home, scroll to walk there
walkthrough/index.html   that home in 3D and AR:  ?floor=9&wing=river&home=river

src/domain/    plain data and rules, no DOM or three.js, tested in Node
  plans.ts       floor plans in metres          home.ts     which home is on which floor and wing
  space.ts       plan → rooms, walls, openings  design.ts   one person's choices, placement, share links
  catalog.ts     colours, floors, furniture     arrange.ts  ready-made room layouts
  path.ts        walking routes                 rooms.ts    rooms shown in the scroll walk
src/engine/    three.js: building, furniture, landscape, walking, tour, motion, AR
src/editor/    the Design panel
src/landing/   the tower page: apartments.ts, ride.ts, drawing.ts, timeline.ts
src/walkthrough/  wires the 3D page together
src/app/       saving in the browser
public/media/  pictures and clips of the tower page
```

To add a home, draw it in `plans.ts` and give it a place in `home.ts`; the tests check that its furniture fits and that every room can be reached. To add a piece of furniture, describe it in `catalog.ts` and model it in `engine/furniture.ts`.

## The walkthrough

| Mode | What it does |
|---|---|
| Walk | First person. WASD + mouse, Shift to run. Touch: left thumb moves, right thumb looks. |
| Orbit | Outside view with the ceiling off. |
| Tour | Guided walk through every room. Any input takes over. |
| AR look | Desktop preview of AR: the landscape is drawn only through the windows. |
| Motion | Touch devices: the gyroscope looks around and real steps move you. Needs HTTPS. |
| Enter AR | WebXR on Android Chrome. Put the front door on the floor and walk in. Life-size, 1:4 or 1:20. |

**Design** changes one wall, a room or the whole home; floors room by room; furniture to add, move, turn, swap or remove; and a layout for each living room and bedroom. Designs are saved in the browser for each kind of home. **Copy link** keeps the design after `#`, so it is not sent to a server.

## The tower page pictures

The pictures and clips in `public/media` were made in Google Flow. The tower is modelled on Kaunorama in Kaunas, and the rooms were described from the floor plans, so they match only roughly. To replace any of them, name the files `riverbank`, `tower`, `entrance`, `evening`, `<home>-a` and `<home>-b` (for example `river-a.jpg` and `river-a.mp4`), put them in one folder and run (needs [ffmpeg](https://ffmpeg.org)):

```bash
npm run site:media -- path/to/folder
```

## Trying it on a phone

WebXR and motion sensors need a secure page. On Android, plug the phone in with USB debugging, run `adb reverse tcp:8000 tcp:8000` and open `http://localhost:8000` in Chrome. On iPhone (no WebXR, so no AR), use a temporary tunnel: `npx cloudflared tunnel --url http://localhost:8000`.

## Not built yet

Placing the building at its real location, loading a designer's own 3D model, and accounts or online saving. The floor plans are concept layouts, not construction drawings.
