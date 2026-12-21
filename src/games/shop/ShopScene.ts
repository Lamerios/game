import { queuePicture, portraitBase } from '../../art/sheets';
import Phaser from 'phaser';
import { richBackdrop } from '../../art/rich';
import { faceSvg, FACE_CHARS, type FaceChar } from '../../art/emotions';
import { startRun, track, type Run } from '../../core/analytics';
import { voice } from '../../core/audio';
import { totalStars } from '../../core/menuProgress';
import { english, ENGLISH, free, phrase, type Utterance } from '../../core/phrases';
import {
  allItems, balanceOf, buy, checkPay, COINS, englishNumber, feed, findItem, forSale, goalOf, levelOf, loadPrizes, loadShop, MAX_THING_LEVEL,
  offerOf, options, reconcile, sameShop, saveShop, traySum, type Coin, type Item, type Prize, type ShopSave, type Shelf,
} from '../../core/shop';
import { loadMenuProgress } from '../../scenes/MenuScene';
import { repairShop } from './repair';
import { button, FONT, H, W, loadingHint } from '../../scenes/ui';
import { beep, bell } from '../common/beep';
import { goHome } from '../common/home';
import { mulberry32, type Rng } from '../common/rng';

const toUri = (s: string) => `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(s)))}`;
const PICTURE = (id: string) => `snake-${id}`;
const faceKey = (char: FaceChar, face: 'calm' | 'happy') => `fe-${char}-${face}`;

const CHAR_NAME: Record<FaceChar, string> = {
  kettle: 'Пыхтелкин', raccoon: 'Болтик', blot: 'Клякса', walrus: 'Пломбир', strelka: 'Стрелка', general: 'Генерал Ладья',
};

const SHELVES: { shelf: Shelf; label: string; color: number }[] = [
  { shelf: 'treat', label: 'Угощения', color: 0xe76f51 },
  { shelf: 'cabin', label: 'Для каюты', color: 0x2a9d8f },
  { shelf: 'dream', label: 'Мечты', color: 0x7b2cbf },
  { shelf: 'prize', label: 'Призы', color: 0xe09f3e },
];

/** Coin look: gold ten, silver five, copper one. */
const COIN_LOOK: Record<Coin, { r: number; fill: number; rim: number; text: string }> = {
  10: { r: 38, fill: 0xffc300, rim: 0xb87700, text: '#7a4a00' },
  5: { r: 32, fill: 0xdee2e6, rim: 0x868e96, text: '#343a40' },
  1: { r: 26, fill: 0xe08e45, rim: 0x9c5a1f, text: '#5c2e0a' },
};

const PURSE_Y = 652;
const STACK_X: Record<Coin, number> = { 10: 300, 5: 520, 1: 720 };
/** Where coins land on the counter. */
const TRAY = { x: 640, cols: 9, step: 66, top: 252, rowStep: 62, rows: 3 };
const OVERLAY_DEPTH = 40;

type Mode = 'shelf' | 'counter' | 'busy';

/**
 * «Лавка Пломбира»: stars are money. The child picks a thing, pays with coins,
 * works out the change, saves up for a dream. Logic and prices: core/shop.ts.
 */
export class ShopScene extends Phaser.Scene {
  private rng!: Rng;
  private save!: ShopSave;
  private prizes: Prize[] = [];
  private earned = 0;
  private run?: Run;
  private mode: Mode = 'busy';
  private shelf: Shelf = 'treat';
  private talkToken = 0;
  private lastLine?: Utterance[];
  /** Shelf cards, cleared when the shelf changes. */
  private shelfLayer: Phaser.GameObjects.GameObject[] = [];
  /** The counter (buying one thing), cleared after it. */
  private counterLayer: Phaser.GameObjects.GameObject[] = [];
  private tabs: Phaser.GameObjects.Container[] = [];
  private stacks: Partial<Record<Coin, Phaser.GameObjects.Container>> = {};
  private tray: { coin: Coin; obj: Phaser.GameObjects.Container }[] = [];
  private item?: Item;
  private sumText?: Phaser.GameObjects.Text;
  private walletText?: Phaser.GameObjects.Text;
  private goalBox?: Phaser.GameObjects.Container;
  private walrus?: Phaser.GameObjects.Image;
  private payButtons: Phaser.GameObjects.Container[] = [];
  /** Plombir already pointed at an extra coin on this counter. */
  private extraTold = false;
  /** A thing to open right away (the child tapped it in the cabin). */
  private wanted?: string;

  constructor() {
    super('Shop');
  }

  init(data?: { item?: string }) {
    this.wanted = data?.item;
  }

  preload() {
    queuePicture(this, 'market');
    loadingHint(this, 'Открываем лавку');
    for (const c of FACE_CHARS) {
      for (const f of ['calm', 'happy'] as const) {
        const key = faceKey(c, f);
        if (!this.textures.exists(key)) this.load.svg(key, toUri(faceSvg(c, f, portraitBase(this, c))), { width: 240, height: 240 });
      }
    }
    for (const it of allItems([])) {
      if (!this.textures.exists(PICTURE(it.id))) this.load.image(PICTURE(it.id), `${import.meta.env.BASE_URL}snake/${it.id}.webp`);
    }
    if (!this.textures.exists(PICTURE('gift'))) this.load.image(PICTURE('gift'), `${import.meta.env.BASE_URL}snake/gift.webp`);
  }

