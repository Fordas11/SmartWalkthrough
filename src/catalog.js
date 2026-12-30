/**
 * Everything the editor lets people choose from. Plain data, no three.js, so it can be
 * tested in Node and later be replaced by a per-project catalogue from a server.
 */
export const WALL_COLORS = [
  { id: 'white', name: 'Warm white', hex: '#f0ebe2' },
  { id: 'chalk', name: 'Chalk', hex: '#e3e4e1' },
  { id: 'sand', name: 'Sand', hex: '#d9c7a8' },
  { id: 'blush', name: 'Blush', hex: '#dcb8a8' },
  { id: 'terracotta', name: 'Terracotta', hex: '#b8684a' },
  { id: 'ochre', name: 'Ochre', hex: '#cf9f45' },
  { id: 'sage', name: 'Sage', hex: '#a3b194' },
  { id: 'forest', name: 'Forest', hex: '#3f5b48' },
  { id: 'sky', name: 'Pale blue', hex: '#a9c3d1' },
  { id: 'navy', name: 'Navy', hex: '#2d405c' },
  { id: 'plum', name: 'Plum', hex: '#6b4257' },
  { id: 'graphite', name: 'Graphite', hex: '#44484c' },
];

export const WALL_FINISHES = [
  { id: 'paint', name: 'Paint' },
  { id: 'limewash', name: 'Limewash' },
  { id: 'brick', name: 'Brick' },
  { id: 'panel', name: 'Panelling' },
];

export const FLOORS = [
  { id: 'oak', name: 'Oak planks' },
  { id: 'walnut', name: 'Walnut planks' },
  { id: 'ash', name: 'Pale ash planks' },
  { id: 'marble', name: 'Marble tile' },
  { id: 'slate', name: 'Slate tile' },
  { id: 'terrazzo', name: 'Terrazzo' },
  { id: 'concrete', name: 'Polished concrete' },
  { id: 'carpet', name: 'Wool carpet' },
];

export const PALETTES = {
  fabric: [
    { id: 'steel', name: 'Steel blue', hex: '#5d7b8a' },
    { id: 'oat', name: 'Oat', hex: '#c9b79c' },
    { id: 'cream', name: 'Cream', hex: '#e8e0d2' },
    { id: 'moss', name: 'Moss', hex: '#66734d' },
    { id: 'rust', name: 'Rust', hex: '#a9573a' },
    { id: 'mustard', name: 'Mustard', hex: '#c6973b' },
    { id: 'charcoal', name: 'Charcoal', hex: '#3b3f45' },
    { id: 'rose', name: 'Dusty rose', hex: '#b98484' },
  ],
  wood: [
    { id: 'espresso', name: 'Espresso', hex: '#4a3526' },
    { id: 'walnutwood', name: 'Walnut', hex: '#75492e' },
    { id: 'oakwood', name: 'Oak', hex: '#b98d5a' },
    { id: 'whitewood', name: 'White', hex: '#e9e7e1' },
    { id: 'black', name: 'Black', hex: '#25272a' },
  ],
  pot: [
    { id: 'clay', name: 'Clay', hex: '#b5623f' },
    { id: 'stone', name: 'Stone', hex: '#a7a49c' },
    { id: 'ink', name: 'Ink', hex: '#2b3038' },
  ],
};

/**
 * Furniture. w × d is the footprint in metres with the piece facing +z, h its height.
 * layer: 'solid' blocks walking and other solids, 'rug' lies under things, 'ceiling' hangs above them.
 */
