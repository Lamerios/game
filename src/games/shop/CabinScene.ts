import { queuePicture } from '../../art/sheets';
import Phaser from 'phaser';
import { track } from '../../core/analytics';
import { voice } from '../../core/audio';
import { totalStars } from '../../core/menuProgress';
import { english, phrase, type PhraseId, type Utterance } from '../../core/phrases';
import { balanceOf, boostOf, CATALOG, levelOf, loadShop, MAX_THING_LEVEL, offerOf, type Item, type ShopSave } from '../../core/shop';
import { loadMenuProgress } from '../../scenes/MenuScene';
import { button, FONT, H, W, loadingHint } from '../../scenes/ui';
import { gameById } from '../registry';
import { beep, bell } from '../common/beep';
import { goHome, RETURN_TO } from '../common/home';
import { armBoost, collectBoost } from './boost';
import { CABIN_BG, LAMP, PERCH, SLOTS, type Slot } from './cabinArt';

const toUri = (s: string) => `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(s)))}`;
const PICTURE = (id: string) => `snake-${id}`;
/** Things the child has already seen standing in the cabin (new ones pop in). */
const SEEN_KEY = 'yunga-cabin-seen';
const UI_DEPTH = 200;

/** The things that have a place in the cabin: cabin things and dreams. */
const THINGS = CATALOG.filter((i) => (i.shelf === 'cabin' || i.shelf === 'dream') && SLOTS[i.id]);

function readSeen(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeSeen(ids: string[]) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(ids));
  } catch {
    /* private mode */
  }
}

// Surfaces in the painted cabin. Preserve the original places for offline SVG fallback.
const CABIN_PLACES: Record<string, Slot> = {
  sailboat: { x: 221, y: 165, floor: 207, size: 83 },
  trophy: { x: 322, y: 165, floor: 207, size: 82 },
  robot: { x: 220, y: 255, floor: 288, size: 68 },
  camera: { x: 321, y: 255, floor: 288, size: 67 },
  teapot: { x: 222, y: 338, floor: 369, size: 65 },
  box: { x: 321, y: 338, floor: 369, size: 65 },
  globe: { x: 475, y: 293, floor: 342, size: 100 },
  compass: { x: 576, y: 309, floor: 342, size: 64 },
  ruler: { x: 666, y: 324, floor: 342, size: 74, angle: -13 },
  notebook: { x: 754, y: 309, floor: 342, size: 69, angle: 6 },
  diamond: { x: 846, y: 314, floor: 342, size: 57 },
  swords: { x: 1030, y: 157, size: 110 },
  key: { x: 1036, y: 265, size: 60, angle: 20 },
  dragon: { x: 66, y: 229, floor: 269, size: 80 },
  teddy: { x: 1173, y: 336, floor: 383, size: 95 },
  kite: { x: 1191, y: 175, size: 120, angle: 8 },
};

interface Spot {
  it: Item;
  slot: Slot;
  owned: boolean;
  level: number;
  obj: Phaser.GameObjects.Container;
  pic: Phaser.GameObjects.Image;
}

/**
 * «Моя каюта»: the captain's cabin with every thing bought in the shop standing
 * in its own place. A cabin thing opens its mini-game (tap, then ▶ or tap
 * again); an improved thing gives bonus stars there (core/shop levels, boost.ts).
 * A thing not bought yet shows as a shadow: tap it to hear what it is and go
 * to the shop.
 */
export class CabinScene extends Phaser.Scene {
  private save!: ShopSave;
  private earned = 0;
  private spots: Spot[] = [];
  private selected?: Spot;
  /** The bubble over the selected thing; its buttons are separate objects (input on nested containers is unreliable). */
  private popup: Phaser.GameObjects.GameObject[] = [];
  private walletText?: Phaser.GameObjects.Text;
  private rumb?: Phaser.GameObjects.Image;
  private talkToken = 0;
  private leaving = false;
  private returning = false;

  constructor() {
    super('Cabin');
  }

