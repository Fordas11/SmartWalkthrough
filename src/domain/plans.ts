/*
 * Floor plans for one wing of the pinwheel tower, in metres.
 * u runs from the lift core (0) to the tip of the wing (12), v across it (0..10).
 * The notch u < 3, v > 5 is the core. Outside walls: v = 0, u = 12, and v = 10 for u > 8.
 * Room: [name, kind, outline, label position]. Door: [x, y, wall 'h'|'v', width, swing side ±1].
 * Window: [x1, y1, x2, y2]. Item: [type, x, y, width, depth].
 * The floor plan sheet and the 3D walkthrough are both built from this data.
 */
export type Pt = [number, number];
export type RoomKind = 'bed' | 'live' | 'wet' | 'hall' | 'out' | 'core';
/** The last value, on the shared lower-floor plan, says which of the two homes the room belongs to. */
export type PlanRoom = [name: string, kind: RoomKind, outline: Pt[], label: Pt, own?: 'a' | 'b'];
export type PlanDoor = [x: number, y: number, wall: 'h' | 'v', width: number, side: number];
export type PlanWindow = [x1: number, y1: number, x2: number, y2: number];
export type PlanItemType = 'bed' | 'desk' | 'wardrobe' | 'bath' | 'basin' | 'wc' | 'washer' | 'kitchen' | 'table' | 'sofa' | 'coffee' | 'island';
export type PlanItem = [type: PlanItemType, x: number, y: number, width: number, depth: number];
export interface Plan {
  title: string;
  rooms: PlanRoom[];
  doors: PlanDoor[];
  windows: PlanWindow[];
  items: PlanItem[];
  notes: string[];
  own?: 'a' | 'b';
}