  create() {
    this.rng = mulberry32(Date.now() & 0xffffffff);
    this.mode = 'busy';
    this.shelf = 'treat';
    this.shelfLayer = [];
    this.counterLayer = [];
    this.tabs = [];
    this.stacks = {};
    this.tray = [];
    this.item = undefined;
    this.goalBox = undefined;
    this.extraTold = false;
    this.drawShop();
    this.add.text(70, PURSE_Y, 'Мои\nмонеты', { fontFamily: FONT, fontSize: '24px', color: '#ffd166', align: 'center', fontStyle: 'bold' }).setOrigin(0.5).setDepth(OVERLAY_DEPTH + 1);
    button(this, 1190, 40, 'Домой', () => this.leave(), { w: 160, h: 64, color: 0x6c757d }).setDepth(OVERLAY_DEPTH + 10);
    this.events.once('shutdown', () => {
      this.talkToken++;
      voice.stop();
      this.run?.end({ completed: true });
      this.run = undefined;
    });
    void this.open();
  }

  private async open() {
    const map = await loadMenuProgress();
    if (!this.sys.isActive()) return;
    this.earned = totalStars(map);
    this.prizes = loadPrizes();
    await repairShop();
    if (!this.sys.isActive()) return;
    const loaded = loadShop();
    const { save, arrived } = reconcile(loaded, this.earned);
    this.save = save;
    // Only a real change is written: a rewrite of the same save would look newer than another device's purchases.
    if (!sameShop(loaded, save)) saveShop(save);
    this.run = startRun('shop', { balance: this.balance, arrived });
    this.drawWallet();
    this.drawTabs();
    this.drawPurse();
    this.drawGoal();
    const wanted = findItem(this.wanted, this.prizes);
    this.wanted = undefined;
    this.showShelf(wanted?.shelf ?? this.goal()?.item.shelf ?? 'treat');
    this.mode = 'shelf';
    if (wanted && forSale(this.save, wanted)) {
      void this.pick(offerOf(this.save, wanted));
      return;
    }
    if (this.balance === 0) void this.talk(phrase('walrus.shop.nomoney'));
    else if (this.goal() && this.goal()!.missing === 0) void this.talk(phrase('walrus.shop.goal.ready'));
    else void this.talk(phrase('walrus.shop.hello'));
  }

  private get balance() {
    return balanceOf(this.earned, this.save);
  }

  private goal() {
    return goalOf(this.save, this.balance, this.prizes);
  }

  private leave() {
    this.run?.end({ completed: true });
    this.run = undefined;
    goHome(this);
  }

  // ---------- speech ----------

  /** Says lines one after another; false if something else started talking (or the scene ended). */
  private async talk(...lines: Utterance[]): Promise<boolean> {
    const token = ++this.talkToken;
    this.lastLine = lines;
    if (this.walrus) this.tweens.add({ targets: this.walrus, scaleY: this.walrus.scaleY * 1.04, yoyo: true, duration: 160, repeat: 1 });
    for (const u of lines) {
      if (token !== this.talkToken || !this.sys.isActive()) return false;
      voice.say(u);
      await voice.idle(12000);
    }
    return token === this.talkToken && this.sys.isActive();
  }

  /** An item's English name, then "Цена — N" and the price in English. */
  private priceLines(it: Item): Utterance[] {
    const out: Utterance[] = [];
    if (it.shelf !== 'prize' && ENGLISH[it.id]) out.push(english(it.id));
    else out.push(free(it.ru));
    const upgrade = it.shelf === 'cabin' && this.save.owned.includes(it.id);
    out.push(phrase(upgrade ? 'walrus.shop.upgrade.price' : 'walrus.shop.price', { n: it.price }));
    if (englishNumber(it.price)) out.push(english(`n${it.price}`));
    return out;
  }

  private wait(ms: number) {
    return new Promise<void>((r) => this.time.delayedCall(ms, r));
  }

  // ---------- look ----------

  private drawShop() {
    const g = this.add.graphics();
    // Wall of warm planks, two shelves, the counter at the bottom.
    const tones = [0xb07d52, 0xa8744a, 0xb8865c, 0xa06c43];
    const market = richBackdrop(this, 'illustration-market', W, H);
    if (!market && !richBackdrop(this, 'art-workshop', W, H)) for (let i = 0, x = 0; x < W; i++, x += 80) {
      g.fillStyle(tones[i % tones.length]!).fillRect(x, 0, 80, H);
      g.fillStyle(0xffffff, 0.05).fillRect(x + 5, 0, 8, H);
      g.fillStyle(0x3d2412, 0.45).fillRect(x + 78, 0, 2, H);
    }
    // Shelves behind the cards.
    for (const y of [318, 488]) {
      g.fillStyle(0x6b4226).fillRect(20, y, 1000, 18);
      g.fillStyle(0x3d2412, 0.5).fillRect(20, y + 18, 1000, 6);
    }
    // Counter.
    if (!market) g.fillStyle(0x7f4f24).fillRect(0, 560, W, H - 560);
    g.fillStyle(0x9c6644).fillRect(0, 548, W, 22);
    g.fillStyle(0x3d2412, 0.35).fillRect(0, 570, W, 6);
    // Sign.
    g.fillStyle(0x3d2412).fillRoundedRect(28, 14, 380, 60, 14);
    g.fillStyle(0xffd166).fillRoundedRect(34, 20, 368, 48, 10);
    this.add.text(218, 44, 'Лавка Пломбира', { fontFamily: FONT, fontSize: '34px', color: '#3d2b1f', fontStyle: 'bold' }).setOrigin(0.5);
    this.walrus = this.add.image(1140, 420, 'char-walrus').setDisplaySize(220, 220).setDepth(2);
    this.tweens.add({ targets: this.walrus, angle: 2, yoyo: true, repeat: -1, duration: 1400, ease: 'Sine.easeInOut' });
    const hit = this.add.rectangle(1140, 420, 200, 200, 0, 0).setInteractive({ useHandCursor: true }).setDepth(3);
    hit.on('pointerup', () => {
      if (this.lastLine) void this.talk(...this.lastLine);
    });
  }