  init(data?: { returning?: boolean }) {
    this.returning = !!data?.returning;
  }

  preload() {
    queuePicture(this, 'captain-cabin');
    loadingHint(this, 'Открываем каюту');
    if (!this.textures.exists('cabin-bg')) this.load.svg('cabin-bg', toUri(CABIN_BG), { width: W, height: H });
    if (!this.textures.exists('cabin-lamp')) this.load.svg('cabin-lamp', toUri(LAMP), { scale: 2 });
    if (!this.textures.exists('cabin-perch')) this.load.svg('cabin-perch', toUri(PERCH), { scale: 2 });
    for (const it of THINGS) {
      if (!this.textures.exists(PICTURE(it.id))) this.load.image(PICTURE(it.id), `${import.meta.env.BASE_URL}snake/${it.id}.webp`);
    }
  }

  create() {
    this.registry.remove(RETURN_TO);
    this.spots = [];
    this.selected = undefined;
    this.popup = [];
    this.leaving = false;
    this.save = loadShop();

    this.add.image(W / 2, H / 2, this.textures.exists('illustration-captain-cabin') ? 'illustration-captain-cabin' : 'cabin-bg').setDisplaySize(W, H);
    this.drawLamp();
    this.drawRumb();
    for (const it of THINGS) this.spots.push(this.drawThing(it));

    this.drawTitle();
    this.drawWallet();
    button(this, 1190, 40, 'Домой', () => this.leave(), { w: 160, h: 64, color: 0x6c757d }).setDepth(UI_DEPTH);
    const shop = button(this, 1010, 40, '🛒 Лавка', () => this.openShop(), { w: 180, h: 64, color: 0xe09f3e }).setDepth(UI_DEPTH);
    (shop.list[1] as Phaser.GameObjects.Text).setFontSize(30);

    // Tap on an empty spot closes the ▶ bubble.
    this.input.on('pointerup', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!over.length) this.unselect();
    });

    this.rock();
    this.events.once('shutdown', () => {
      this.talkToken++;
      voice.stop();
    });
    void this.open();
  }

  private async open() {
    const map = await loadMenuProgress();
    if (!this.sys.isActive()) return;
    this.earned = totalStars(map);
    this.save = loadShop();
    this.walletText?.setText(String(balanceOf(this.earned, this.save)));

    const boost = this.returning ? collectBoost() : undefined;
    const owned = this.spots.filter((s) => s.owned);
    const seen = readSeen();
    const fresh = owned.filter((s) => !seen.includes(s.it.id));
    writeSeen(owned.map((s) => s.it.id));
    track('menu', 'cabin.open', { owned: owned.length, fresh: fresh.length, bonus: boost?.got ?? 0 });

    if (boost) {
      await this.bonusFly(boost.item, boost.got);
      return;
    }
    if (fresh.length && seen.length) {
      await this.popIn(fresh);
      return;
    }
    if (this.returning) return;
    if (!owned.length) void this.talk(phrase('rumb.cabin.first'));
    else void this.talk(phrase('rumb.cabin.hello'));
  }

  // ---------- look ----------

  private drawTitle() {
    const g = this.add.graphics().setDepth(UI_DEPTH);
    g.fillStyle(0x3d2412).fillRoundedRect(20, 12, 360, 60, 14);
    g.fillStyle(0xffd166).fillRoundedRect(26, 18, 348, 48, 10);
    this.add.text(200, 42, 'Каюта капитана', { fontFamily: FONT, fontSize: '32px', color: '#3d2b1f', fontStyle: 'bold' }).setOrigin(0.5).setDepth(UI_DEPTH);
    const cabin = THINGS.filter((i) => i.shelf === 'cabin');
    const have = cabin.filter((i) => this.save.owned.includes(i.id)).length;
    this.add
      .text(400, 42, `Вещей: ${have} из ${cabin.length}`, { fontFamily: FONT, fontSize: '24px', color: '#fff3d6', fontStyle: 'bold', stroke: '#3d2412', strokeThickness: 6 })
      .setOrigin(0, 0.5)
      .setDepth(UI_DEPTH);
  }

  private drawWallet() {
    const x = 790;
    const y = 40;
    const g = this.add.graphics({ x, y }).setDepth(UI_DEPTH);
    g.fillStyle(0x0b2233, 0.35).fillRoundedRect(-80, -26, 160, 58, 29);
    g.fillStyle(0xffffff).fillRoundedRect(-80, -30, 160, 58, 29);
    g.lineStyle(5, 0x14365a).strokeRoundedRect(-80, -30, 160, 58, 29);
    this.add.star(x - 44, y - 1, 5, 11, 24, 0xffc300).setStrokeStyle(4, 0xb87700).setDepth(UI_DEPTH);
    this.walletText = this.add
      .text(x + 18, y - 1, String(balanceOf(this.earned, this.save)), { fontFamily: FONT, fontSize: '34px', color: '#14365a', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setDepth(UI_DEPTH);
  }

  /** The oil lamp swings a little as the yacht rocks. */
  private drawLamp() {
    const lamp = this.add.image(640, 0, 'cabin-lamp').setOrigin(0.5, 0).setDisplaySize(64, 128).setDepth(5);
    this.tweens.add({ targets: lamp, angle: { from: -5, to: 5 }, yoyo: true, repeat: -1, duration: 2600, ease: 'Sine.easeInOut' });
    const glow = this.add.circle(640, 96, 70, 0xffd98a, 0.18).setBlendMode(Phaser.BlendModes.ADD).setDepth(4);
    this.tweens.add({ targets: glow, alpha: { from: 0.12, to: 0.22 }, yoyo: true, repeat: -1, duration: 900 });
  }

  /** Rumb on the bunk post: tap him to hear the last line again. */
  private drawRumb() {
    this.add.image(1007, 438, 'cabin-perch').setDisplaySize(90, 38).setDepth(6);
    this.rumb = this.add.image(1007, 388, 'char-rumb').setDisplaySize(104, 104).setDepth(7);
    this.tweens.add({ targets: this.rumb, angle: { from: -3, to: 3 }, yoyo: true, repeat: -1, duration: 1300, ease: 'Sine.easeInOut' });
    this.rumb.setInteractive({ useHandCursor: true }).on('pointerup', () => {
      if (this.lastLine) void this.talk(...this.lastLine);
    });
  }

  /** The whole cabin rocks gently on the waves. */
  private rock() {
    const cam = this.cameras.main;
    cam.setZoom(1.012);
    this.tweens.add({ targets: cam, rotation: { from: -0.004, to: 0.004 }, yoyo: true, repeat: -1, duration: 2600, ease: 'Sine.easeInOut' });
  }

  private drawThing(it: Item): Spot {
    const slot = (this.textures.exists('illustration-captain-cabin') && CABIN_PLACES[it.id]) || SLOTS[it.id]!;
    const level = levelOf(this.save, it.id);
    const owned = level > 0;
    const c = this.add.container(slot.x, slot.y).setDepth(slot.y / 10 + 10);
    if (slot.floor !== undefined && owned) {
      c.add(this.add.ellipse(0, slot.floor - slot.y, slot.size * 0.8, slot.size * 0.16, 0x1d1f3a, 0.28));
    }
    if (owned && it.shelf === 'cabin' && level >= 2) {
      const gold = level >= MAX_THING_LEVEL;
      const glow = this.add.circle(0, 0, slot.size * 0.56, gold ? 0xffd166 : 0xdff3ff, gold ? 0.32 : 0.2).setBlendMode(Phaser.BlendModes.ADD);
      c.add(glow);
      this.tweens.add({ targets: glow, scale: { from: 0.9, to: 1.08 }, alpha: { from: glow.alpha, to: glow.alpha * 0.6 }, yoyo: true, repeat: -1, duration: gold ? 700 : 1100 });
    }
    const size = slot.size * (owned && level >= MAX_THING_LEVEL && it.shelf === 'cabin' ? 1.1 : 1);
    const pic = this.add.image(0, 0, PICTURE(it.id)).setDisplaySize(size, size).setAngle(slot.angle ?? 0);
    if (!owned) pic.setTintFill(0x2b1608).setAlpha(0.32);
    c.add(pic);
    if (owned && it.shelf === 'cabin') c.add(this.levelStars(level, slot));
    if (owned && it.shelf === 'cabin' && level >= MAX_THING_LEVEL) this.sparkles(c, slot.size);
    if (!owned) c.add(this.add.text(0, 0, '?', { fontFamily: FONT, fontSize: `${Math.round(slot.size * 0.36)}px`, color: '#fff3d6', fontStyle: 'bold' }).setOrigin(0.5).setAlpha(0.7));
    c.setSize(Math.max(70, slot.size), Math.max(70, slot.size)).setInteractive({ useHandCursor: true });
    const spot: Spot = { it, slot, owned, level, obj: c, pic };
    c.on('pointerup', () => this.tap(spot));
    return spot;
  }

  /** ★★☆ under a cabin thing: its level. */
  private levelStars(level: number, slot: Slot) {
    const row = this.add.container(0, slot.size / 2 + 4);
    for (let i = 0; i < MAX_THING_LEVEL; i++) {
      const on = i < level;
      row.add(this.add.star((i - 1) * 18, 0, 5, 4, 9, on ? 0xffc300 : 0x5a3418, on ? 1 : 0.6).setStrokeStyle(2, on ? 0x8a5a00 : 0x2b1608));
    }
    return row;
  }

  private sparkles(c: Phaser.GameObjects.Container, size: number) {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.6;
      const s = this.add.star(Math.cos(a) * size * 0.5, Math.sin(a) * size * 0.45, 4, 2, 7, 0xffffff).setAlpha(0);
      c.add(s);
      this.tweens.add({ targets: s, alpha: { from: 0, to: 1 }, scale: { from: 0.4, to: 1.2 }, yoyo: true, repeat: -1, duration: 600, delay: i * 420, repeatDelay: 900 });
    }
  }

  // ---------- speech ----------

  private lastLine?: Utterance[];

  private async talk(...lines: Utterance[]): Promise<boolean> {
    const token = ++this.talkToken;
    this.lastLine = lines;
    if (this.rumb) this.tweens.add({ targets: this.rumb, scaleY: this.rumb.scaleY * 1.06, yoyo: true, duration: 150, repeat: 1 });
    for (const u of lines) {
      if (token !== this.talkToken || !this.sys.isActive()) return false;
      voice.say(u);
      await voice.idle(12000);
    }
    return token === this.talkToken && this.sys.isActive();
  }

  private wait(ms: number) {
    return new Promise<void>((r) => this.time.delayedCall(ms, r));
  }

  // ---------- taps ----------

  private wiggle(o: Phaser.GameObjects.Container) {
    this.tweens.add({ targets: o, angle: { from: -6, to: 6 }, yoyo: true, duration: 110, repeat: 1, onComplete: () => o.setAngle(0) });
    this.tweens.add({ targets: o, scale: 1.12, yoyo: true, duration: 160 });
  }

  private tap(s: Spot) {
    if (this.leaving) return;
    if (this.selected === s && s.owned && s.it.game) {
      this.play(s);
      return;
    }
    this.unselect();
    this.selected = s;
    this.wiggle(s.obj);
    beep(this, [660], 0.06);
    if (!s.owned) {
      this.showPopup(s, 'shop');
      void this.talk(english(s.it.id), phrase('rumb.cabin.buy'));
      return;
    }
    if (s.it.shelf === 'dream' || !s.it.game) {
      bell(this);
      this.burst(s.obj.x, s.obj.y);
      void this.talk(english(s.it.id), phrase('rumb.cabin.dream'));
      return;
    }
    this.showPopup(s, 'play');
    const lines: Utterance[] = [english(s.it.id), this.gameLine(s.it.game)];
    if (s.level < MAX_THING_LEVEL && s.level === 1) lines.push(phrase('rumb.cabin.upgrade'));
    else lines.push(phrase('rumb.menu.again'));
    void this.talk(...lines);
  }

  private gameLine(game: string): Utterance {
    try {
      return phrase(`rumb.menu.game.${game}` as PhraseId);
    } catch {
      return english(game);
    }
  }

  private unselect() {
    this.selected = undefined;
    this.popup.forEach((o) => o.destroy());
    this.popup = [];
  }

  /** The bubble over a thing: ▶ and the game's name, or a way to the shop. */
  private showPopup(s: Spot, kind: 'play' | 'shop') {
    const g = s.it.game ? gameById(s.it.game) : undefined;
    const w = 300;
    const h = kind === 'play' ? 150 : 120;
    let x = Phaser.Math.Clamp(s.obj.x, w / 2 + 10, W - w / 2 - 10);
    let y = s.obj.y - s.slot.size / 2 - h / 2 - 14;
    if (y - h / 2 < 80) y = s.obj.y + s.slot.size / 2 + h / 2 + 18;
    y = Phaser.Math.Clamp(y, 80 + h / 2, H - h / 2 - 8);
    x = Math.round(x);
    const c = this.add.container(x, y).setDepth(UI_DEPTH + 5);
    this.popup = [c];
    const at = (dx: number, dy: number) => ({ x: x + dx, y: y + dy });
    const bg = this.add.graphics();
    bg.fillStyle(0x0b2233, 0.35).fillRoundedRect(-w / 2 + 4, -h / 2 + 6, w, h, 22);
    bg.fillStyle(0xfffaf0).fillRoundedRect(-w / 2, -h / 2, w, h, 22);
    bg.lineStyle(5, 0x3d2b1f).strokeRoundedRect(-w / 2, -h / 2, w, h, 22);
    c.add(bg);
    if (kind === 'shop') {
      const offer = offerOf(this.save, s.it);
      c.add(this.add.text(0, -28, `★ ${offer.price}`, { fontFamily: FONT, fontSize: '30px', color: '#3d2b1f', fontStyle: 'bold' }).setOrigin(0.5));
      this.chip(at(0, 26), 'В лавку', 0xe09f3e, 200, () => this.openShop(s.it.id));
    } else {
      c.add(this.add.text(0, -46, g?.title ?? '', { fontFamily: FONT, fontSize: '24px', color: '#3d2b1f', fontStyle: 'bold', align: 'center', wordWrap: { width: w - 30 } }).setOrigin(0.5));
      this.chip(at(-56, 22), '▶', 0x2dc653, 150, () => this.play(s), 54);
      const boost = boostOf(s.level);
      if (boost) {
        c.add(this.add.text(64, 4, `+${boost}`, { fontFamily: FONT, fontSize: '30px', color: '#b87700', fontStyle: 'bold' }).setOrigin(0.5));
        c.add(this.add.star(64, 38, 5, 8, 18, 0xffc300).setStrokeStyle(3, 0xb87700));
      } else {
        this.chip(at(84, 22), '⬆', 0x7b2cbf, 90, () => this.openShop(s.it.id), 40);
      }
    }
    for (const o of this.popup) {
      const t = o as Phaser.GameObjects.Container;
      t.setScale(0.6);
      this.tweens.add({ targets: t, scale: 1, duration: 160, ease: 'Back.easeOut' });
    }
  }

  private chip(p: { x: number; y: number }, label: string, color: number, w: number, act: () => void, size = 28) {
    const c = this.add.container(p.x, p.y).setDepth(UI_DEPTH + 6);
    this.popup.push(c);
    const g = this.add.graphics();
    g.fillStyle(color).fillRoundedRect(-w / 2, -30, w, 60, 30);
    g.lineStyle(4, 0x3d2b1f).strokeRoundedRect(-w / 2, -30, w, 60, 30);
    c.add([g, this.add.text(0, 0, label, { fontFamily: FONT, fontSize: `${size}px`, color: '#ffffff', fontStyle: 'bold', stroke: '#3d2b1f', strokeThickness: 4 }).setOrigin(0.5)]);
    c.setSize(w, 64).setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => c.setScale(0.94));
    c.on('pointerout', () => c.setScale(1));
    c.on('pointerup', () => {
      c.setScale(1);
      act();
    });
    return c;
  }

  private burst(x: number, y: number) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const s = this.add.star(x, y, 5, 5, 12, 0xffd166).setDepth(UI_DEPTH);
      this.tweens.add({ targets: s, x: x + Math.cos(a) * 90, y: y + Math.sin(a) * 70, alpha: 0, scale: 0.4, duration: 650, ease: 'Cubic.easeOut', onComplete: () => s.destroy() });
    }
  }

  // ---------- going places ----------

  private play(s: Spot) {
    const g = s.it.game ? gameById(s.it.game) : undefined;
    if (!g || this.leaving) return;
    this.leaving = true;
    track('menu', 'cabin.play', { item: s.it.id, game: g.id, level: s.level });
    this.registry.set(RETURN_TO, 'Cabin');
    armBoost(g.id, s.it.id, s.level);
    voice.stop();
    this.tweens.add({ targets: s.obj, scale: 1.25, duration: 180, yoyo: true });
    this.time.delayedCall(200, () => {
      this.cameras.main.fadeOut(220, 11, 34, 51);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(g.scene, g.data));
    });
  }

  private openShop(item?: string) {
    if (this.leaving) return;
    this.leaving = true;
    track('menu', 'cabin.shop', { item: item ?? '' });
    this.registry.set(RETURN_TO, 'Cabin');
    voice.stop();
    this.scene.start('Shop', { item });
  }

  private leave() {
    if (this.leaving) return;
    this.leaving = true;
    goHome(this);
  }

  /** Padding for the gamepad: Back = Домой. */
  padBack = () => {
    this.leave();
    return true;
  };

  // ---------- arrivals ----------

  /** Things bought since the last visit pop into their places. */
  private async popIn(fresh: Spot[]) {
    for (const s of fresh) {
      s.obj.setScale(0);
      this.tweens.add({ targets: s.obj, scale: 1, duration: 420, ease: 'Back.easeOut' });
      this.burst(s.obj.x, s.obj.y);
      bell(this);
      await this.wait(380);
    }
    void this.talk(phrase('rumb.cabin.new'), ...fresh.slice(0, 3).map((s) => english(s.it.id)));
  }

  /** Bonus stars fly from the improved thing into the wallet. */
  private async bonusFly(item: string, got: number) {
    const s = this.spots.find((x) => x.it.id === item);
    const from = s ? { x: s.obj.x, y: s.obj.y } : { x: W / 2, y: H / 2 };
    const balance = balanceOf(this.earned, this.save);
    this.walletText?.setText(String(balance - got));
    if (s) this.wiggle(s.obj);
    void this.talk(phrase('rumb.cabin.bonus', { n: got }));
    for (let i = 0; i < got; i++) {
      const st = this.add.star(from.x, from.y, 5, 12, 26, 0xffc300).setStrokeStyle(3, 0xb87700).setDepth(UI_DEPTH + 2);
      this.tweens.add({
        targets: st,
        x: 746,
        y: 39,
        scale: 0.6,
        duration: 700,
        delay: i * 220,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          st.destroy();
          bell(this);
          this.walletText?.setText(String(balance - got + i + 1));
          if (this.walletText) this.tweens.add({ targets: this.walletText, scale: 1.3, yoyo: true, duration: 120 });
        },
      });
    }
    await this.wait(got * 220 + 800);
  }
}
