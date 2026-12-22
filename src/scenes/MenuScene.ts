import Phaser from 'phaser';
import { menuIcon } from '../art/rich';
import { voice } from '../core/audio';
import { join, phrase, type PhraseId, type Utterance } from '../core/phrases';
import { analytics, track } from '../core/analytics';
import {
  addEvent,
  lastPlayed,
  pickTip,
  progressFromEvents,
  progressOf,
  totalStars,
  type ProgressMap,
} from '../core/menuProgress';
import type { GameState } from '../game-state';
import { GAMES, type GameEntry } from '../games/registry';
import { openParentGate } from '../parent/gate';
import { lastWarmup, needsWarmup, readWeek, WEEK_COINS, WEEK_GOAL, weekGame, weekOf, weekRuns, writeWeek } from '../core/daily';
import { chooseOneMore, currentRest, REST_COINS, sinceLastPlay, BREAK_MS, takeRest } from '../core/playTime';
import { addCoins } from '../core/treasure';
import { balanceOf, goalOf, loadPrizes, loadShop } from '../core/shop';
import { RETURN_TO } from '../games/common/home';
import { readWordLog } from '../core/wordLog';
import { WARMUP_POOL } from './DailyScene';
import { button, onTap, FONT, H, W } from './ui';

const OPENED_KEY = 'menu-opened';
/** Tile size and the distance between tile centres in the carousel. */
const TILE_W = 280;
const TILE_H = 360;
const STEP = 310;
/** Vertical centre of the carousel. */
const CY = 368;
/** Tiles next to the focused one are this much smaller. */
const SIDE_SCALE = 0.84;
/** A pointer that moved more than this is a swipe, not a tap. */
const DRAG_PX = 14;