  private drawWallet() {
    const x = 560;
    const y = 44;
    const g = this.add.graphics({ x, y }).setDepth(OVERLAY_DEPTH + 10);
    g.fillStyle(0x0b2233, 0.35).fillRoundedRect(-90, -26, 180, 58, 29);
    g.fillStyle(0xffffff).fillRoundedRect(-90, -30, 180, 58, 29);
    g.lineStyle(5, 0x14365a).strokeRoundedRect(-90, -30, 180, 58, 29);
    this.add.star(x - 50, y - 1, 5, 12, 26, 0xffc300).setStrokeStyle(4, 0xb87700).setDepth(OVERLAY_DEPTH + 10);
    this.walletText = this.add
      .text(x + 20, y - 1, String(this.balance), { fontFamily: FONT, fontSize: '36px', color: '#14365a', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setDepth(OVERLAY_DEPTH + 10);
  }

  private refreshWallet() {
    this.walletText?.setText(String(this.balance));
    if (this.walletText) this.tweens.add({ targets: this.walletText, scale: 1.25, yoyo: true, duration: 140 });
  }

  private drawTabs() {
    this.tabs.forEach((t) => t.destroy());
    this.tabs = [];
    const shelves = SHELVES.filter((s) => s.shelf !== 'prize' || this.prizes.length > 0);
    const all = [...shelves.map((s) => ({ ...s, act: () => this.showShelf(s.shelf) })), { shelf: 'room' as const, label: 'Моя каюта', color: 0x1b4965, act: () => this.goCabin() }];
    all.forEach((s, i) => {
      const t = button(this, 110 + i * 205, 118, s.label, () => this.mode === 'shelf' && s.act(), { w: 195, h: 64, color: s.color });
      (t.list[1] as Phaser.GameObjects.Text).setFontSize(26);
      t.setData('shelf', s.shelf);
      this.tabs.push(t);
    });
  }

  private markTab(shelf: Shelf | 'room') {
    for (const t of this.tabs) {
      const on = t.getData('shelf') === shelf;
      (t.list[0] as Phaser.GameObjects.Rectangle).setStrokeStyle(on ? 8 : 6, on ? 0xffffff : 0x5c3317);
      t.setAlpha(on ? 1 : 0.8);
    }
  }

  // ---------- shelves ----------

  private clearShelf() {
    this.shelfLayer.forEach((o) => o.destroy());
    this.shelfLayer = [];
  }

  private keepShelf<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.shelfLayer.push(o);
    return o;
  }

  private showShelf(shelf: Shelf) {
    this.shelf = shelf;
    this.clearShelf();
    this.markTab(shelf);
    const items = allItems(this.prizes)
      .filter((i) => i.shelf === shelf)
      .map((i) => offerOf(this.save, i));
    // Up to 12 things in two rows of six; more (the cabin shelf) in two rows of nine, smaller.
    const dense = items.length > 12;
    const cols = dense ? 9 : 6;
    const k = dense ? 0.7 : 1;
    items.forEach((it, i) => {
      const x = dense ? 72 + (i % cols) * 110 : 105 + (i % cols) * 160;
      const y = (dense ? 236 : 245) + Math.floor(i / cols) * 170;
      this.keepShelf(this.card(it, x, y).setScale(k).setData('k', k));
    });
  }

  /** One thing on the shelf: picture, price tag; bought things say «есть». */
  private card(it: Item, x: number, y: number) {
    const can = forSale(this.save, it);
    const afford = this.balance >= it.price;
    const c = this.add.container(x, y);
    const bg = this.add.graphics();
    bg.fillStyle(0x000000, 0.2).fillRoundedRect(-66, -62, 140, 140, 18);
    bg.fillStyle(can ? 0xfffaf0 : 0xd8f3dc).fillRoundedRect(-70, -68, 140, 140, 18);
    bg.lineStyle(4, this.save.goal === it.id ? 0x7b2cbf : 0x3d2b1f).strokeRoundedRect(-70, -68, 140, 140, 18);
    c.add(bg);
    const level = it.shelf === 'cabin' ? levelOf(this.save, it.id) : 0;
    if (it.shelf === 'prize') {
      c.add(this.add.image(0, -22, PICTURE('gift')).setDisplaySize(78, 78));
      c.add(this.add.text(0, 30, it.ru, { fontFamily: FONT, fontSize: '17px', color: '#3d2b1f', align: 'center', wordWrap: { width: 130 } }).setOrigin(0.5));
    } else {
      c.add(this.add.image(0, -8, PICTURE(it.id)).setDisplaySize(100, 100));
    }
    if (level > 0) {
      // ★★☆: how far the thing is improved; ⬆ on the tag = the next price improves it.
      for (let i = 0; i < MAX_THING_LEVEL; i++) {
        const on = i < level;
        c.add(this.add.star(-22 + i * 22, -54, 5, 5, 11, on ? 0xffc300 : 0xdee2e6).setStrokeStyle(2, on ? 0xb87700 : 0x868e96));
      }
    }
    if (can) {
      const tag = this.add.container(0, 82);
      const tg = this.add.graphics();
      tg.fillStyle(afford ? 0xffd166 : 0xadb5bd).fillRoundedRect(-58, -20, 116, 40, 20).lineStyle(3, 0x3d2b1f).strokeRoundedRect(-58, -20, 116, 40, 20);
      const icon = level > 0 ? this.add.text(-34, 0, '⬆', { fontFamily: FONT, fontSize: '24px', color: '#7b2cbf', fontStyle: 'bold' }).setOrigin(0.5) : this.add.star(-30, 0, 5, 6, 13, 0xffc300).setStrokeStyle(2, 0xb87700);
      tag.add([tg, icon, this.add.text(14, 0, String(it.price), { fontFamily: FONT, fontSize: '26px', color: '#3d2b1f', fontStyle: 'bold' }).setOrigin(0.5)]);
      c.add(tag);
    } else {
      c.add(this.add.text(0, 82, '✓ есть', { fontFamily: FONT, fontSize: '24px', color: '#2d6a4f', fontStyle: 'bold', stroke: '#ffffff', strokeThickness: 5 }).setOrigin(0.5));
    }
    if (this.save.goal === it.id && can) c.add(this.add.text(52, -58, '🐷', { fontSize: '30px' }).setOrigin(0.5));
    c.setSize(140, 170).setInteractive({ useHandCursor: true });
    const k = () => (c.getData('k') as number | undefined) ?? 1;
    c.on('pointerdown', () => c.setScale(0.95 * k()));
    c.on('pointerout', () => c.setScale(k()));
    c.on('pointerup', () => {
      c.setScale(k());
      if (this.mode !== 'shelf') return;
      void this.pick(it);
    });
    return c;
  }

  private async pick(it: Item) {
    if (!forSale(this.save, it)) {
      void this.talk(...(it.shelf === 'prize' || !ENGLISH[it.id] ? [] : [english(it.id)]), phrase('walrus.shop.owned'));
      return;
    }
    if (this.balance < it.price) {
      await this.saveUp(it);
      return;
    }
    this.openCounter(it);
  }

  // ---------- piggy bank ----------

  private drawGoal() {
    this.goalBox?.destroy();
    this.goalBox = undefined;
    const goal = this.goal();
    if (!goal) return;
    const x = 1140;
    const y = 200;
    const c = this.add.container(x, y).setDepth(4);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.2).fillRoundedRect(-118, -56, 240, 118, 20);
    g.fillStyle(0xfff3d6).fillRoundedRect(-122, -62, 240, 118, 20).lineStyle(4, 0x7b2cbf).strokeRoundedRect(-122, -62, 240, 118, 20);
    c.add(g);
    c.add(this.add.text(-110, -46, '🐷 Копилка', { fontFamily: FONT, fontSize: '20px', color: '#7b2cbf', fontStyle: 'bold' }).setOrigin(0, 0.5));
    const pic = goal.item.shelf === 'prize' ? PICTURE('gift') : PICTURE(goal.item.id);
    c.add(this.add.image(-74, 10, pic).setDisplaySize(64, 64));
    const bw = 130;
    const part = goal.have / goal.item.price;
    c.add(this.add.rectangle(-30, 0, bw, 22, 0xe9ecef).setOrigin(0, 0.5).setStrokeStyle(3, 0x3d2b1f));
    c.add(this.add.rectangle(-30, 0, Math.max(4, bw * part), 22, goal.missing ? 0xffc300 : 0x2dc653).setOrigin(0, 0.5));
    c.add(this.add.text(35, 0, `${goal.have} / ${goal.item.price}`, { fontFamily: FONT, fontSize: '17px', color: '#3d2b1f', fontStyle: 'bold' }).setOrigin(0.5));
    c.add(this.add.text(35, 32, goal.missing ? `ещё ${goal.missing}` : 'хватает!', { fontFamily: FONT, fontSize: '22px', color: goal.missing ? '#7b2cbf' : '#2d6a4f', fontStyle: 'bold' }).setOrigin(0.5));
    c.setSize(240, 118).setInteractive({ useHandCursor: true });
    c.on('pointerup', () => {
      if (this.mode !== 'shelf') return;
      if (this.shelf !== goal.item.shelf) this.showShelf(goal.item.shelf);
      void this.pick(goal.item);
    });
    if (!goal.missing) this.tweens.add({ targets: c, scale: 1.06, yoyo: true, repeat: -1, duration: 500 });
    this.goalBox = c;
  }