export const FURNITURE = [
  { id: 'sofa', name: 'Three-seat sofa', cat: 'Seating', w: 2.2, d: 0.9, h: 0.85, palette: 'fabric' },
  { id: 'loveseat', name: 'Two-seat sofa', cat: 'Seating', w: 1.6, d: 0.9, h: 0.85, palette: 'fabric' },
  { id: 'armchair', name: 'Armchair', cat: 'Seating', w: 0.85, d: 0.85, h: 0.85, palette: 'fabric' },
  { id: 'ottoman', name: 'Ottoman', cat: 'Seating', w: 0.7, d: 0.7, h: 0.42, palette: 'fabric' },
  { id: 'diningChair', name: 'Dining chair', cat: 'Seating', w: 0.45, d: 0.5, h: 0.88, palette: 'wood' },
  { id: 'officeChair', name: 'Office chair', cat: 'Seating', w: 0.6, d: 0.6, h: 0.98, palette: 'fabric' },
  { id: 'coffeeTable', name: 'Coffee table', cat: 'Tables', w: 1.1, d: 0.6, h: 0.41, palette: 'wood' },
  { id: 'roundTable', name: 'Round coffee table', cat: 'Tables', w: 0.8, d: 0.8, h: 0.4, palette: 'wood' },
  { id: 'sideTable', name: 'Side table', cat: 'Tables', w: 0.45, d: 0.45, h: 0.52, palette: 'wood' },
  { id: 'diningTable', name: 'Dining table', cat: 'Tables', w: 1.8, d: 0.9, h: 0.75, palette: 'wood' },
  { id: 'desk', name: 'Desk', cat: 'Tables', w: 1.3, d: 0.6, h: 0.75, palette: 'wood' },
  { id: 'bed', name: 'Double bed', cat: 'Bedroom', w: 1.6, d: 2.1, h: 1.05, palette: 'fabric' },
  { id: 'nightstand', name: 'Nightstand', cat: 'Bedroom', w: 0.45, d: 0.4, h: 0.5, palette: 'wood' },
  { id: 'wardrobe', name: 'Wardrobe', cat: 'Storage', w: 1.6, d: 0.6, h: 2.1, palette: 'wood' },
  { id: 'bookshelf', name: 'Bookshelf', cat: 'Storage', w: 1.8, d: 0.4, h: 1.9, palette: 'wood' },
  { id: 'sideboard', name: 'Sideboard', cat: 'Storage', w: 1.6, d: 0.4, h: 0.6, palette: 'wood' },
  { id: 'plant', name: 'Potted plant', cat: 'Decor', w: 0.5, d: 0.5, h: 1.35, palette: 'pot' },
  { id: 'floorLamp', name: 'Floor lamp', cat: 'Decor', w: 0.4, d: 0.4, h: 1.6, palette: 'wood' },
  { id: 'pendant', name: 'Pendant lamp', cat: 'Decor', w: 0.4, d: 0.4, h: 1, palette: 'wood', layer: 'ceiling' },
  { id: 'rug', name: 'Large rug', cat: 'Decor', w: 3.4, d: 2.2, h: 0.02, palette: 'fabric', layer: 'rug' },
  { id: 'roundRug', name: 'Round rug', cat: 'Decor', w: 2, d: 2, h: 0.02, palette: 'fabric', layer: 'rug' },
];

/** [type, x, z, quarter turns, colour] */
export const LAYOUTS = [
  {
    id: 'lounge', name: 'Lounge', about: 'Sofa facing the view',
    caption: 'Living area: a sofa turned towards the view.',
    items: [
      ['rug', 0, -3.6, 0, 'oat'], ['sofa', 0, -2.0, 2, 'steel'], ['coffeeTable', 0, -3.7, 0, 'espresso'],
      ['armchair', 2.3, -3.4, 3, 'oat'], ['sideTable', 2.3, -2.5, 0, 'espresso'], ['bookshelf', -3.6, -3.7, 1, 'espresso'],
      ['floorLamp', -1.6, -1.9, 0, 'black'], ['plant', 3.3, -5.3, 0, 'clay'], ['pendant', 0, -3.2, 0, 'black'],
    ],
  },
  {
    id: 'bedroom', name: 'Bedroom', about: 'Bed, wardrobe and a desk',
    caption: 'Bedroom: the bed on one side, wardrobe and desk on the other.',
    items: [
      ['rug', 1.2, -3.2, 1, 'cream'], ['bed', 2.75, -3.2, 3, 'moss'], ['nightstand', 3.6, -2.1, 3, 'oakwood'],
      ['nightstand', 3.6, -4.3, 3, 'oakwood'], ['wardrobe', -3.5, -4.6, 1, 'oakwood'], ['desk', -3.5, -2.2, 1, 'oakwood'],
      ['officeChair', -2.8, -2.2, 3, 'charcoal'], ['armchair', 0, -5.2, 2, 'rust'], ['plant', 3.4, -5.4, 0, 'stone'],
      ['pendant', 0, -3.2, 0, 'black'],
    ],
  },
  {
    id: 'dining', name: 'Dining and work', about: 'Table for four, desk and storage',
    caption: 'Dining and work: a table for four beside a quiet desk.',
    items: [
      ['rug', 0.9, -3.4, 0, 'cream'], ['diningTable', 0.9, -3.4, 0, 'walnutwood'],
      ['diningChair', 0.4, -4.12, 0, 'walnutwood'], ['diningChair', 1.4, -4.12, 0, 'walnutwood'],
      ['diningChair', 0.4, -2.68, 2, 'walnutwood'], ['diningChair', 1.4, -2.68, 2, 'walnutwood'],
      ['desk', -3.5, -3.6, 1, 'walnutwood'], ['officeChair', -2.85, -3.6, 3, 'mustard'], ['bookshelf', 3.6, -2.2, 3, 'walnutwood'],
      ['sideboard', -2.2, -0.4, 2, 'walnutwood'], ['plant', -3.4, -5.4, 0, 'ink'], ['pendant', 0.9, -3.4, 0, 'black'],
    ],
  },
];

export const WALLS = [
  { id: 'back', name: 'Window wall' },
  { id: 'front', name: 'Entrance wall' },
  { id: 'left', name: 'Left wall' },
  { id: 'right', name: 'Right wall' },
];

export const byId = (list, id) => list.find((e) => e.id === id);
export const furnitureType = (id) => byId(FURNITURE, id);
