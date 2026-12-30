/**
 * Everything the editor lets people choose from. Plain data, no three.js, so it can be
 * tested in Node and later be replaced by a per-project catalogue from a server.
 */
export interface Choice { id: string; name: string }
export interface Color extends Choice { hex: string }
export interface FurnitureType extends Choice {
  cat: string;
  /** footprint and height in metres, facing +z */
  w: number; d: number; h: number;
  palette: keyof typeof PALETTES;
  layer?: 'rug' | 'ceiling';
}

export const WALL_COLORS: Color[] = [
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

export const WALL_FINISHES: Choice[] = [
  { id: 'paint', name: 'Paint' },
  { id: 'limewash', name: 'Limewash' },
  { id: 'brick', name: 'Brick' },
  { id: 'panel', name: 'Panelling' },
];

export const FLOORS: Choice[] = [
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
  fixture: [
    { id: 'porcelain', name: 'White', hex: '#eceae5' },
    { id: 'greige', name: 'Greige', hex: '#b9b1a4' },
    { id: 'oakfront', name: 'Oak', hex: '#b98d5a' },
    { id: 'sagefront', name: 'Sage', hex: '#8d9a80' },
    { id: 'anthracite', name: 'Anthracite', hex: '#3a3e42' },
  ],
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
 * Pieces without a layer block walking and each other; 'rug' lies under things, 'ceiling' hangs above them.
 * A floor plan may give a piece its own size.
 */
export const FURNITURE: FurnitureType[] = [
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
  { id: 'bed', name: 'Bed', cat: 'Bedroom', w: 1.6, d: 2.1, h: 1.05, palette: 'fabric' },
  { id: 'nightstand', name: 'Nightstand', cat: 'Bedroom', w: 0.45, d: 0.4, h: 0.5, palette: 'wood' },
  { id: 'wardrobe', name: 'Wardrobe', cat: 'Storage', w: 1.6, d: 0.6, h: 2.1, palette: 'wood' },
  { id: 'bookshelf', name: 'Bookshelf', cat: 'Storage', w: 1.8, d: 0.4, h: 1.9, palette: 'wood' },
  { id: 'sideboard', name: 'Sideboard', cat: 'Storage', w: 1.6, d: 0.4, h: 0.6, palette: 'wood' },
  { id: 'kitchen', name: 'Kitchen units', cat: 'Kitchen and bath', w: 2.4, d: 0.62, h: 0.9, palette: 'fixture' },
  { id: 'island', name: 'Kitchen island', cat: 'Kitchen and bath', w: 1.8, d: 0.8, h: 0.9, palette: 'fixture' },
  { id: 'bath', name: 'Bath', cat: 'Kitchen and bath', w: 1.7, d: 0.75, h: 0.56, palette: 'fixture' },
  { id: 'basin', name: 'Basin', cat: 'Kitchen and bath', w: 0.6, d: 0.45, h: 0.86, palette: 'fixture' },
  { id: 'wc', name: 'Toilet', cat: 'Kitchen and bath', w: 0.45, d: 0.6, h: 0.8, palette: 'fixture' },
  { id: 'washer', name: 'Washing machine', cat: 'Kitchen and bath', w: 0.65, d: 0.65, h: 0.85, palette: 'fixture' },
  { id: 'plant', name: 'Potted plant', cat: 'Decor', w: 0.5, d: 0.5, h: 1.35, palette: 'pot' },
  { id: 'floorLamp', name: 'Floor lamp', cat: 'Decor', w: 0.4, d: 0.4, h: 1.6, palette: 'wood' },
  { id: 'pendant', name: 'Pendant lamp', cat: 'Decor', w: 0.4, d: 0.4, h: 1, palette: 'wood', layer: 'ceiling' },
  { id: 'rug', name: 'Large rug', cat: 'Decor', w: 3.4, d: 2.2, h: 0.02, palette: 'fabric', layer: 'rug' },
  { id: 'roundRug', name: 'Round rug', cat: 'Decor', w: 2, d: 2, h: 0.02, palette: 'fabric', layer: 'rug' },
];

export function byId<T extends { id: string }>(list: T[], id: unknown): T | undefined {
  return list.find((e) => e.id === id);
}
export function furnitureType(id: string): FurnitureType {
  const type = byId(FURNITURE, id);
  if (!type) throw new Error(`Unknown furniture: ${id}`);
  return type;
}
export const paletteOf = (type: string): Color[] => PALETTES[furnitureType(type).palette];
