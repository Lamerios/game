import type Phaser from 'phaser';
import { FACE_CHARS, type FaceChar } from './emotions';

/** Cell order in the exported sheets. Keep the final four helpers out of the voyage SVG list. */
export const VOYAGE = [
  'yacht-top', 'bottle', 'reef', 'goal',
  'obj-palm', 'obj-stone', 'obj-turtle', 'obj-crab', 'obj-anchor', 'obj-cannon',
  ...['chest', 'barrel', 'boat', 'flag'].flatMap(kind =>
    ['', '-red', '-blue', '-green'].map(suffix => 'obj-' + kind + suffix)),
  ...['red', 'blue', 'yellow', 'green'].flatMap(color =>
    ['round', 'cone', 'can'].map(shape => 'buoy-' + color + '-' + shape)),
  ...Array.from({ length: 5 }, (_, i) => ['island-' + i + '-n', 'island-' + i + '-v']).flat(),
  ...['w', 'b'].flatMap(side => [...'pnbrqk'].map(piece => 'piece-' + side + piece)),
  'cabin-lamp', 'cabin-perch', 'art-bell', 'art-ring',
];
export const ROAD = ['tree', 'traffic', 'cone', 'cloud', 'moon', 'sun', 'wrench', 'star', 'storm',
  'island', 'ship', 'coin', 'nitro', 'part'].map(name => 'race-' + name);
export const TOYS = ['water', 'bubble', 'twins', 'cannon', 'blaster', 'confetti', 'mortar', 'golden']
  .map(name => 'range-w-' + name).concat('range-bottle');
export const SHEETS = {
  'lab-atlas': { keys: ['lab-gears','lab-seesaw','lab-ramp','lab-float','lab-magnet','lab-wrench','lab-wheels','lab-pulley','lab-liquid','lab-lift','lab-balance','lab-pump'], cols: 4, rows: 3 },
  'parcel-atlas': { keys: ['parcel-boat', 'parcel-car', 'parcel-bus', 'parcel-train', 'parcel-camel', 'parcel-sled', 'parcel-helicopter', 'parcel-plane', 'parcel-package', 'parcel-hut', 'parcel-cactus', 'parcel-fir', 'parcel-mountain', 'parcel-cloud', 'parcel-waves', 'parcel-rails'], cols: 4, rows: 4 },
  'deck-atlas': { keys: ['deck-block', 'deck-floor', 'deck-frame', 'deck-ruler', 'deck-yacht', 'deck-chain', 'deck-card', 'deck-panel', 'deck-medallion'], cols: 3, rows: 3 },
  'marine-atlas': { keys: ['marine-ship', 'marine-shot', 'marine-cloud', 'jam-yacht', 'jam-short', 'jam-long', 'marine-marble', 'snake-head-rich', 'snake-scale-rich'], cols: 3, rows: 3 },
  'mechanism-atlas': { keys: ['machine-ramp', 'machine-flipper', 'machine-stop', 'machine-funnel', 'machine-cup', 'machine-ball', 'machine-board', 'machine-bell', 'machine-pipe'], cols: 3, rows: 3 },
  'town-atlas': { keys: ['race-garage', 'race-hangar', ...Array.from({length: 7}, (_, i) => 'town-' + i)], cols: 3, rows: 3 },
  'voyage-atlas': { keys: VOYAGE, cols: 8, rows: 8 },
  'road-atlas': { keys: ROAD, cols: 4, rows: 4 },
  'toy-atlas': { keys: TOYS, cols: 3, rows: 3 },
};
export const PLATES = ['sub-deck', 'cars-atlas', 'planes-atlas', 'captain-cabin', 'parchment', 'galley', 'market', 'slipway', 'mechanics', 'crew-heads', 'story-cards'] as const;
type Plate = typeof PLATES[number];
type Sheet = keyof typeof SHEETS;
export function queuePicture(scene: Phaser.Scene, id: Plate | Sheet) {
  const key = 'illustration-' + id;
  if (!scene.textures.exists(key) && !scene.registry.get('sheet-ready-' + id)) {
    scene.load.image(key, 'art/rich/' + id + '.webp');
  }
}

/** Called before any sprites are created. Only replace a fallback after its new pixels exist. */
export function installSheet(scene: Phaser.Scene, id: Sheet) {
  const texture = 'illustration-' + id;
  const manager = scene.textures;
  if (!manager.exists(texture)) return;
  const { keys, cols, rows } = SHEETS[id];
  const source = manager.get(texture).getSourceImage() as HTMLImageElement;
  const side = source.width / cols;
  if (!Number.isInteger(side) || side !== source.height / rows) return;
  for (const [i, key] of keys.entries()) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(source, (i % cols) * side, Math.floor(i / cols) * side, side, side, 0, 0, side, side);
    const tmp = 'staged-' + key;
    if (!manager.addCanvas(tmp, canvas)) continue;
    if (manager.exists(key)) manager.remove(key);
    manager.renameTexture(tmp, key);
  }
  manager.remove(texture);
  scene.registry.set('sheet-ready-' + id, true);
}

/** Only one encoding per character, reused by all expression variants. */
const portraits = new WeakMap<Phaser.Textures.TextureManager, Map<FaceChar, string>>();
export function portraitBase(scene: Phaser.Scene, char: FaceChar): string | undefined {
  const manager = scene.textures;
  if (!manager.exists('illustration-crew-heads')) return;
  let cache = portraits.get(manager);
  if (!cache) portraits.set(manager, cache = new Map());
  if (cache.has(char)) return cache.get(char);
  const source = manager.get('illustration-crew-heads').getSourceImage() as HTMLImageElement;
  if (source.width !== 768 || source.height !== 512) return;
  const i = FACE_CHARS.indexOf(char);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 240;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  // Leave room above the head for sweat, steam, the sun and the other expression clues.
  ctx.drawImage(source, (i % 3) * 256, Math.floor(i / 3) * 256 + (i < 3 ? 0 : 2), 256, 246, 9, 24, 222, 213);
  const url = canvas.toDataURL('image/webp', 0.9);
  cache.set(char, url);
  return url;
}