  /**
   * Too expensive: "У тебя 23, а нужно 35. Сколько ещё накопить?" — the child
   * finds the difference, and the thing goes to the piggy bank.
   */
  private async saveUp(it: Item) {
    this.mode = 'busy';
    const have = this.balance;
    const missing = it.price - have;
    const item = `missing:${it.price}-${have}`;
    this.run?.ask(item, { price: it.price, have });
    const layer: Phaser.GameObjects.GameObject[] = [];
    const keep = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(OVERLAY_DEPTH);
      layer.push(o);
      return o;
    };
    keep(this.add.rectangle(520, 340, 1000, 400, 0x0b2233, 0.85).setStrokeStyle(5, 0xffd166));
    keep(this.add.text(520, 190, `У тебя ★ ${have}, а нужно ★ ${it.price}`, { fontFamily: FONT, fontSize: '38px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5));
    keep(this.add.text(520, 250, 'Сколько ещё накопить?', { fontFamily: FONT, fontSize: '34px', color: '#ffd166' }).setOrigin(0.5));
    const right = await this.askNumber(missing, item, keep, [phrase('walrus.shop.notenough', { a: have, b: it.price })], () => phrase('walrus.shop.goal.wrong', { a: have, b: it.price }), have, it.price);
    layer.forEach((o) => o.destroy());
    if (right === undefined) return;
    this.save = { ...this.save, goal: it.id };
    saveShop(this.save);
    this.run?.event('goal', { item: it.id, price: it.price, have });
    track('shop', 'shop.goal', { item: it.id });
    this.drawGoal();
    this.showShelf(this.shelf);
    this.mode = 'shelf';
    await this.talk(phrase('walrus.shop.goal', { n: missing }));
  }

  /**
   * Three number buttons; the right one goes on. A wrong answer gets the hint
   * (count from a to b on a strip), the second one shows the answer.
   * Resolves with the answer, or undefined if the scene ended.
   */
  private async askNumber(
    right: number,
    item: string,
    keep: <T extends Phaser.GameObjects.GameObject>(o: T) => T,
    question: Utterance[],
    hint: () => Utterance,
    from: number,
    to: number,
    cx = 520,
  ): Promise<number | undefined> {
    const opts = options(right, this.rng);
    let misses = 0;
    let strip: Phaser.GameObjects.GameObject[] = [];
    const askedAt = Date.now();
    void this.talk(...question);
    return new Promise((resolve) => {
      const btns = opts.map((n, i) =>
        keep(
          button(this, cx + (i - 1) * 205, 390, String(n), () => {
            if (!this.sys.isActive()) return resolve(undefined);
            const ok = n === right;
            this.run?.answer({ item, correct: ok, firstTry: misses === 0, chosen: ok ? undefined : String(n), ms: Date.now() - askedAt, skill: 'math' });
            if (ok) {
              bell(this);
              strip.forEach((o) => o.destroy());
              (btns[i]!.list[0] as Phaser.GameObjects.Rectangle).setFillStyle(0x2dc653);
              this.time.delayedCall(450, () => resolve(n));
              return;
            }
            beep(this, [220, 180], 0.12, 'square', 0.05);
            misses++;
            this.cameras.main.shake(150, 0.004);
            btns[i]!.setAlpha(0.35).disableInteractive();
            strip.forEach((o) => o.destroy());
            strip = this.countStrip(from, to, keep, cx);
            if (misses === 1) void this.talk(hint());
            else {
              btns.forEach((b, j) => opts[j] === right || b.setAlpha(0.35).disableInteractive());
              this.tweens.add({ targets: btns[opts.indexOf(right)], scale: 1.12, yoyo: true, repeat: 3, duration: 220 });
              void this.talk(phrase('walrus.shop.ask.show', { a: from, b: to, n: right }));
            }
          }, { w: 175, h: 100, color: 0x1b4965 }),
        ),
      );
      btns.forEach((b) => (b.list[1] as Phaser.GameObjects.Text).setFontSize(56));
      this.events.once('shutdown', () => resolve(undefined));
    });
  }

  /**
   * Counting on from a to b: a dot per step when it is short, a jump of ten and
   * then single steps when it is long (23 → 33 → 34 → 35).
   */
  private countStrip(from: number, to: number, keep: <T extends Phaser.GameObjects.GameObject>(o: T) => T, cx: number): Phaser.GameObjects.GameObject[] {
    const out: Phaser.GameObjects.GameObject[] = [];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => {
      out.push(keep(o));
      return o;
    };
    const hops: number[] = [];
    let at = from;
    while (to - at >= 10 && hops.length < 9) hops.push((at += 10));
    while (at < to && hops.length < 20) hops.push(++at);
    const stops = [from, ...hops];
    const step = Math.min(80, 860 / stops.length);
    const x0 = cx - ((stops.length - 1) * step) / 2;
    const y = 500;
    stops.forEach((n, i) => {
      const x = x0 + i * step;
      if (i > 0) {
        const jump = n - stops[i - 1]!;
        const arc = add(this.add.graphics());
        arc.lineStyle(4, jump === 10 ? 0xffc300 : 0x90e0ef).beginPath();
        const px = x - step;
        arc.arc((px + x) / 2, y - 4, step / 2, Math.PI, 0, false).strokePath();
        add(this.add.text((px + x) / 2, y - step / 2 - 18, `+${jump}`, { fontFamily: FONT, fontSize: '18px', color: jump === 10 ? '#ffc300' : '#90e0ef', fontStyle: 'bold' }).setOrigin(0.5));
      }
      add(this.add.circle(x, y + 10, 18, i === 0 ? 0xffd166 : i === stops.length - 1 ? 0x2dc653 : 0xffffff).setStrokeStyle(3, 0x0b2233));
      add(this.add.text(x, y + 10, String(n), { fontFamily: FONT, fontSize: n >= 100 ? '13px' : '16px', color: '#0b2233', fontStyle: 'bold' }).setOrigin(0.5));
    });
    return out;
  }

  // ---------- paying ----------

  private keepCounter<T extends Phaser.GameObjects.GameObject>(o: T): T {
    (o as unknown as Phaser.GameObjects.Components.Depth).setDepth?.(OVERLAY_DEPTH);
    this.counterLayer.push(o);
    return o;
  }

  private clearCounter() {
    this.counterLayer.forEach((o) => o.destroy());
    this.counterLayer = [];
    this.tray.forEach((t) => t.obj.destroy());
    this.tray = [];
    this.sumText = undefined;
  }

  private openCounter(it: Item) {
    this.mode = 'counter';
    this.item = it;
    this.run?.event('pick', { item: it.id, price: it.price, balance: this.balance });
    this.keepCounter(this.add.rectangle(520, 345, 1010, 410, 0x0b2233, 0.88).setStrokeStyle(5, 0xffd166));
    // The thing and its price on the left.
    const pic = it.shelf === 'prize' ? PICTURE('gift') : PICTURE(it.id);
    this.keepCounter(this.add.image(150, 300, pic).setDisplaySize(170, 170));
    this.keepCounter(this.add.text(150, 410, it.shelf === 'prize' ? it.ru : ENGLISH[it.id] ?? it.ru, { fontFamily: FONT, fontSize: '28px', color: '#ffffff', align: 'center', wordWrap: { width: 230 } }).setOrigin(0.5));
    this.keepCounter(this.add.star(110, 480, 5, 14, 30, 0xffc300).setStrokeStyle(4, 0xb87700));
    this.keepCounter(this.add.text(170, 480, String(it.price), { fontFamily: FONT, fontSize: '52px', color: '#ffd166', fontStyle: 'bold' }).setOrigin(0.5));
    // The counter tray.
    const tg = this.keepCounter(this.add.graphics());
    tg.fillStyle(0x9c6644).fillRoundedRect(330, 210, 620, 218, 24).lineStyle(5, 0x3d2412).strokeRoundedRect(330, 210, 620, 218, 24);
    this.keepCounter(this.add.text(640, 186, 'Прилавок: клади монеты сюда', { fontFamily: FONT, fontSize: '22px', color: '#ffd166' }).setOrigin(0.5));
    this.sumText = this.keepCounter(this.add.text(640, 462, '', { fontFamily: FONT, fontSize: '32px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5));
    this.extraTold = false;
    this.payButtons = [
      this.keepCounter(button(this, 870, 512, 'Плачу!', () => void this.pay(), { w: 200, h: 72, color: 0x2a9d8f })),
      this.keepCounter(button(this, 410, 512, 'Назад', () => this.mode === 'counter' && this.cancel(), { w: 160, h: 64, color: 0x6c757d })),
    ];
    this.refreshSum();
    void this.talk(...this.priceLines(it), phrase('walrus.shop.pay'));
  }

  private cancel() {
    this.run?.event('cancel', { item: this.item?.id ?? '' });
    this.returnTray();
    this.clearCounter();
    this.item = undefined;
    this.mode = 'shelf';
  }

  private refreshSum() {
    if (!this.sumText || !this.item) return;
    const sum = traySum(this.tray.map((t) => t.coin));
    this.sumText.setText(`На прилавке ${sum} из ${this.item.price}`);
    this.sumText.setColor(sum >= this.item.price ? '#80ed99' : '#ffffff');
  }

  /** Coins left in the purse after what is on the tray. */
  private left(c: Coin) {
    return this.save.purse[c] - this.tray.filter((t) => t.coin === c).length;
  }

  private trayPos(i: number) {
    const row = Math.floor(i / TRAY.cols);
    const col = i % TRAY.cols;
    return { x: TRAY.x - ((TRAY.cols - 1) * TRAY.step) / 2 + col * TRAY.step, y: TRAY.top + row * TRAY.rowStep };
  }

  private toTray(c: Coin) {
    if (this.mode !== 'counter' || this.left(c) <= 0) return;
    if (this.tray.length >= TRAY.cols * TRAY.rows) return;
    const from = this.stacks[c]!;
    const obj = this.coin(c, from.x, from.y).setDepth(OVERLAY_DEPTH + 2);
    const slot = this.tray.length;
    this.tray.push({ coin: c, obj });
    const p = this.trayPos(slot);
    // Tappable only once it lies on the counter: a quick second tap on the stack must not catch it in flight.
    this.tweens.add({
      targets: obj, x: p.x, y: p.y, duration: 260, ease: 'Cubic.easeOut',
      onComplete: () => {
        if (!obj.active) return;
        obj.setSize(COIN_LOOK[c].r * 2, COIN_LOOK[c].r * 2).setInteractive({ useHandCursor: true });
        obj.on('pointerup', () => this.fromTray(obj));
      },
    });
    beep(this, [880], 0.06);
    this.refreshPurse();
    this.refreshSum();
  }

  private fromTray(obj: Phaser.GameObjects.Container) {
    if (this.mode !== 'counter') return;
    const i = this.tray.findIndex((t) => t.obj === obj);
    if (i < 0) return;
    const [t] = this.tray.splice(i, 1);
    const to = this.stacks[t!.coin]!;
    obj.disableInteractive();
    this.tweens.killTweensOf(obj);
    this.tweens.add({ targets: obj, x: to.x, y: to.y, duration: 220, onComplete: () => obj.destroy() });
    this.tray.forEach((x, k) => {
      const p = this.trayPos(k);
      this.tweens.killTweensOf(x.obj);
      this.tweens.add({ targets: x.obj, x: p.x, y: p.y, duration: 160 });
    });
    this.refreshPurse();
    this.refreshSum();
  }

  private returnTray() {
    for (const t of [...this.tray]) this.fromTray(t.obj);
  }

  private async pay() {
    if (this.mode !== 'counter' || !this.item) return;
    const it = this.item;
    const tray = this.tray.map((t) => t.coin);
    const check = checkPay(tray, it.price);
    if (!check.ok && check.reason === 'short') {
      this.run?.event('pay.short', { item: it.id, sum: traySum(tray), price: it.price });
      beep(this, [220, 180], 0.12, 'square', 0.05);
      void this.talk(phrase('walrus.shop.short', { n: check.missing }));
      return;
    }
    if (!check.ok && check.reason === 'extra') {
      this.run?.event('pay.extra', { item: it.id, sum: traySum(tray), price: it.price, coin: check.coin });
      // First time Plombir only points at the extra coin; the second time he gives it back himself.
      const extra = this.tray.filter((t) => t.coin === check.coin).pop()!;
      if (!this.extraTold) {
        this.extraTold = true;
        this.tweens.add({ targets: extra.obj, scale: 1.3, yoyo: true, repeat: 3, duration: 200 });
        void this.talk(phrase('walrus.shop.extra'));
      } else {
        this.mode = 'busy';
        await this.talk(phrase('walrus.shop.extra.back'));
        this.mode = 'counter';
        this.fromTray(extra.obj);
      }
      return;
    }
    if (!check.ok) return;
    this.mode = 'busy';
    const paid = traySum(tray);
    // Coins go to Plombir.
    this.tray.forEach((t, i) => this.tweens.add({ targets: t.obj, x: 1120, y: 420, scale: 0.4, alpha: 0, delay: i * 40, duration: 380, onComplete: () => t.obj.destroy() }));
    this.tray = [];
    const { save, change } = buy(this.save, it, tray);
    if (change > 0) {
      const layer: Phaser.GameObjects.GameObject[] = [];
      const keep = <T extends Phaser.GameObjects.GameObject>(o: T): T => this.keepCounter(o);
      keep(this.add.text(640, 260, `Ты дал ${paid}, цена ${it.price}`, { fontFamily: FONT, fontSize: '34px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5).setDepth(OVERLAY_DEPTH + 1));
      keep(this.add.text(640, 312, 'Сколько сдачи?', { fontFamily: FONT, fontSize: '32px', color: '#ffd166' }).setOrigin(0.5).setDepth(OVERLAY_DEPTH + 1));
      this.sumText?.setVisible(false);
      this.payButtons.forEach((b) => b.setVisible(false).disableInteractive());
      const got = await this.askNumber(change, `change:${paid}-${it.price}`, (o) => {
        layer.push(o);
        return keep(o);
      }, [phrase('walrus.shop.ask', { a: paid, b: it.price })], () => phrase('walrus.shop.ask.hint', { a: it.price, b: paid }), it.price, paid, 640);
      if (got === undefined) return;
    }
    this.save = save;
    saveShop(save);
    this.run?.event('buy', { item: it.id, shelf: it.shelf, price: it.price, paid, change });
    track('shop', 'shop.buy', { item: it.id, price: it.price, change });
    this.clearCounter();
    this.refreshWallet();
    if (change > 0) {
      await this.changeBack(change);
      if (!(await this.talk(phrase('walrus.shop.change', { n: change }), ...(englishNumber(change) ? [english(`n${change}`)] : [])))) return;
    } else {
      this.drawPurse();
      if (!(await this.talk(phrase('walrus.shop.exact')))) return;
    }
    await this.deliver(it);
    this.item = undefined;
    this.drawGoal();
    this.showShelf(this.shelf);
    this.mode = 'shelf';
  }

  /** Plombir's change flies coin by coin into the purse. */
  private async changeBack(change: number) {
    const coins: Coin[] = [];
    let left = change;
    for (const c of COINS) while (left >= c) {
      coins.push(c);
      left -= c;
    }
    this.drawPurse(coins);
    for (let i = 0; i < coins.length; i++) {
      const c = coins[i]!;
      const to = this.stacks[c]!;
      const o = this.coin(c, 1120, 400).setDepth(OVERLAY_DEPTH + 2).setScale(0.5);
      this.tweens.add({
        targets: o, x: to.x, y: to.y, scale: 1, duration: 420, delay: i * 220, ease: 'Cubic.easeOut',
        onComplete: () => {
          o.destroy();
          beep(this, [990], 0.06);
          this.bumpStack(c);
        },
      });
    }
    await this.wait(coins.length * 220 + 450);
  }

  /** After paying: a treat goes to a crew member, a thing to the cabin, a prize to the parents. */
  private async deliver(it: Item) {
    if (it.shelf === 'treat') {
      await this.treat(it);
      return;
    }
    if (it.shelf === 'prize') {
      const layer = [
        this.keepCounter(this.add.rectangle(520, 345, 1010, 410, 0x0b2233, 0.9).setStrokeStyle(5, 0xffd166)),
        this.keepCounter(this.add.image(520, 290, PICTURE('gift')).setDisplaySize(170, 170)),
        this.keepCounter(this.add.text(520, 420, it.ru, { fontFamily: FONT, fontSize: '40px', color: '#ffd166', fontStyle: 'bold', align: 'center', wordWrap: { width: 900 } }).setOrigin(0.5)),
        this.keepCounter(this.add.text(520, 490, 'Покажи папе или маме!', { fontFamily: FONT, fontSize: '30px', color: '#ffffff' }).setOrigin(0.5)),
      ];
      await this.talk(phrase('walrus.shop.prize'));
      await this.wait(2500);
      layer.forEach((o) => o.destroy());
      this.counterLayer = [];
      return;
    }
    const pic = this.add.image(520, 330, PICTURE(it.id)).setDisplaySize(200, 200).setDepth(OVERLAY_DEPTH + 3);
    const level = levelOf(this.save, it.id);
    if (it.shelf === 'cabin' && level >= 2) {
      // Improved: the thing shines, the new level stars light up.
      const glow = this.add.circle(520, 330, 130, level >= MAX_THING_LEVEL ? 0xffd166 : 0xdff3ff, 0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(OVERLAY_DEPTH + 2);
      const stars = Array.from({ length: MAX_THING_LEVEL }, (_, i) =>
        this.add.star(470 + i * 50, 460, 5, 10, 22, i < level ? 0xffc300 : 0x5a3418).setStrokeStyle(3, 0xb87700).setDepth(OVERLAY_DEPTH + 3).setScale(0),
      );
      stars.forEach((s, i) => this.tweens.add({ targets: s, scale: 1, delay: i * 180, duration: 260, ease: 'Back.easeOut' }));
      this.tweens.add({ targets: glow, scale: { from: 0.8, to: 1.15 }, yoyo: true, repeat: 3, duration: 300 });
      bell(this);
      await this.talk(english(it.id), phrase('walrus.shop.upgrade'));
      await this.wait(400);
      glow.destroy();
      stars.forEach((s) => s.destroy());
    } else {
      void this.talk(english(it.id), phrase('walrus.shop.cabin'));
      await this.wait(1200);
    }
    const room = this.tabs.find((t) => t.getData('shelf') === 'room');
    await new Promise<void>((r) => this.tweens.add({ targets: pic, x: room?.x ?? 900, y: room?.y ?? 118, scale: 0.1, duration: 600, ease: 'Cubic.easeIn', onComplete: () => r() }));
    pic.destroy();
    if (room) this.tweens.add({ targets: room, scale: 1.15, yoyo: true, duration: 160, repeat: 1 });
    await voice.idle(6000);
  }

  /** The crew lines up; the child gives the treat to one of them, who is happy. */
  private async treat(it: Item) {
    this.keepCounter(this.add.rectangle(520, 345, 1010, 410, 0x0b2233, 0.9).setStrokeStyle(5, 0xffd166));
    const food = this.keepCounter(this.add.image(520, 210, PICTURE(it.id)).setDisplaySize(110, 110));
    void this.talk(phrase('walrus.shop.treat.who'));
    const who = await new Promise<FaceChar | undefined>((resolve) => {
      FACE_CHARS.forEach((ch, i) => {
        const x = 100 + i * 168;
        const c = this.keepCounter(this.add.container(x, 380));
        c.add(this.add.rectangle(0, 0, 150, 170, 0xfffaf0).setStrokeStyle(4, 0x3d2b1f));
        c.add(this.add.image(0, -14, faceKey(ch, 'calm')).setDisplaySize(130, 130));
        c.add(this.add.text(0, 66, CHAR_NAME[ch], { fontFamily: FONT, fontSize: '17px', color: '#3d2b1f', fontStyle: 'bold' }).setOrigin(0.5));
        c.setSize(150, 170).setInteractive({ useHandCursor: true }).setData('char', ch);
        c.on('pointerup', () => resolve(ch));
      });
      this.events.once('shutdown', () => resolve(undefined));
    });
    if (!who) return;
    this.counterLayer.forEach((o) => o instanceof Phaser.GameObjects.Container && o.disableInteractive());
    const card = this.counterLayer.find((o) => o.getData?.('char') === who) as Phaser.GameObjects.Container;
    await new Promise<void>((r) => this.tweens.add({ targets: food, x: card.x, y: card.y - 20, scale: 0.2, duration: 500, ease: 'Cubic.easeIn', onComplete: () => r() }));
    food.setVisible(false);
    (card.list[1] as Phaser.GameObjects.Image).setTexture(faceKey(who, 'happy'));
    this.tweens.add({ targets: card, scale: 1.15, yoyo: true, duration: 220, repeat: 1 });
    bell(this);
    this.save = feed(this.save, who);
    saveShop(this.save);
    this.run?.event('feed', { item: it.id, who });
    await this.talk(english('thanks'), english('emo.happy'));
    await this.wait(400);
    this.clearCounter();
  }

  // ---------- purse ----------

  private coin(c: Coin, x: number, y: number) {
    const look = COIN_LOOK[c];
    const o = this.add.container(x, y);
    o.add(this.add.circle(3, 4, look.r, 0x000000, 0.25));
    o.add(this.add.circle(0, 0, look.r, look.fill).setStrokeStyle(4, look.rim));
    o.add(this.add.circle(0, 0, look.r - 8, look.fill).setStrokeStyle(2, look.rim, 0.6));
    const gleam = this.add.graphics();
    gleam.lineStyle(3, 0xffffff, 0.72).beginPath().arc(0, 0, look.r - 4, 3.46, 4.98).strokePath();
    gleam.lineStyle(3, 0x452008, 0.28).beginPath().arc(0, 0, look.r - 4, 0.32, 1.8).strokePath();
    o.add(gleam);
    o.add(this.add.text(0, 0, String(c), { fontFamily: FONT, fontSize: `${Math.round(look.r * 0.9)}px`, color: look.text, fontStyle: 'bold' }).setOrigin(0.5));
    return o;
  }

  /** Three stacks of coins at the bottom; `incoming` coins are not shown yet (they are flying in). */
  private drawPurse(incoming: Coin[] = []) {
    Object.values(this.stacks).forEach((s) => s?.destroy());
    this.stacks = {};
    for (const c of COINS) {
      const shown = this.save.purse[c] - incoming.filter((x) => x === c).length;
      const s = this.add.container(STACK_X[c], PURSE_Y).setDepth(OVERLAY_DEPTH + 1);
      s.setData('shown', shown);
      this.stacks[c] = s;
      this.fillStack(s, c, shown);
      s.setSize(COIN_LOOK[c].r * 2 + 90, 100).setInteractive({ useHandCursor: true });
      s.on('pointerup', () => this.toTray(c));
    }
  }

  private fillStack(s: Phaser.GameObjects.Container, c: Coin, n: number) {
    s.removeAll(true);
    const k = Math.min(4, n);
    for (let i = 0; i < Math.max(1, k); i++) {
      const o = this.coin(c, -i * 5, -i * 7);
      if (n === 0) o.setAlpha(0.25);
      s.add(o);
    }
    s.add(this.add.text(COIN_LOOK[c].r + 14, 4, `× ${n}`, { fontFamily: FONT, fontSize: '30px', color: '#ffffff', fontStyle: 'bold', stroke: '#3d2412', strokeThickness: 6 }).setOrigin(0, 0.5));
  }

  /** Counts on the stacks minus the coins on the tray. */
  private refreshPurse() {
    for (const c of COINS) {
      const s = this.stacks[c];
      if (s) this.fillStack(s, c, this.left(c));
    }
  }

  private bumpStack(c: Coin) {
    const s = this.stacks[c];
    if (!s) return;
    const n = (s.getData('shown') as number) + 1;
    s.setData('shown', n);
    this.fillStack(s, c, n);
    this.tweens.add({ targets: s, scale: 1.15, yoyo: true, duration: 120 });
  }

  // ---------- the captain's cabin ----------

  /** «Моя каюта» is its own scene: things in their places, each opens a game. */
  private goCabin() {
    this.talkToken++;
    voice.stop();
    this.run?.event('cabin');
    this.scene.start('Cabin');
  }
}
