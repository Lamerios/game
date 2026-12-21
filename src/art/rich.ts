import type Phaser from 'phaser';

/** Shared raster art. Keys and original SVG fallbacks stay stable across releases. */
export const RICH_REPLACEMENTS: Record<string, string> = {
  'bg-harbor': 'harbor.webp',
  'bg-sea': 'water.webp',
  'bg-beach': 'beach.webp',
  'bg-night': 'night.webp',
  'char-rumb': 'rumb.webp',
  'char-kettle': 'kettle.webp',
  'char-raccoon': 'raccoon.webp',
  'char-blot': 'blot.webp',
  'char-walrus': 'walrus.webp',
  'char-general': 'general.webp',
  'char-magpie': 'magpie.webp',
  'blot-ship': 'blot-ship.webp',
  'coin': 'coin.webp',
  'crate': 'crate.webp',
  'gull': 'gull.webp',
  'strelka-0': 'strelka-0.webp',
  'strelka-1': 'strelka-1.webp',
  'strelka-2': 'strelka-2.webp',
  'strelka-3': 'strelka-3.webp',
  'strelka-4': 'strelka-4.webp',
  'yacht-side': 'yacht-side.webp',
};

/** Extra art for the menu and game scenery. Precached with public/ by the existing PWA build. */
export const RICH_EXTRA: Record<string, string> = {
  'menu-cove': 'cove.webp',
  'art-workshop': 'workshop.webp',
  'art-meadow': 'meadow.webp',
  'art-ocean': 'ocean.webp',
  'art-lagoon': 'lagoon.webp',
  'art-icon-voyage': 'icon-voyage.webp',
  'art-icon-lab': 'lab-icon.webp',
  'art-icon-jam': 'icon-jam.webp',
  'art-icon-machine': 'icon-machine.webp',
  'art-icon-cabins': 'icon-cabins.webp',
  'art-icon-snake': 'icon-snake.webp',
  'art-icon-parcel': 'icon-parcel.webp',
  'art-icon-race': 'icon-race.webp',
  'art-icon-flight': 'icon-flight.webp',
  'art-icon-logbook': 'icon-logbook.webp',
  'art-icon-anchor': 'icon-anchor.webp',
  'art-icon-galley': 'icon-galley.webp',
  'art-icon-mappuzzle': 'icon-mappuzzle.webp',
  'art-icon-shipyard': 'icon-shipyard.webp',
  'art-icon-crew': 'icon-crew.webp',
  'art-icon-range': 'icon-range.webp',
  'art-icon-torpedo': 'icon-torpedo.webp',
  'art-icon-feelings': 'icon-feelings.webp',
};
const ROOT = 'art/rich/';
export function preloadRichArt(scene: Phaser.Scene) {
  for (const [key, file] of Object.entries(RICH_REPLACEMENTS)) {
    if (!scene.textures.exists('rich-' + key)) scene.load.image('rich-' + key, ROOT + file);
  }
  for (const [key, file] of Object.entries(RICH_EXTRA)) {
    if (!scene.textures.exists(key)) scene.load.image(key, ROOT + file);
  }
}
/** Promote only successfully loaded textures, after the boot loader has finished. */
export function activateRichArt(scene: Phaser.Scene) {
  for (const key of Object.keys(RICH_REPLACEMENTS)) {
    const replacement = 'rich-' + key;
    if (!scene.textures.exists(replacement)) continue;
    if (scene.textures.exists(key)) scene.textures.remove(key);
    scene.textures.renameTexture(replacement, key);
  }
}
/** Keep background behind the existing procedural geometry and hit targets. */
export function richBackdrop(scene: Phaser.Scene, key: string, w: number, h: number, alpha = 1) {
  if (!scene.textures.exists(key)) return undefined;
  return scene.add.image(0, 0, key).setOrigin(0).setDisplaySize(w, h).setDepth(-1000).setAlpha(alpha);
}
export function menuIcon(scene: Phaser.Scene, gameId: string, original: string) {
  const key = 'art-icon-' + gameId;
  return scene.textures.exists(key) ? key : original;
}