function readOpened(): string[] {
  try {
    return JSON.parse(localStorage.getItem(OPENED_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

// ---------- progress, shared by every menu visit ----------

let progress: ProgressMap | undefined;
let loading: Promise<ProgressMap> | undefined;
let listening = false;

/**
 * Progress from the event log: read once, then kept up to date from new events.
 * `fresh` re-reads the log (after events were imported from another device).
 */
export function loadMenuProgress(fresh = false): Promise<ProgressMap> {
  if (!listening) {
    listening = true;
    analytics.onEvent((e) => progress && addEvent(progress, e));
  }
  if (fresh) loading = undefined;
  loading ??= analytics
    .all()
    .then((events) => (progress = progressFromEvents(events)))
    .catch(() => (progress = {}));
  return loading;
}

/** What Rumb says about a game: its own voiced line, or the title for a game added without one. */
function gameLine(g: GameEntry): Utterance {
  try {
    return phrase(`rumb.menu.game.${g.id}` as PhraseId);
  } catch {
    return { show: g.title, segs: [{ id: '', show: g.title, say: g.title, voiced: false }], speaker: 'rumb' };
  }
}

interface Tile {
  game: GameEntry;
  box: Phaser.GameObjects.Container;
  ring: Phaser.GameObjects.Graphics;
  play: Phaser.GameObjects.Container;
  stars: Phaser.GameObjects.Container;
  starText: Phaser.GameObjects.Text;
}

/**
 * Main menu, the first screen. Built for a child who does not read yet:
 *  - one row of big picture tiles, one choice in the middle at a time;
 *  - every tile says its name aloud when it comes to the middle;
 *  - the middle tile starts with one more tap (or its green ▶), a side tile
 *    first slides to the middle, so a stray tap never throws the child into a game;
 *  - Rumb suggests a game (new ones first, then the one played longest ago) and the
 *    row opens on it;
 *  - each tile shows the stars collected in that game, the top corner shows the total,
 *    and new stars since the last visit fly in.
 * Swipe, tap, mouse wheel, arrow keys + Enter (and anything mapped to them: gamepad,
 * TV remote) all move the same focus. Tile order never changes, so the child can
 * remember where a game lives.
 */
export class MenuScene extends Phaser.Scene {
  /** Gamepad layer: the pad is turned into arrow keys + Enter, which this scene handles itself. */
  padMode = 'keys' as const;
  private tiles: Tile[] = [];
  private games: GameEntry[] = [];
  /** Scroll position in tiles (0 = first tile in the middle); fractional while moving. */
  private scroll = { pos: 0 };
  private focus = 0;
  private tipId?: string;
  private bubble?: Phaser.GameObjects.Container;
  private bubbleText?: Phaser.GameObjects.Text;
  private bubbleBg?: Phaser.GameObjects.Graphics;
  private dots: Phaser.GameObjects.Arc[] = [];
  private arrows: Phaser.GameObjects.Container[] = [];
  private totalText?: Phaser.GameObjects.Text;
  private totalStar?: Phaser.GameObjects.Star;
  private ready = false;
  private leaving = false;
  private sayTimer?: Phaser.Time.TimerEvent;
  /** Taps on side tiles this visit; the first ones get the "tap again" hint. */
  private hinted = 0;
  /** The soft-finish screen is up: tiles don't open. */
  private resting = false;
  private weekId?: string;
  private weekHave = 0;
  private drag?: { id: number; x: number; y: number; pos: number; moved: boolean; from: number; tile: number };
  private lastWheel = 0;

  constructor() {
    super('Menu');
  }

  preload() {
    for (const g of GAMES) {
      const { key, url, svg } = g.icon;
      if (this.textures.exists(key)) continue;
      if (url) this.load.image(key, url);
      else if (svg) this.load.svg(key, `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`, { scale: 1 });
    }
  }

  create() {
    // Back on the menu: "Домой" in the next game goes here again, not to the cabin.
    this.registry.remove(RETURN_TO);
    const state = this.registry.get('state') as GameState;
    // Back home from a game ("Домой"): whatever was running ends as left in the middle.
    analytics.abandonAll('home');
    this.tiles = [];
    this.dots = [];
    this.arrows = [];
    this.ready = false;
    this.leaving = false;
    this.hinted = 0;
    this.resting = false;
    this.weekId = undefined;
    this.games = GAMES.filter((g) => !g.hidden);
    this.drawBackdrop();

    const title = this.add
      .text(W / 2, 58, `Капитан ${state.profile.childName}`, {
        fontFamily: FONT, fontSize: '50px', color: '#ffffff', fontStyle: 'bold', stroke: '#14365a', strokeThickness: 11,
        shadow: { offsetX: 0, offsetY: 5, color: '#0b2233', blur: 0, fill: true, stroke: true },
      })
      .setOrigin(0.5);

    const parent = this.add.container(W - 112, H - 34);
    const pbg = this.add.graphics();
    pbg.fillStyle(0x0b2233, 0.6).fillRoundedRect(-100, -22, 200, 44, 22);
    parent.add([pbg, this.add.text(0, 0, 'Для родителей', { fontFamily: FONT, fontSize: '21px', color: '#ffffff' }).setOrigin(0.5)]);
    parent.setSize(200, 44).setInteractive({ useHandCursor: true });
    onTap(parent, () => openParentGate(this, state));

    title.setScale(Math.min(1, 620 / title.width));
    if (this.registry.get('menu-unlocked')) {
      void this.start(false);
      track('menu', 'menu.open');
      return;
    }
    // First screen after loading: one big button, the tap unlocks audio.
    const welcomeScale = Math.min(1.3, 690 / title.width);
    title.setY(225).setScale(welcomeScale);
    parent.setVisible(false);
    const rumb = this.add.image(169, 512, this.navigatorKey()).setOrigin(0.45, 0.97).setDisplaySize(244, 244);
    if (!this.textures.exists('menu-cove')) rumb.setPosition(W / 2, 172).setDisplaySize(145, 145);
    const settledScale = Math.min(1, 620 / title.width);
    let entered = false;
    const play = this.playButton(W / 2, 370, () => {
      if (entered) return;
      entered = true;
      const ctx = (this.sound as Phaser.Sound.WebAudioSoundManager).context;
      if (ctx && ctx.state === 'suspended') void ctx.resume();
      voice.unlock();
      this.registry.set('menu-unlocked', true);
      track('menu', 'menu.open', { first: true });
      this.tweens.add({ targets: play, scale: 0, alpha: 0, duration: 250, onComplete: () => play.destroy() });
      this.tweens.add({ targets: title, y: 58, scale: settledScale, duration: 450, ease: 'Cubic.easeOut' });
      rumb.destroy();
      parent.setVisible(true);
      void this.start(true);
    });
  }

  update() {
    if (this.tiles.length) this.layout();
  }

  // ---------- start ----------

  private async start(first: boolean) {
    const map = await loadMenuProgress();
    if (!this.scene.isActive()) return;
    const opened = readOpened();
    const ids = this.games.map((g) => g.id);
    const just = lastPlayed(map);
    this.tipId = pickTip(ids, map, { fresh: this.games.filter((g) => g.isNew && !opened.includes(g.id) && !progressOf(map, g.id).plays).map((g) => g.id), lastPlayed: just });
    // The task of the week: one favourite game, three finished games for a cup.
    const now = Date.now();
    const week = weekOf(now);
    this.weekId = weekGame(week, ids);
    const save = readWeek();
    let weekLine: Utterance | undefined;
    if (this.weekId) {
      this.weekHave = weekRuns(await analytics.all(), this.weekId, now);
      if (!this.scene.isActive()) return;
      const cup = !save.cups.includes(week) && this.weekHave >= WEEK_GOAL;
      if (cup) {
        addCoins(WEEK_COINS);
        writeWeek({ ...save, cups: [...save.cups, week], told: week });
        track('menu', 'week.cup', { game: this.weekId, week });
        weekLine = phrase('rumb.week.done');
        this.time.delayedCall(900, () => this.cupFx());
      } else if (!save.cups.includes(week)) {
        this.tipId = this.weekId;
        if (save.told !== week) {
          writeWeek({ ...save, told: week });
          track('menu', 'week.task', { game: this.weekId, week });
          const g = this.games.find((x) => x.id === this.weekId);
          if (g) weekLine = join(phrase('rumb.week.new'), gameLine(g));
        }
      }
    }
    const tipIndex = Math.max(0, ids.indexOf(this.tipId ?? ''));

    this.drawRumb();
    this.drawTotal(map);
    this.games.forEach((g) => this.tiles.push(this.tile(g, map, opened)));
    this.drawArrows();
    this.drawDots();
    this.drawTipBadge();
    this.drawWeekBadge();
    this.bindInput();

    // The row slides in from where the child last was (or the start) to Rumb's tip.
    const from = Phaser.Math.Clamp((this.registry.get('menu-focus') as number | undefined) ?? 0, 0, this.games.length - 1);
    this.scroll.pos = from;
    this.focus = tipIndex;
    this.layout();
    this.tiles.forEach((t, i) => {
      t.box.setAlpha(0);
      this.tweens.add({ targets: t.box, alpha: 1, delay: 80 + Math.abs(i - from) * 60, duration: 300 });
    });
    this.tweens.add({
      targets: this.scroll, pos: tipIndex, delay: 350, duration: 600 + Math.min(4, Math.abs(tipIndex - from)) * 120, ease: 'Cubic.easeInOut',
      onComplete: () => {
        this.ready = true;
        this.refreshFocus();
      },
    });
    this.refreshFocus();

    const rest = currentRest(now);
    if (rest !== 'play') {
      this.showRest(rest);
      return;
    }
    const tipGame = this.games[tipIndex];
    const line = weekLine ?? (this.goalReady(map) ? phrase('rumb.menu.goal.ready') : undefined) ?? (tipGame ? join(phrase('rumb.menu.tip'), gameLine(tipGame)) : phrase('rumb.menu.hello'));
    this.say(first ? join(phrase('rumb.menu.hello'), line) : line);
  }

  // ---------- task of the week ----------

  /** A cup ribbon on the week's game: «Неделя 1/3». */
  private drawWeekBadge() {
    const t = this.tiles.find((x) => x.game.id === this.weekId);
    if (!t) return;
    const done = readWeek().cups.includes(weekOf(Date.now()));
    const c = this.add.container(0, TILE_H / 2 - 44);
    const g = this.add.graphics();
    g.fillStyle(done ? 0x2dc653 : 0xffb703).fillRoundedRect(-120, -22, 240, 44, 22).lineStyle(4, 0x14365a).strokeRoundedRect(-120, -22, 240, 44, 22);
    const label = done ? '🏆 Кубок недели!' : `🏆 Неделя: ${Math.min(this.weekHave, WEEK_GOAL)} из ${WEEK_GOAL}`;
    c.add([g, this.add.text(0, 0, label, { fontFamily: FONT, fontSize: '23px', color: '#14365a', fontStyle: 'bold' }).setOrigin(0.5)]);
    t.box.add(c);
  }

  private cupFx() {
    if (!this.scene.isActive()) return;
    const cup = this.add.text(W / 2, H / 2, '🏆', { fontSize: '200px' }).setOrigin(0.5).setDepth(900).setScale(0);
    this.tweens.add({ targets: cup, scale: 1, duration: 500, ease: 'Back.easeOut', hold: 1400, yoyo: true, onComplete: () => cup.destroy() });
  }

  // ---------- soft finish ----------

  /**
   * Time is up (core/playTime.ts). 'offer': a chest for stopping now, or one more
   * game. 'final': only the rest; after a 15-minute break the menu comes back.
   */
  private showRest(kind: 'offer' | 'final') {
    this.resting = true;
    track('menu', 'rest.show', { kind });
    const layer: Phaser.GameObjects.GameObject[] = [];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(800);
      layer.push(o);
      return o;
    };
    add(this.add.rectangle(W / 2, H / 2, W, H, 0x0b2233, 0.94).setInteractive());
    add(this.add.image(W / 2, 230, this.navigatorKey()).setDisplaySize(200, 200));
    const chest = add(this.add.image(W / 2, 420, 'crate').setDisplaySize(170, 170));
    this.tweens.add({ targets: chest, angle: { from: -4, to: 4 }, yoyo: true, repeat: -1, duration: 500 });
    add(this.add.text(W / 2, 100, 'Пора отдохнуть, капитан!', { fontFamily: FONT, fontSize: '46px', color: '#ffd166', fontStyle: 'bold', stroke: '#14365a', strokeThickness: 9 }).setOrigin(0.5));
    const close = () => layer.forEach((o) => o.destroy());
    const rest = () => {
      close();
      takeRest();
      addCoins(REST_COINS);
      track('menu', 'rest.take', { kind, coins: REST_COINS });
      this.sleepScreen();
    };
    add(button(this, W / 2 + (kind === 'offer' ? -200 : 0), 590, 'Сундук и отдых', rest, { w: 380, h: 96, color: 0xe09f3e }));
    // Keyboard, gamepad and TV remote: Enter takes the chest.
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Enter' && e.code !== 'Space') return;
      this.input.keyboard?.off('keydown', onKey);
      if (this.resting && layer[0]?.active) rest();
    };
    this.input.keyboard?.on('keydown', onKey);
    if (kind === 'offer') {
      add(button(this, W / 2 + 230, 590, 'Ещё одну игру', () => {
        close();
        chooseOneMore();
        track('menu', 'rest.more');
        this.resting = false;
        this.say(phrase('rumb.rest.more'));
      }, { w: 340, h: 84, color: 0x6c757d }));
    }
    this.say(phrase(kind === 'offer' ? 'rumb.rest.offer' : 'rumb.rest.final'));
  }

  /** «До встречи»: Rumb sleeps; after a real break the menu opens again by itself. */
  private sleepScreen() {
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(800);
      return o;
    };
    add(this.add.rectangle(W / 2, H / 2, W, H, 0x081a2b, 0.92).setInteractive());
    const r = add(this.add.image(W / 2, 300, this.navigatorKey()).setDisplaySize(220, 220).setAngle(-12));
    this.tweens.add({ targets: r, y: 310, yoyo: true, repeat: -1, duration: 1600, ease: 'Sine.easeInOut' });
    add(this.add.text(W / 2 + 140, 190, 'z z z', { fontFamily: FONT, fontSize: '48px', color: '#ffffff' }).setAlpha(0.8));
    add(this.add.text(W / 2, 520, 'Отдыхаем. Кораблю тоже нужен отдых!', { fontFamily: FONT, fontSize: '38px', color: '#ffffff' }).setOrigin(0.5));
    const left = add(this.add.text(W / 2, 590, '', { fontFamily: FONT, fontSize: '28px', color: '#9ad1ff' }).setOrigin(0.5));
    this.say(phrase('rumb.rest.bye'));
    const tick = () => {
      const wait = BREAK_MS - sinceLastPlay();
      if (wait <= 0) {
        this.say(phrase('rumb.rest.back'));
        this.time.delayedCall(2500, () => this.scene.restart());
        return;
      }
      left.setText(`Снова в море через ${Math.ceil(wait / 60000)} мин`);
      this.time.delayedCall(20000, tick);
    };
    tick();
  }

  // ---------- backdrop ----------

  private navigatorKey() {
    return 'char-rumb';
  }

  private drawBackdrop() {
    if (this.textures.exists('menu-cove')) {
      this.add.image(0, 0, 'menu-cove').setOrigin(0).setDisplaySize(W, H);
      if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      // Keep glints in open water. The lighthouse lens is at (158, 101).
      const glow = this.add.graphics({ x: 158, y: 101 });
      for (const radius of [48, 36, 26, 16, 9]) {
        glow.fillStyle(0xfff4b1, 0.14).fillCircle(0, 0, radius);
      }
      this.tweens.add({ targets: glow, alpha: 0.12, duration: 2300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      for (let i = 0; i < 10; i++) {
        const x = 425 + (i * 149) % 440;
        const y = 484 + (i * 53) % 200;
        const glint = this.add.ellipse(x, y, 14 + (i % 4) * 8, 2.5, 0xfffbd9).setAlpha(0);
        this.tweens.add({ targets: glint, x: x + 17, alpha: 0.83, duration: 1300 + 83 * i,
          delay: 320 * i, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      this.drawGulls();
      return;
    }
    // Keep the original procedural scene for an incomplete or old offline cache.
    const sky = this.add.graphics();
    sky.fillGradientStyle(0x48b5e8, 0x48b5e8, 0xbfe9ff, 0xbfe9ff, 1).fillRect(0, 0, W, 470);
    // Sun with slowly turning rays.
    const rays = this.add.graphics({ x: 110, y: 86 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      rays.fillStyle(0xfff3b0, 0.45).fillTriangle(Math.cos(a - 0.12) * 60, Math.sin(a - 0.12) * 60, Math.cos(a + 0.12) * 60, Math.sin(a + 0.12) * 60, Math.cos(a) * 120, Math.sin(a) * 120);
    }
    this.tweens.add({ targets: rays, angle: 360, duration: 60000, repeat: -1 });
    this.add.circle(110, 86, 54, 0xffd166).setStrokeStyle(6, 0xffe8a3);
    [[330, 120, 1], [800, 64, 0.8], [1100, 150, 1.1]].forEach(([x, y, s], i) => {
      const c = this.cloud(x!, y!, s!);
      this.tweens.add({ targets: c, x: `+=${80 + i * 30}`, yoyo: true, repeat: -1, duration: 9000 + i * 2500, ease: 'Sine.easeInOut' });
    });
    // Far island with palms, then the sea in three layers of waves.
    const isl = this.add.graphics();
    isl.fillStyle(0x52b788).fillEllipse(1130, 470, 420, 120);
    isl.fillStyle(0xf4d58d).fillEllipse(1130, 476, 440, 50);
    for (const [px, h] of [[1060, 90], [1180, 120]] as const) {
      isl.lineStyle(10, 0x8d5524).beginPath().moveTo(px, 460).lineTo(px + 14, 460 - h).strokePath();
      isl.fillStyle(0x2d6a4f);
      for (let k = 0; k < 5; k++) {
        const a = -Math.PI + (k / 4) * Math.PI;
        isl.fillEllipse(px + 14 + Math.cos(a) * 34, 460 - h + Math.sin(a) * 12 + 8, 70, 22);
      }
    }
    const waves: [number, number, number][] = [[470, 0x5fa8d3, 0], [530, 0x3a86c8, 1], [600, 0x1b6aa5, 2]];
    for (const [y, color, i] of waves) {
      const g = this.add.graphics({ x: 0, y });
      g.fillStyle(color);
      g.beginPath();
      g.moveTo(-80, 40);
      for (let x = -80; x <= W + 80; x += 10) g.lineTo(x, Math.sin((x / 90) + i) * 9);
      g.lineTo(W + 80, H);
      g.lineTo(-80, H);
      g.closePath();
      g.fillPath();
      g.lineStyle(3, 0xffffff, 0.35);
      g.beginPath();
      for (let x = -80; x <= W + 80; x += 10) (x === -80 ? g.moveTo : g.lineTo).call(g, x, Math.sin((x / 90) + i) * 9);
      g.strokePath();
      this.tweens.add({ targets: g, x: i % 2 ? 40 : -40, yoyo: true, repeat: -1, duration: 3200 + i * 700, ease: 'Sine.easeInOut' });
    }
    for (let i = 0; i < 14; i++) {
      const s = this.add.star(Phaser.Math.Between(20, W - 20), Phaser.Math.Between(500, 700), 4, 2, 7, 0xffffff, 0.8);
      this.tweens.add({ targets: s, alpha: 0, scale: 0.4, yoyo: true, repeat: -1, delay: i * 300, duration: 1200 });
    }
    this.drawGulls();
  }

  private drawGulls() {
    for (let i = 0; i < 2; i++) {
      const gull = this.add.image(-60, 130 + i * 60, 'gull').setDisplaySize(60, 41);
      this.tweens.add({ targets: gull, x: W + 80, duration: 22000 + i * 6000, delay: i * 7000, repeat: -1 });
      this.tweens.add({ targets: gull, y: `+=16`, yoyo: true, repeat: -1, duration: 1300 + i * 200, ease: 'Sine.easeInOut' });
    }
  }

  private cloud(x: number, y: number, s: number) {
    const g = this.add.graphics({ x, y }).setScale(s);
    g.fillStyle(0xffffff, 0.95);
    g.fillCircle(-50, 10, 34).fillCircle(0, -8, 46).fillCircle(52, 8, 36).fillRoundedRect(-84, 4, 170, 40, 20);
    return g;
  }

  /** Rumb on a barrel in the corner, with a speech bubble that shows what he says. */
  private drawRumb() {
    const barrel = this.add.graphics({ x: 74, y: 672 });
    barrel.fillStyle(0x8d5524).fillRoundedRect(-44, -30, 88, 70, 18);
    barrel.fillStyle(0xa0662e).fillRoundedRect(-36, -30, 72, 70, 14);
    barrel.lineStyle(5, 0x5c3317).strokeRoundedRect(-44, -30, 88, 70, 18);
    barrel.lineStyle(4, 0x3d2210).lineBetween(-44, -12, 44, -12).lineBetween(-44, 22, 44, 22);
    const rumb = this.add.image(74, 600, this.navigatorKey()).setDisplaySize(120, 120).setInteractive({ useHandCursor: true });
    this.tweens.add({ targets: rumb, y: 590, angle: 4, yoyo: true, repeat: -1, duration: 1100, ease: 'Sine.easeInOut' });
    onTap(rumb, () => {
      const tip = this.games.find((g) => g.id === this.tipId);
      const i = tip ? this.games.indexOf(tip) : -1;
      if (i >= 0) this.focusTo(i, false);
      this.say(tip ? join(phrase('rumb.menu.tip'), gameLine(tip)) : phrase('rumb.menu.hello'));
    });
    this.bubbleBg = this.add.graphics();
    this.bubbleText = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '22px', color: '#14365a', fontStyle: 'bold' }).setOrigin(0, 0.5);
    this.bubble = this.add.container(150, 668, [this.bubbleBg, this.bubbleText]).setAlpha(0);
  }

  private say(u: Utterance) {
    this.sayTimer?.remove();
    voice.say(u);
    if (!this.bubble || !this.bubbleText || !this.bubbleBg) return;
    const text = u.show.replace(/\s+/g, ' ').trim();
    this.bubbleText.setText(text).setWordWrapWidth(400, true);
    const w = Math.min(440, this.bubbleText.width + 40);
    const h = Math.max(52, this.bubbleText.height + 18);
    this.bubbleText.setPosition(20, 0);
    this.bubble.setY(Math.min(668, H - 8 - h / 2));
    this.bubbleBg.clear();
    this.bubbleBg.fillStyle(0x0b2233, 0.25).fillRoundedRect(2, -h / 2 + 5, w, h, 22);
    this.bubbleBg.fillStyle(0xffffff).fillRoundedRect(0, -h / 2, w, h, 22);
    this.bubbleBg.fillTriangle(2, -8, 2, 12, -20, 8);
    this.bubbleBg.lineStyle(4, 0x14365a).strokeRoundedRect(0, -h / 2, w, h, 22);
    this.bubbleBg.fillStyle(0xffffff).fillRect(-2, -6, 8, 16);
    this.bubbleBg.lineStyle(4, 0x14365a).lineBetween(0, -10, -20, 8).lineBetween(-20, 8, 0, 14);
    this.tweens.killTweensOf(this.bubble);
    this.bubble.setAlpha(1).setScale(0.9);
    this.tweens.add({ targets: this.bubble, scale: 1, duration: 160, ease: 'Back.easeOut' });
    // Fades once the line is over, so an old line does not hang on the screen.
    const shown = text;
    void Promise.all([voice.idle(9000), new Promise((r) => setTimeout(r, 3000))]).then(() => {
      if (!this.bubble?.active || this.bubbleText?.text !== shown) return;
      this.tweens.add({ targets: this.bubble, alpha: 0, delay: 1500, duration: 400 });
    });
  }

  // ---------- total stars ----------

  /**
   * Stars the child can spend (earned minus spent in the shop). Tapping the
   * counter or the shop button opens «Лавка Пломбира»; under it the piggy bank
   * shows how much is still missing for the goal.
   */
  private drawTotal(map: ProgressMap) {
    const shop = loadShop();
    const total = balanceOf(totalStars(map), shop);
    // `seen` is what the counter showed last time: new stars fly in from it.
    // After the shop the wallet is smaller, so the counter starts at the new
    // balance instead of the old, bigger number.
    const seen = Math.min((this.registry.get('menu-stars') as number | undefined) ?? total, total);
    this.registry.set('menu-stars', total);
    const x = W - 128;
    const y = 58;
    const g = this.add.graphics({ x, y });
    g.fillStyle(0x0b2233, 0.35).fillRoundedRect(-100, -30, 200, 64, 32);
    g.fillStyle(0xffffff).fillRoundedRect(-100, -34, 200, 64, 32);
    g.lineStyle(5, 0x14365a).strokeRoundedRect(-100, -34, 200, 64, 32);
    this.totalStar = this.add.star(x - 58, y - 2, 5, 13, 30, 0xffc300).setStrokeStyle(4, 0xb87700);
    this.tweens.add({ targets: this.totalStar, angle: 12, yoyo: true, repeat: -1, duration: 1500, ease: 'Sine.easeInOut' });
    this.totalText = this.add
      .text(x + 22, y - 2, String(seen), { fontFamily: FONT, fontSize: '40px', color: '#14365a', fontStyle: 'bold' })
      .setOrigin(0.5);
    if (total > seen) this.starsFlyIn(seen, total);
    const hit = this.add.rectangle(x, y - 2, 200, 64, 0, 0).setInteractive({ useHandCursor: true });
    onTap(hit, () => this.openShop('stars'));

    const goal = goalOf(shop, total, loadPrizes());
    const sy = y + 70;
    // The swipe zone starts at y=143 and overlaps both pills. Draw and hit-test
    // them above the carousel (5–30), below modal panels (800).
    const btn = this.add.container(x, sy).setDepth(40);
    const bg = this.add.graphics();
    const ready = goal && !goal.missing;
    bg.fillStyle(0x0b2233, 0.35).fillRoundedRect(-100, -22, 200, 52, 26);
    bg.fillStyle(ready ? 0x2dc653 : 0xffd166).fillRoundedRect(-100, -26, 200, 52, 26);
    bg.lineStyle(4, 0x14365a).strokeRoundedRect(-100, -26, 200, 52, 26);
    const label = goal ? (goal.missing ? `🐷 Лавка · ещё ${goal.missing}` : '🐷 Лавка · хватает!') : '🛒 Лавка';
    btn.add([bg, this.add.text(0, 0, label, { fontFamily: FONT, fontSize: goal ? '21px' : '26px', color: '#14365a', fontStyle: 'bold' }).setOrigin(0.5)]);
    btn.setSize(206, 54).setInteractive({ useHandCursor: true });
    onTap(btn, () => this.openShop('button'));
    if (ready) this.tweens.add({ targets: btn, scale: 1.08, yoyo: true, repeat: -1, duration: 520 });

    // The captain's cabin: the things bought, each opens its game.
    const cy = sy + 62;
    const cab = this.add.container(x, cy).setDepth(40);
    const cg = this.add.graphics();
    cg.fillStyle(0x0b2233, 0.35).fillRoundedRect(-100, -22, 200, 52, 26);
    cg.fillStyle(0x1b4965).fillRoundedRect(-100, -26, 200, 52, 26);
    cg.lineStyle(4, 0xffd166).strokeRoundedRect(-100, -26, 200, 52, 26);
    cab.add([cg, this.add.text(0, 0, '🛏 Моя каюта', { fontFamily: FONT, fontSize: '24px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5)]);
    cab.setSize(208, 60).setInteractive({ useHandCursor: true });
    onTap(cab, () => this.openCabin());
  }

  private openCabin() {
    if (this.leaving || this.resting) return;
    this.leaving = true;
    track('menu', 'menu.cabin', {});
    voice.stop();
    this.scene.start('Cabin');
  }

  /** Whether the piggy-bank goal can be bought now (Rumb says so on the menu). */
  private goalReady(map: ProgressMap) {
    const shop = loadShop();
    const goal = goalOf(shop, balanceOf(totalStars(map), shop), loadPrizes());
    return !!goal && goal.missing === 0;
  }

  private openShop(via: string) {
    if (this.leaving || this.resting) return;
    this.leaving = true;
    track('menu', 'menu.shop', { via });
    voice.stop();
    this.scene.start('Shop');
  }

  /** New stars since the last visit fly from the middle of the screen into the counter. */
  private starsFlyIn(from: number, to: number) {
    const n = Math.min(12, to - from);
    const target = this.totalStar!;
    let got = 0;
    for (let i = 0; i < n; i++) {
      const s = this.add.star(W / 2, CY, 5, 10, 24, 0xffc300).setStrokeStyle(3, 0xb87700).setDepth(50).setScale(0);
      this.tweens.chain({
        targets: s,
        tweens: [
          { scale: 1.4, x: W / 2 + Phaser.Math.Between(-180, 180), y: CY + Phaser.Math.Between(-120, 60), duration: 350, delay: 500 + i * 110, ease: 'Back.easeOut' },
          {
            scale: 0.6, x: target.x, y: target.y, duration: 520, ease: 'Cubic.easeIn',
            onComplete: () => {
              s.destroy();
              got++;
              const shown = got === n ? to : from + Math.round(((to - from) * got) / n);
              this.totalText?.setText(String(shown));
              this.tweens.add({ targets: [this.totalText, target], scale: 1.3, yoyo: true, duration: 120 });
            },
          },
        ],
      });
    }
  }

  // ---------- tiles ----------

  private tile(g: GameEntry, map: ProgressMap, opened: string[]): Tile {
    const box = this.add.container(0, CY);
    const hw = TILE_W / 2;
    const hh = TILE_H / 2;
    const HEAD = 214;
    const bg = this.add.graphics();
    bg.fillStyle(0x0b2233, 0.3).fillRoundedRect(-hw + 5, -hh + 12, TILE_W, TILE_H, 30);
    bg.fillStyle(0xfff5dd).fillRoundedRect(-hw, -hh, TILE_W, TILE_H, 30);
    bg.fillStyle(g.color).fillRoundedRect(-hw, -hh, TILE_W, HEAD, { tl: 30, tr: 30, bl: 0, br: 0 });
    // Light from above and a few bubbles on the coloured part.
    bg.fillStyle(0xffffff, 0.12).fillRoundedRect(-hw + 12, -hh + 10, TILE_W - 24, 40, 20);
    bg.fillStyle(0xffffff, 0.12).fillCircle(hw - 44, -hh + 170, 46).fillCircle(-hw + 38, -hh + 190, 26).fillCircle(-hw + 70, -hh + 70, 14);
    bg.fillStyle(0x000000, 0.12).fillRect(-hw, -hh + HEAD - 8, TILE_W, 8);
    bg.lineStyle(6, 0x14365a).strokeRoundedRect(-hw, -hh, TILE_W, TILE_H, 30);
    bg.lineStyle(2, 0xffdb91, 0.95).strokeRoundedRect(-hw + 7, -hh + 7, TILE_W - 14, TILE_H - 14, 23);
    box.add(bg);
    const icon = menuIcon(this, g.id, g.icon.key);
    if (this.textures.exists(icon)) {
      const img = this.add.image(0, -hh + HEAD / 2 + 4, icon);
      img.setScale(Math.min(210 / img.width, 170 / img.height));
      box.add(img);
      this.tweens.add({ targets: img, y: img.y - 7, yoyo: true, repeat: -1, duration: 1400 + (g.id.length % 5) * 120, ease: 'Sine.easeInOut' });
    }
    box.add(
      this.add
        .text(0, -hh + HEAD + 52, g.title, {
          fontFamily: FONT, fontSize: g.title.length > 15 ? '28px' : '32px', color: '#14365a', fontStyle: 'bold', align: 'center',
          wordWrap: { width: TILE_W - 30 }, lineSpacing: -4,
        })
        .setOrigin(0.5),
    );

    // Stars collected in this game, a pill in the top corner.
    const p = progressOf(map, g.id);
    const stars = this.add.container(hw - 58, -hh + 34);
    const sbg = this.add.graphics();
    sbg.fillStyle(0xffffff).fillRoundedRect(-48, -22, 96, 44, 22).lineStyle(4, 0x14365a).strokeRoundedRect(-48, -22, 96, 44, 22);
    const starText = this.add.text(16, 0, String(p.stars), { fontFamily: FONT, fontSize: '28px', color: '#14365a', fontStyle: 'bold' }).setOrigin(0.5);
    stars.add([sbg, this.add.star(-22, 0, 5, 8, 18, 0xffc300).setStrokeStyle(3, 0xb87700), starText]);
    stars.setVisible(p.plays > 0);
    box.add(stars);

    if (g.isNew && !opened.includes(g.id) && !p.plays) {
      const r = this.add.container(hw - 44, -hh + 26).setAngle(16);
      const rb = this.add.graphics();
      rb.fillStyle(0xe63946).fillRoundedRect(-56, -19, 112, 38, 12).lineStyle(4, 0xffffff).strokeRoundedRect(-56, -19, 112, 38, 12);
      r.add([rb, this.add.text(0, 0, 'Новое!', { fontFamily: FONT, fontSize: '22px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5)]);
      this.tweens.add({ targets: r, scale: 1.1, yoyo: true, repeat: -1, duration: 600 });
      box.add(r);
    }

    // Focus ring: thick and bright, so it is seen from the sofa too (TV, projector).
    const ring = this.add.graphics();
    ring.lineStyle(10, 0xffd60a).strokeRoundedRect(-hw - 12, -hh - 12, TILE_W + 24, TILE_H + 24, 40);
    ring.lineStyle(3, 0xffffff, 0.9).strokeRoundedRect(-hw - 5, -hh - 5, TILE_W + 10, TILE_H + 10, 34);
    ring.setVisible(false);
    box.addAt(ring, 0);

    // Big green ▶ on the bottom edge of the middle tile.
    const play = this.add.container(0, hh + 6);
    const pg = this.add.graphics();
    pg.fillStyle(0x0b2233, 0.3).fillCircle(0, 6, 44);
    pg.fillStyle(0x2dc653).fillCircle(0, 0, 44).fillStyle(0x6fe08a).fillCircle(-10, -14, 16);
    pg.lineStyle(6, 0x14365a).strokeCircle(0, 0, 44);
    pg.fillStyle(0xffffff).fillTriangle(-12, -20, -12, 20, 22, 0);
    pg.lineStyle(4, 0x14365a).strokeTriangle(-12, -20, -12, 20, 22, 0);
    play.add(pg).setVisible(false);
    this.tweens.add({ targets: play, scale: 1.12, yoyo: true, repeat: -1, duration: 560, ease: 'Sine.easeInOut' });
    box.add(play);

    return { game: g, box, ring, play, stars, starText };
  }

  /** Rumb's head on the corner of the tip tile, so the suggestion is seen without words. */
  private drawTipBadge() {
    const t = this.tiles.find((x) => x.game.id === this.tipId);
    if (!t) return;
    const c = this.add.container(-TILE_W / 2 + 26, -TILE_H / 2 + 20);
    const g = this.add.graphics();
    g.fillStyle(0xffffff).fillCircle(0, 0, 40).lineStyle(5, 0xffd60a).strokeCircle(0, 0, 40);
    c.add([g, this.add.image(0, 2, this.navigatorKey()).setDisplaySize(70, 70)]);
    this.tweens.add({ targets: c, angle: { from: -10, to: 10 }, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.easeInOut' });
    t.box.add(c);

  }

  private layout() {
    const pos = this.scroll.pos;
    this.tiles.forEach((t, i) => {
      const d = i - pos;
      const ad = Math.abs(d);
      t.box.setVisible(ad < 3.2);
      if (!t.box.visible) return;
      const k = 1 - Math.min(ad, 1) * (1 - SIDE_SCALE);
      t.box.setPosition(W / 2 + d * STEP, CY + Math.min(ad, 1) * 16).setScale(k);
      t.box.setDepth(10 - ad);
    });
  }

  private refreshFocus() {
    this.tiles.forEach((t, i) => {
      const on = i === this.focus;
      t.ring.setVisible(on);
      t.play.setVisible(on && this.ready);
    });
    this.dots.forEach((d, i) => d.setFillStyle(i === this.focus ? 0xffd60a : 0xffffff, i === this.focus ? 1 : 0.55).setRadius(i === this.focus ? 11 : 7));
    this.arrows[0]?.setAlpha(this.focus > 0 ? 1 : 0.3);
    this.arrows[1]?.setAlpha(this.focus < this.tiles.length - 1 ? 1 : 0.3);
  }

  /** Brings tile i to the middle and says its name. */
  private focusTo(i: number, speak = true, hint = false) {
    if (this.leaving || !this.tiles.length) return;
    const to = Phaser.Math.Clamp(i, 0, this.tiles.length - 1);
    const moved = to !== this.focus;
    this.focus = to;
    this.registry.set('menu-focus', to);
    this.tweens.killTweensOf(this.scroll);
    this.ready = true;
    this.tweens.add({ targets: this.scroll, pos: to, duration: 320, ease: 'Cubic.easeOut' });
    this.refreshFocus();
    if (!moved && !speak) return;
    if (!moved) {
      this.tweens.add({ targets: this.tiles[to]!.box, angle: { from: -3, to: 3 }, yoyo: true, repeat: 1, duration: 70, onComplete: () => this.tiles[to]?.box.setAngle(0) });
    }
    if (!speak) return;
    // Waits a moment: scrolling fast through the row should not start a line for every tile.
    this.sayTimer?.remove();
    voice.stop();
    const g = this.tiles[to]!.game;
    this.sayTimer = this.time.delayedCall(220, () => {
      const line = gameLine(g);
      this.say(hint ? join(line, phrase('rumb.menu.again')) : line);
    });
  }

  private step(dir: -1 | 1) {
    this.focusTo(this.focus + dir);
  }

  // ---------- arrows, dots ----------

  private drawArrows() {
    for (const go of [-1, 1] as const) {
      const g = this.add.graphics();
      g.fillStyle(0x0b2233, 0.3).fillCircle(0, 5, 42);
      g.fillStyle(0xffd166).fillCircle(0, 0, 42).lineStyle(6, 0x14365a).strokeCircle(0, 0, 42);
      g.fillStyle(0x14365a).fillTriangle(-10 * go, -18, -10 * go, 18, 16 * go, 0);
      g.lineStyle(6, 0x14365a).strokeTriangle(-10 * go, -18, -10 * go, 18, 16 * go, 0);
      const c = this.add.container(go < 0 ? 54 : W - 54, CY, [g]).setSize(96, 96).setDepth(30).setInteractive({ useHandCursor: true });
      onTap(c, () => this.step(go));
      this.arrows.push(c);
    }
  }

  private drawDots() {
    const n = this.tiles.length;
    const gap = Math.min(26, 560 / Math.max(1, n));
    for (let i = 0; i < n; i++) {
      const d = this.add.circle(W / 2 - ((n - 1) * gap) / 2 + i * gap, 132, 7, 0xffffff, 0.55).setStrokeStyle(2, 0x14365a, 0.6).setDepth(20);
      d.setInteractive({ useHandCursor: true });
      onTap(d, () => this.focusTo(i));
      this.dots.push(d);
    }
  }

  // ---------- input ----------

  private tileAt(x: number, y: number) {
    return this.tiles.findIndex(({box}) => box.visible &&
      Math.abs(x - box.x) <= TILE_W * box.scaleX / 2 &&
      Math.abs(y - box.y) <= TILE_H * box.scaleY / 2);
  }

  private bindInput() {
    // One hit area over the row: a swipe scrolls, a tap picks a tile.
    const zone = this.add.zone(W / 2, CY, W - 220, TILE_H + 90).setInteractive().setDepth(5);
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.leaving) return;
      this.tweens.killTweensOf(this.scroll);
      this.drag = { id: p.id, x: p.x, y: p.y, pos: this.scroll.pos, moved: false, from: this.focus, tile: this.tileAt(p.x,p.y) };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const d = this.drag;
      if (!d || d.id !== p.id || !p.isDown) return;
      const dx = p.x - d.x;
      if (Math.hypot(dx, p.y-d.y) > DRAG_PX) d.moved = true;
      if (d.moved) this.scroll.pos = Phaser.Math.Clamp(d.pos - dx / STEP, -0.4, this.tiles.length - 0.6);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const d = this.drag;
      if (!d || d.id !== p.id) return;
      this.drag = undefined;
      if (this.leaving) return;
      d.moved ||= Math.hypot(p.x-d.x, p.y-d.y) > DRAG_PX;
      if (d.moved) {
        const dx = p.x - d.x;
        let to = Math.round(this.scroll.pos);
        // A short flick still moves by one.
        if (to === d.from && Math.abs(dx) > 50) to = d.from - Math.sign(dx);
        this.focusTo(to, to !== d.from);
        if (to === d.from) this.focusTo(to, false);
        return;
      }
      const i = this.tileAt(p.x,p.y);
      if (i < 0 || i !== d.tile) return;
      if (i === this.focus && Math.abs(this.scroll.pos - i) < 0.3) {
        this.open(this.tiles[i]!.game, 'tap');
        return;
      }
      // A side tile comes to the middle first; the first few times Rumb adds "tap again".
      this.hinted++;
      this.focusTo(i, true, this.hinted <= 2);
    });
    this.input.on('wheel', (_p: unknown, _o: unknown, dx: number, dy: number) => {
      const now = this.time.now;
      const v = Math.abs(dx) > Math.abs(dy) ? dx : dy;
      if (Math.abs(v) < 4 || now - this.lastWheel < 260) return;
      this.lastWheel = now;
      this.step(v > 0 ? 1 : -1);
    });
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      // The parent gate is drawn on top (depth 5000): keys must not reach the row under it.
      if (this.leaving || this.children.list.some((o) => (o as unknown as { depth: number }).depth >= 5000)) return;
      switch (e.key) {
        case 'ArrowLeft':
        case 'ArrowUp':
          this.step(-1);
          break;
        case 'ArrowRight':
        case 'ArrowDown':
          this.step(1);
          break;
        case 'Home':
          this.focusTo(0);
          break;
        case 'End':
          this.focusTo(this.tiles.length - 1);
          break;
        case 'Enter':
        case ' ':
          if (this.tiles[this.focus]) this.open(this.tiles[this.focus]!.game, 'key');
          break;
        default:
          return;
      }
      e.preventDefault();
    });
  }

  private playButton(x: number, y: number, onClick: () => void) {
    const g = this.add.graphics();
    g.fillStyle(0x103552, 0.22).fillRoundedRect(-208, -43, 416, 120, 60);
    g.fillStyle(0x103552).fillRoundedRect(-208, -63, 416, 130, 64);
    g.fillStyle(0xb95513).fillRoundedRect(-202, -54, 404, 116, 58);
    g.fillStyle(0xffb703).fillRoundedRect(-200, -56, 400, 112, 56);
    g.fillStyle(0xffd166).fillRoundedRect(-188, -50, 376, 50, 25);
    g.lineStyle(4, 0xffed96).strokeRoundedRect(-198, -54, 396, 108, 54);
    g.fillStyle(0x663200).fillTriangle(-146, -18, -146, 18, -119, 0);
    const t = this.add.text(15, 0, 'Играть!', { fontFamily: FONT, fontSize: '56px', color: '#5a3200', fontStyle: 'bold' }).setOrigin(0.5);
    const c = this.add.container(x, y, [g, t]).setSize(400, 112).setInteractive({ useHandCursor: true });
    this.tweens.add({ targets: c, scale: 1.06, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.easeInOut' });
    onTap(c, onClick);
    // Enter / Space (keyboard, gamepad, TV remote) presses it too.
    const key = (e: KeyboardEvent) => {
      if (!c.active || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      this.input.keyboard?.off('keydown', key);
      onClick();
    };
    this.input.keyboard?.on('keydown', key);
    return c;
  }

  private open(g: GameEntry, via: 'tap' | 'key') {
    if (this.leaving || this.resting) return;
    this.leaving = true;
    const opened = readOpened();
    if (!opened.includes(g.id)) {
      try {
        localStorage.setItem(OPENED_KEY, JSON.stringify([...opened, g.id]));
      } catch {
        /* private mode */
      }
    }
    track('menu', 'menu.pick', { game: g.id, tip: g.id === this.tipId, via });
    this.sayTimer?.remove();
    voice.stop();
    const t = this.tiles.find((x) => x.game === g);
    if (t) this.tweens.add({ targets: t.box, scale: 1.12, duration: 160, yoyo: true });
    this.time.delayedCall(180, () => {
      this.cameras.main.fadeOut(220, 11, 34, 51);
      // First game of the day with words due: a short warm-up first, then the game picked.
      const warm = g.id !== 'logbook' && needsWarmup(lastWarmup(), readWordLog(), WARMUP_POOL, Date.now());
      this.cameras.main.once('camerafadeoutcomplete', () =>
        warm ? this.scene.start('Daily', { next: g.scene, nextData: g.data }) : this.scene.start(g.scene, g.data),
      );
    });
  }
}
