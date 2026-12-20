import type Phaser from 'phaser';

/** Registry key: the scene "Домой" goes back to instead of the menu (a game started from the cabin). */
export const RETURN_TO = 'return-to';

/**
 * "Домой" from a stand-alone mini-game: back to where it was started from (the
 * captain's cabin), else the main menu, or the harbour where there is no menu yet.
 */
export function goHome(scene: Phaser.Scene) {
  const keys = scene.scene.manager.keys;
  const back = scene.registry.get(RETURN_TO) as string | undefined;
  scene.registry.remove(RETURN_TO);
  if (back && back !== scene.scene.key && keys[back]) {
    scene.scene.start(back, { returning: true });
    return;
  }
  scene.scene.start(keys['Menu'] ? 'Menu' : 'Harbor');
}
