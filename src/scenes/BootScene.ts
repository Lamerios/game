import { installSheet, queuePicture } from '../art/sheets';
import Phaser from 'phaser';
import { preloadArt } from '../art/load';
import { activateRichArt } from '../art/rich';
import { voice } from '../core/audio';
import { GameState } from '../game-state';
import { setChildName } from '../core/phrases';
import { onSynced, startSync, syncedProfile } from '../core/sync/sync';
import { gameByHash } from '../games/registry';
import { repairRaceSave } from '../games/race/repair';
import { repairShop } from '../games/shop/repair';
import { button, FONT, H, W } from './ui';

/** Loads art and state, then opens the main menu (or the game named in the #hash). */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    this.cameras.main.setBackgroundColor(0x1b4965);
    const bar = this.add.rectangle(W / 2 - 300, H / 2, 0, 24, 0xffd166).setOrigin(0, 0.5);
    this.add.rectangle(W / 2, H / 2, 600, 24).setStrokeStyle(4, 0xffffff);
    this.load.on('progress', (v: number) => bar.setSize(600 * v, 24));
    preloadArt(this);
    queuePicture(this, 'voyage-atlas');
    queuePicture(this, 'crew-heads');
  }

  async create() {
    activateRichArt(this);
    installSheet(this, 'voyage-atlas');
    // Newest progress from the family's other devices first (waits a few seconds at most, offline it skips).
    const [state] = await Promise.all([startSync().then(() => GameState.load()), voice.init()]);
    this.registry.set('state', state);
    void repairRaceSave();
    // Purchases from the other devices (the shop save is one key; the event log has every purchase).
    await repairShop();
    onSynced((r) => {
      if (r.plan && (r.plan.events.length || 'yunga-shop' in r.plan.local)) void repairShop();
      const p = syncedProfile(r);
      if (!p) return;
      state.profile = p;
      setChildName(p.childName);
    });
    // …/game/#snake, #race, #voyage… open that game straight away (after one tap, which unlocks sound).
    // #shop and #cabin are not games on the carousel, but open the same way.
    const direct =
      location.hash === '#shop'
        ? { title: 'Лавка Пломбира', scene: 'Shop', data: undefined }
        : location.hash === '#cabin'
          ? { title: 'Каюта капитана', scene: 'Cabin', data: undefined }
          : gameByHash(location.hash);
    if (!direct) {
      this.scene.start('Menu');
      return;
    }
    this.add.image(W / 2, H / 2, 'bg-harbor').setDisplaySize(W, H);
    this.add
      .text(W / 2, 200, direct.title, { fontFamily: FONT, fontSize: '64px', color: '#ffffff', stroke: '#1b4965', strokeThickness: 10 })
      .setOrigin(0.5);
    button(this, W / 2, H / 2 + 60, 'Играть!', () => {
      const ctx = (this.sound as Phaser.Sound.WebAudioSoundManager).context;
      if (ctx && ctx.state === 'suspended') void ctx.resume();
      voice.unlock();
      this.registry.set('menu-unlocked', true);
      this.scene.start(direct.scene, direct.data);
    }, { w: 460 });
  }
}