const box = (x1: number, y1: number, x2: number, y2: number): Pt[] => [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
const poly = (s: string): Pt[] => s.split(' ').map((p) => p.split(',').map(Number) as Pt);

/** A family home: three bedrooms along the quiet long side, living in the far corner. */
const river: Plan = {
  title: 'Three bedrooms, corner living', rooms: [
    ['Bedroom 3', 'bed', box(0, 0, 3.2, 3.8), [1.7, 2.5]],
    ['Bedroom 2', 'bed', box(3.2, 0, 7, 3.8), [5.1, 2.9]],
    ['Main bedroom', 'bed', box(7, 0, 12, 4.2), [10.4, 2]],
    ['Hall', 'hall', poly('0,3.8 7,3.8 7,4.2 8.2,4.2 8.2,5.2 4.8,5.2 4.8,10 3,10 3,5 0,5'), [3.9, 8]],
    ['Bathroom', 'wet', box(4.8, 5.2, 7, 7.8), [5.65, 6.3]],
    ['Laundry, WC', 'wet', box(4.8, 7.8, 7, 10), [5.9, 8.9]],
    ['Living, kitchen', 'live', poly('8.2,4.2 12,4.2 12,10 7,10 7,5.2 8.2,5.2'), [10.1, 8.2]],
  ],
  doors: [[3, 6.3, 'v', 1, 1], [1.8, 3.8, 'h', .9, -1], [3.7, 3.8, 'h', .9, -1], [7.1, 4.2, 'h', .9, -1], [4.8, 5.5, 'v', .8, 1], [4.8, 8.3, 'v', .8, 1], [8.2, 4.25, 'v', .9, 1]],
  windows: [[.6, 0, 2.6, 0], [3.9, 0, 6.3, 0], [7.8, 0, 11.2, 0], [12, .8, 12, 3.4], [12, 4.9, 12, 9.4], [8.5, 10, 11.5, 10]],
  items: [['bed', .15, .15, .95, 2], ['desk', 1.5, .15, 1.4, .6], ['bed', 3.35, .7, 2.05, 1.6], ['wardrobe', 6.3, .2, .6, 2.3], ['bed', 7.15, .9, 2.1, 1.8], ['wardrobe', 9, 3.5, 2.8, .6], ['wardrobe', 3.1, 8.4, .6, 1.5], ['wardrobe', .1, 3.9, .6, 1],
    ['bath', 6.15, 5.35, .75, 1.7], ['basin', 5, 7.25, .6, .45], ['wc', 6.3, 7.1, .45, .6], ['wc', 6.35, 8, .45, .65], ['washer', 6.25, 9.25, .65, .65], ['basin', 5.1, 9.45, .55, .4],
    ['kitchen', 7.1, 5.4, .62, 4.4], ['table', 8.9, 5.6, 1.8, .9], ['sofa', 9.2, 8.95, 2.5, .9], ['coffee', 9.9, 8.05, 1.1, .6]],
  notes: ['Bedrooms sit in a row away from the lift, so the hall stays short and quiet.', 'The living room takes the corner, with windows on two sides.', 'Both wet rooms back onto the core, where the pipes already run.'],
};

/** Two people who work at home. */
const park: Plan = {
  title: 'One bedroom and a study, open living', rooms: [
    ['Study, guests', 'bed', box(0, 0, 3.2, 3.8), [1.6, 2.6]],
    ['Bedroom', 'bed', box(3.2, 0, 7.2, 4.2), [5.4, 3.3]],
    ['Hall', 'hall', poly('0,3.8 3.2,3.8 3.2,4.2 7.2,4.2 7.2,5.2 4.8,5.2 4.8,10 3,10 3,5 0,5'), [3.9, 8]],
    ['Bathroom', 'wet', box(4.8, 5.2, 7.2, 8), [5.9, 6.7]],
    ['Storage', 'hall', box(4.8, 8, 7.2, 10), [6, 9]],
    ['Living, dining, kitchen', 'live', box(7.2, 0, 12, 10), [9.7, 4.8]],
  ],
  doors: [[3, 6.3, 'v', 1, 1], [1.9, 3.8, 'h', .9, -1], [3.7, 4.2, 'h', .9, -1], [4.8, 5.6, 'v', .8, 1], [4.8, 8.5, 'v', .8, 1], [7.2, 4.25, 'v', .9, 1]],
  windows: [[.6, 0, 2.6, 0], [4, 0, 6.4, 0], [7.8, 0, 11.4, 0], [12, .6, 12, 9.4], [8.4, 10, 11.6, 10]],
  items: [['desk', 1.4, .15, 1.6, .7], ['bed', .15, .15, .9, 2], ['bed', 3.35, .9, 2.05, 1.6], ['wardrobe', 6.5, .2, .6, 3], ['wardrobe', 6.5, 8.15, .6, 1.7], ['wardrobe', 3.1, 8.4, .6, 1.5],
    ['bath', 6.35, 5.35, .75, 1.7], ['basin', 5.2, 7.45, .6, .45], ['wc', 6.45, 7.3, .45, .6],
    ['sofa', 8.9, .8, .95, 2.6], ['coffee', 10.2, 1.6, .6, 1.1], ['table', 10, 6.4, .9, 2], ['kitchen', 7.3, 5.6, .62, 4.2], ['island', 8.6, 6.4, .7, 2]],
  notes: ['One large room runs the full width of the wing, lit from three sides.', 'The study closes off for calls or for a guest.', 'A storage room by the door takes coats, bikes and the vacuum.'],
};

/** A couple with one child: the main bedroom is a private suite. */
const town: Plan = {
  title: 'Two bedrooms, main suite', rooms: [
    ['Bedroom 2', 'bed', box(0, 0, 3.2, 3.8), [1.7, 2.6]],
    ['Living, dining, kitchen', 'live', poly('3.2,0 12,0 12,6 7,6 7,4.2 3.2,4.2'), [8.3, 3]],
    ['Hall', 'hall', poly('0,3.8 3.2,3.8 3.2,4.2 7,4.2 7,5.2 4.8,5.2 4.8,7.8 3,7.8 3,5 0,5'), [3.9, 5.9]],
    ['Dressing', 'hall', box(4.8, 5.2, 7, 7.4), [5.9, 6.4]],
    ['Shower, WC', 'wet', box(3, 7.8, 4.8, 10), [3.9, 8.9]],
    ['En suite', 'wet', box(4.8, 7.4, 7, 10), [5.7, 8.6]],
    ['Main bedroom', 'bed', box(7, 6, 12, 10), [10.6, 8]],
  ],
  doors: [[3, 6.2, 'v', 1, 1], [1.9, 3.8, 'h', .9, -1], [5.2, 4.2, 'h', 1.4, 0], [5.1, 5.2, 'h', .9, 1], [7, 6.2, 'v', .9, 1], [5, 7.4, 'h', .8, 1], [3.3, 7.8, 'h', .8, 1]],
  windows: [[.6, 0, 2.6, 0], [3.9, 0, 6.4, 0], [7.6, 0, 11.4, 0], [12, .6, 12, 5.4], [12, 6.6, 12, 9.4], [8.4, 10, 11.6, 10]],
  items: [['bed', .15, .15, .95, 2], ['desk', 1.5, .15, 1.4, .6], ['wardrobe', .1, 3.9, .6, 1],
    ['kitchen', 3.35, .1, 3.3, .62], ['table', 4.3, 1.9, 1.8, .9], ['sofa', 7.7, 4.8, 2.6, .9], ['coffee', 8.4, 3.8, 1.1, .6],
    ['bed', 8.3, 6.12, 1.8, 2.1], ['wardrobe', 4.9, 5.75, .5, .95], ['bath', 5.9, 7.55, .95, 1.1], ['basin', 6.2, 9.45, .65, .45], ['wc', 4.95, 9.3, .45, .6], ['wc', 3.15, 9.3, .45, .6], ['bath', 3.9, 8.9, .8, 1]],
  notes: ['The main bedroom sits at the far end, reached through its own dressing room.', 'Cooking, eating and sitting share one corner with the longest views.', 'The second bedroom is at the other end, so both rooms get privacy.'],
};

/** For cooks who want to shut the kitchen door. */
const back: Plan = {
  title: 'Two bedrooms, separate kitchen', rooms: [
    ['Bedroom 2', 'bed', box(0, 0, 3.2, 3.8), [1.7, 2.6]],
    ['Kitchen, dining', 'live', box(3.2, 0, 6.8, 4.2), [5, 3.4]],
    ['Living room', 'live', poly('6.8,0 12,0 12,5.4 8,5.4 8,4.2 6.8,4.2'), [9.4, 2.7]],
    ['Hall', 'hall', poly('0,3.8 3.2,3.8 3.2,4.2 8,4.2 8,5.4 4.8,5.4 4.8,10 3,10 3,5 0,5'), [3.9, 8]],
    ['Bathroom', 'wet', box(4.8, 5.4, 6.8, 8.2), [5.6, 6.6]],
    ['Laundry, WC', 'wet', box(4.8, 8.2, 6.8, 10), [5.7, 9]],
    ['Main bedroom', 'bed', box(6.8, 5.4, 12, 10), [10.5, 7.8]],
  ],
  doors: [[3, 6.3, 'v', 1, 1], [1.9, 3.8, 'h', .9, -1], [3.7, 4.2, 'h', .9, -1], [6.8, 1.6, 'v', 1.4, 0], [8, 4.35, 'v', .9, -1], [6.9, 5.4, 'h', .9, 1], [4.8, 5.8, 'v', .8, 1], [4.8, 8.6, 'v', .8, 1]],
  windows: [[.6, 0, 2.6, 0], [3.8, 0, 6.2, 0], [7.6, 0, 11.4, 0], [12, .6, 12, 4.8], [12, 6.2, 12, 9.4], [8.4, 10, 11.6, 10]],
  items: [['bed', .15, .15, .95, 2], ['desk', 1.5, .15, 1.4, .6], ['wardrobe', .1, 3.9, .6, 1], ['wardrobe', 3.1, 8.4, .6, 1.5],
    ['kitchen', 3.3, .1, .62, 3.2], ['table', 4.9, 1.3, .9, 1.5], ['sofa', 7.3, .5, .95, 2.6], ['coffee', 8.6, 1.3, .6, 1.1],
    ['bath', 5.95, 5.55, .75, 1.7], ['basin', 5.1, 7.65, .6, .45], ['wc', 6.2, 7.5, .45, .6], ['washer', 6.05, 9.25, .65, .65], ['wc', 6.2, 8.35, .45, .6],
    ['bed', 6.92, 6.9, 2.1, 1.8], ['wardrobe', 8.2, 5.5, 3.2, .6]],
  notes: ['The kitchen has its own window and a door, so smells stay out of the living room.', 'A wide sliding door opens it to the living room for guests.', 'The main bedroom is a full corner room on the far side of the hall.'],
};

/** Lower floors: each wing splits into two smaller homes. */
const small: Omit<Plan, 'title' | 'notes'> = {
  rooms: [
    ['Studio', 'live', poly('0,0 5.2,0 5.2,5 2.2,5 2.2,2.6 0,2.6'), [3.2, 3.4], 'a'],
    ['Bathroom', 'wet', box(0, 2.6, 2.2, 5), [1.1, 3.6], 'a'],
    ['Hall', 'hall', box(3, 5, 5.2, 7.8), [4.1, 6.4], 'a'],
    ['Shared landing', 'core', box(3, 7.8, 5.2, 10), [4.1, 8.9]],
    ['Bedroom', 'bed', box(5.2, 0, 8.6, 4.2), [6.9, 3.3], 'b'],
    ['Living, kitchen', 'live', poly('8.6,0 12,0 12,10 8,10 8,4.2 8.6,4.2'), [10.3, 4.6], 'b'],
    ['Bathroom', 'wet', box(5.2, 4.2, 6.8, 7.4), [6, 5.9], 'b'],
    ['Hall', 'hall', poly('6.8,4.2 8,4.2 8,10 5.2,10 5.2,7.4 6.8,7.4'), [6.8, 8.4], 'b'],
  ],
  doors: [[3.7, 7.8, 'h', .9, -1], [3.4, 5, 'h', 1.4, 0], [2.2, 3, 'v', .8, -1], [5.2, 8.4, 'v', 1, 1], [7, 4.2, 'h', .9, -1], [6.8, 4.9, 'v', .8, -1], [8, 7, 'v', 1.2, 0]],
  windows: [[.6, 0, 4.4, 0], [5.8, 0, 8, 0], [9, 0, 11.4, 0], [12, .6, 12, 9.4], [8.4, 10, 11.6, 10]],
  items: [['bed', .15, .3, 2, 1.6], ['table', 2.9, .3, .8, .8], ['kitchen', 4.5, 1.2, .6, 3.6], ['wardrobe', 3.1, 5.1, .6, 2],
    ['bath', 1.3, 4.05, .8, .85], ['wc', .1, 4.3, .6, .5], ['basin', .1, 2.75, .45, .6],
    ['bed', 5.35, .9, 2.05, 1.6], ['wardrobe', 7.95, .2, .55, 3], ['bath', 5.3, 4.35, .7, 1.5], ['basin', 5.3, 6.2, .45, .6], ['wc', 5.3, 6.9, .6, .45],
    ['kitchen', 11.3, 6.2, .6, 3.4], ['table', 9.2, 7, 1.2, .9], ['sofa', 9.2, .6, .95, 2.6], ['coffee', 10.6, 1.4, .6, 1.1], ['wardrobe', 5.3, 9.3, 1.5, .6]],
};
const studio: Plan = { ...small, title: 'Studio', own: 'a', notes: ['One window wall nearly four metres wide, so the single room still feels open.', 'The bathroom and wardrobes sit at the back, away from daylight.', 'The bed tucks into the corner behind the entry view.'] };
const couple: Plan = { ...small, title: 'One bedroom, corner living', own: 'b', notes: ['It gets the tip of the wing, with windows on three sides.', 'The bedroom has its own wall and door, away from the kitchen.', 'A full hall with built-in storage keeps the living room clear.'] };

/** Top floors: fewer rooms, more space and a roofed balcony at the tip. */
const top: Plan = {
  title: 'Penthouse with a loggia', rooms: [
    ['Study, guests', 'bed', box(0, 0, 3.2, 3.8), [1.6, 2.6]],
    ['Main bedroom', 'bed', box(3.2, 0, 6.8, 4.2), [5.2, 3.4]],
    ['Hall', 'hall', poly('0,3.8 3.2,3.8 3.2,4.2 6.8,4.2 6.8,5.2 4.8,5.2 4.8,10 3,10 3,5 0,5'), [3.9, 8]],
    ['Dressing', 'hall', box(4.8, 5.2, 6.8, 7.4), [5.7, 6.4]],
    ['En suite', 'wet', box(4.8, 7.4, 6.8, 10), [5.7, 8.5]],
    ['Living, dining, kitchen', 'live', box(6.8, 0, 10.4, 10), [8.6, 4.8]],
    ['Loggia', 'out', box(10.4, 0, 12, 10), [11.2, 5]],
  ],
  doors: [[3, 6.3, 'v', 1, 1], [1.9, 3.8, 'h', .9, -1], [3.6, 4.2, 'h', .9, -1], [5.2, 5.2, 'h', .9, 1], [5.2, 7.4, 'h', .9, 1], [6.8, 4.25, 'v', .9, 1], [10.4, 2.5, 'v', 3, 0]],
  windows: [[.6, 0, 2.6, 0], [3.7, 0, 6.2, 0], [7.2, 0, 10, 0], [10.4, .3, 10.4, 9.7], [8.4, 10, 10.2, 10]],
  items: [['desk', 1.4, .15, 1.6, .7], ['bed', .15, .15, .9, 2], ['bed', 3.35, .9, 2.05, 1.6], ['wardrobe', 6.1, .2, .6, 3.2], ['wardrobe', 4.9, 5.75, .5, .95], ['wardrobe', 3.1, 8.4, .6, 1.5],
    ['bath', 5.95, 7.55, .75, 1.7], ['basin', 4.95, 9.45, .7, .45], ['wc', 6.2, 9.3, .45, .6],
    ['sofa', 7.3, .6, .95, 2.8], ['coffee', 8.7, 1.4, .7, 1.2], ['table', 8.3, 4.6, 1, 2.4], ['kitchen', 6.9, 6, .62, 3.8], ['island', 8.3, 7.6, .9, 2], ['table', 10.8, 1.2, .8, .8]],
  notes: ['The whole tip becomes a loggia, a sheltered balcony the length of the wing.', 'The living room opens to it through a three metre sliding door.', 'The main bedroom has a walk-through dressing room and its own bathroom.'],
};

export const PLANS = { river, park, town, back, studio, couple, top };
export type HomeId = keyof typeof PLANS;

/** Area of a room outline in square metres. */
export const areaOf = (p: Pt[]) => Math.abs(p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]!; return s + x * b - a * y; }, 0)) / 2;
/** Indoor area of one home, measured to wall centres. */
export const homeArea = (plan: Plan) => plan.rooms.filter((r) => r[1] !== 'out' && r[1] !== 'core' && (!plan.own || r[4] === plan.own)).reduce((s, r) => s + areaOf(r[2]), 0);
