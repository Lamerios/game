import Phaser from 'phaser';
import { queuePicture, installSheet } from '../../art/sheets';
import { installTorpedoArt } from './richArt';
import { cloud } from '../../art/kit';
import { preloadWordPictures } from '../snake/SnakeScene';
import { svg } from '../../art/objects';
import { startRun, type Run } from '../../core/analytics';
import { voice } from '../../core/audio';
import { COLORS as WORD_COLORS, levelForStage, PICTURES, upToLevel, byLevel } from '../../core/dictionary';
import { english, ENGLISH, join, phrase, type PhraseId, type Utterance } from '../../core/phrases';
import { levelLog, levelNote, nextLevelSmart, statsFromRun } from '../../core/smartLevel';
import { planWords, recordWord } from '../../core/wordLog';
import { button, FONT, H, W, loadingHint } from '../../scenes/ui';
import { goHome } from '../common/home';
import { showProgress } from '../common/progressUi';
import { mulberry32, type Rng } from '../common/rng';
import { boatSvg, CRATE_SVG, SUB_SVG, TORP_BG, TORPEDO_SVG, waveStrip } from './art';
import {
  arrivalMs, boatX, CARGO_CATS, NOT_CARGO, faceId, fits, GAME_ID, isClean, itemOf, LANES, MAX_LEVEL, PATH_END,
  ghostAfter, placeBoats, planRound, promptClips, promptText, readSave, RELOAD_TORPEDOES, SAVE_KEY, spec, SPARE_TORPEDOES, starsFor,
  TASKS_PER_ROUND, timing, torpedoAt, traceShot, TUBE, type BoatFace, type BoatState, type LevelSpec, type Task, type TorpedoSave,
} from './logic';

const toUri = (s: string) => `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(s)))}`;
const paintOf = (id: string) => WORD_COLORS.find((c) => c.id === id)?.paint ?? '#e63946';
const hexNum = (h: string) => parseInt(h.replace('#', ''), 16);

/** Depth bands: far lane at the back, the submarine in front of everything at sea. */
const laneDepth = (lane: number) => 14 - lane * 4;
const SUB_DEPTH = 20;
/** Below the shared progress bar (30) and its prize reveal, so those stay on top. */
const HUD_DEPTH = 24;
/** Taps on the sea between these lines fire too (not only the big button). */
const TAP_TOP = 120;
const TAP_BOTTOM = 600;
const FIRE = { x: 1150, y: 628, r: 72 };

interface Boat extends BoatState {
  face: BoatFace;
  view: Phaser.GameObjects.Container;
  wake: Phaser.GameObjects.Particles.ParticleEmitter;
  /** x at time t0 (boats move by formula, so a shot decided at launch plays out exactly). */
  x0: number;
  t0: number;
  bob: number;
  gone: boolean;
  spin: number;
}

/** «Торпеды Пыхтелкина»: launch a slow torpedo to meet the boat the kettle names in English. */
export class TorpedoScene extends Phaser.Scene {
  private rng!: Rng;
  private save!: TorpedoSave;
  private level = 1;
  private spec!: LevelSpec;
  private run?: Run;
  private talkToken = 0;
  private layer: Phaser.GameObjects.GameObject[] = [];
  private boats: Boat[] = [];
  private task?: Task;
  private ghostOn = false;
  private ghost?: Phaser.GameObjects.Image;
  private course?: Phaser.GameObjects.Graphics;
  private flying = false;
  private onShot?: () => void;
  private torpedoes = 0;
  private ammoRow?: Phaser.GameObjects.Container;
  private reloaded = false;
  private clean = 0;
  private total = 0;
  private hold?: Phaser.GameObjects.Container;
  private held = 0;
  private fireBtn?: Phaser.GameObjects.Container;
  private kettle?: Phaser.GameObjects.Image;
  private waves: { strip: Phaser.GameObjects.TileSprite; speed: number; y: number }[] = [];
  private explained = new Set<string>();
  /** The prompt and counter of the task on screen. */
  private taskObjs: Phaser.GameObjects.GameObject[] = [];

  /** Gamepad / TV remote: during a round Enter/OK fires; menus use the focus ring. */
  get padMode() {
    return this.task ? 'keys' : 'focus';
  }

  constructor() {
    super('Torpedo');
  }

  preload() {
    loadingHint(this, 'Загружаем трюм');
    queuePicture(this, 'marine-atlas');
    queuePicture(this, 'sub-deck');
    const tex = (key: string, s: string, w: number, h: number) => {
      if (!this.textures.exists(key)) this.load.svg(key, toUri(s), { width: w, height: h });
    };
    tex('tp-bg', TORP_BG, 1280, 720);
    tex('tp-sub', SUB_SVG, 1280, 200);
    tex('tp-torpedo', TORPEDO_SVG, 56, 170);
    if (!this.textures.exists('crate')) tex('tp-crate', CRATE_SVG, 64, 64);
    tex('tp-cloud', svg(240, 140, cloud(120, 80, 1)), 240, 140);
    tex('tp-wave-far', waveStrip('#3f9ccc', '#d8f3ff'), 512, 64);
    tex('tp-wave-mid', waveStrip('#2a7fb0', '#e8f8ff'), 512, 64);
    tex('tp-wave-near', waveStrip('#14639a', '#ffffff'), 512, 64);
    for (const c of WORD_COLORS) tex(`tp-boat-${c.id}`, boatSvg(c.paint), 300, 260);
    let level = 1;
    try {
      level = readSave(localStorage.getItem(SAVE_KEY)).level;
    } catch {
      /* private mode */
    }
    // The pool can grow by two levels after a round (smart skip): load that far ahead.
    preloadWordPictures(this, cargoPool(Math.min(MAX_LEVEL, level + 2)));
  }

  create() {
    installSheet(this, 'marine-atlas');
    installTorpedoArt(this, WORD_COLORS);
    this.rng = mulberry32(Date.now() & 0xffffffff);
    try {
      this.save = readSave(localStorage.getItem(SAVE_KEY));
    } catch {
      this.save = readSave(null);
    }
    this.level = this.save.level;
    this.spec = spec(this.level);
    this.layer = [];
    this.boats = [];
    this.task = undefined;
    this.flying = false;
    this.onShot = undefined;
    this.explained = new Set();
    this.makeDots();
    this.drawSea();
    button(this, 1190, 40, 'Домой', () => goHome(this), { w: 160, h: 64, color: 0x6c757d }).setDepth(HUD_DEPTH + 5);
    this.events.once('shutdown', () => {
      this.talkToken++;
      voice.stop();
      this.run?.end({ completed: false });
      this.run = undefined;
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length) return;
      if (p.y > TAP_TOP && p.y < TAP_BOTTOM) this.fire();
    });
    this.input.keyboard?.on('keydown-SPACE', () => this.fire());
    this.input.keyboard?.on('keydown-ENTER', () => this.fire());
    this.input.keyboard?.on('keydown-UP', () => this.fire());
    void this.intro();
  }

  update(time: number, delta: number) {
    const dt = delta / 1000;
    for (const w of this.waves) {
      w.strip.tilePositionX += w.speed * dt;
      w.strip.y = w.y + Math.sin(time / 900 + w.speed) * 2;
    }
    for (const b of this.boats) {
      if (b.gone) continue;
      b.x = boatX(b.x0, b.vx, time - b.t0);
      b.bob += dt * (2 + b.lane * 0.3);
      const s = b.scale;
      b.view.setPosition(b.x, LANES[b.lane]!.y + Math.sin(b.bob) * 3 * s);
      b.view.setAngle(Math.sin(b.bob * 0.8) * 3 + b.spin);
      b.wake.setPosition(b.x - Math.sign(b.vx) * 118 * s, LANES[b.lane]!.y + 4 * s);
    }
    this.drawAimHelp(time);
  }

  // ---------- scenery ----------

  private makeDots() {
    const make = (key: string, draw: (g: Phaser.GameObjects.Graphics) => void, w: number, h: number) => {
      if (this.textures.exists(key)) return;
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      draw(g);
      g.generateTexture(key, w, h);
      g.destroy();
    };
    make('tp-dot', (g) => {
      for (let r = 16; r > 0; r -= 2) g.fillStyle(0xffffff, 0.12 + (16 - r) * 0.05).fillCircle(16, 16, r);
    }, 32, 32);
    make('tp-bubble', (g) => g.lineStyle(3, 0xffffff, 0.9).strokeCircle(10, 10, 8).fillStyle(0xffffff, 0.8).fillCircle(7, 7, 2), 20, 20);
    make('tp-plank', (g) => g.fillStyle(0x7a4a24).fillRect(0, 0, 26, 9).fillStyle(0xc98b4e).fillRect(2, 2, 22, 4), 26, 9);
    make('tp-spark', (g) => g.fillStyle(0xfff3b0).fillCircle(6, 6, 6).fillStyle(0xffffff).fillCircle(6, 6, 3), 12, 12);
  }

  private drawSea() {
    this.add.image(W / 2, H / 2, this.textures.exists('art-ocean') ? 'art-ocean' : 'tp-bg').setDisplaySize(W, H).setDepth(0);
    // Drifting clouds and sun glints on the water.
    for (let i = 0; i < 3; i++) {
      const c = this.add.image(-200 + i * 520, 60 + i * 45, 'tp-cloud').setDepth(1).setScale(0.7 + i * 0.25).setAlpha(0.85);
      this.tweens.add({ targets: c, x: W + 260, duration: 70000 + i * 18000, repeat: -1, onRepeat: () => (c.x = -260), delay: 0 });
      c.x = -200 + i * 520;
    }
    for (let i = 0; i < 14; i++) {
      const x = 900 + (this.rng() - 0.5) * 360;
      const y = 280 + this.rng() * 120;
      const s = this.add.image(x, y, 'tp-spark').setDepth(2).setAlpha(0).setScale(0.6 + (y - 270) / 150);
      this.tweens.add({ targets: s, alpha: { from: 0, to: 0.9 }, scale: `*=1.2`, yoyo: true, repeat: -1, duration: 500 + this.rng() * 700, delay: this.rng() * 2500, repeatDelay: this.rng() * 1800 });
    }
    // Moving crests between the lanes, in front of each lane's boats.
    this.waves = [];
    const strips: [string, number, number, number, number][] = [
      ['tp-wave-far', LANES[2]!.y + 6, 0.45, 18, laneDepth(2) + 1],
      ['tp-wave-mid', LANES[1]!.y + 8, 0.7, -26, laneDepth(1) + 1],
      ['tp-wave-near', LANES[0]!.y + 10, 1, 36, laneDepth(0) + 1],
    ];
    for (const [key, y, s, speed, depth] of strips) {
      const strip = this.add.tileSprite(W / 2, y, W / s + 10, 64, key).setScale(s, s).setDepth(depth).setOrigin(0.5, 0);
      this.waves.push({ strip, speed, y });
    }
    // The submarine in front, the kettle in the hatch, steam from its spout.
    this.kettle = this.add.image(360, 510, 'char-kettle').setDisplaySize(140, 140).setDepth(SUB_DEPTH - 1);
    this.tweens.add({ targets: this.kettle, y: 504, angle: 2, yoyo: true, repeat: -1, duration: 1300, ease: 'Sine.easeInOut' });
    const steam = this.add.particles(0, 0, 'tp-dot', {
      x: 424, y: 470, speedY: { min: -60, max: -30 }, speedX: { min: 10, max: 40 }, scale: { start: 0.5, end: 1.6 }, alpha: { start: 0.55, end: 0 },
      lifespan: 1600, frequency: 260,
    });
    steam.setDepth(SUB_DEPTH - 2);
    const sub = this.add.image(W / 2, H - 100, 'tp-sub').setDepth(SUB_DEPTH);
    this.tweens.add({ targets: sub, y: H - 96, yoyo: true, repeat: -1, duration: 1800, ease: 'Sine.easeInOut' });
    // Bubbles rising along the hull.
    const bubbles = this.add.particles(0, 0, 'tp-bubble', {
      x: { min: 240, max: 1040 }, y: H + 6, speedY: { min: -70, max: -40 }, scale: { min: 0.4, max: 0.9 }, alpha: { start: 0.8, end: 0 },
      lifespan: 1800, frequency: 220,
    });
    bubbles.setDepth(SUB_DEPTH + 1);
    // The torpedo's course: a dotted line from the tube to the horizon.
    this.course = this.add.graphics().setDepth(laneDepth(0) + 3);
  }

  /** Dotted course line; turns green and pulses at the right moment when the help is on. */
  private drawAimHelp(time: number) {
    const g = this.course;
    if (!g) return;
    g.clear();
    if (!this.task) return;
    const tg = this.boats[this.task.answer];
    let now = false;
    if (this.ghostOn && tg && !tg.gone) {
      const at = arrivalMs(tg.lane, this.spec.unitMs);
      const gx = boatX(tg.x, tg.vx, at);
      if (!this.ghost) {
        this.ghost = this.keep(this.add.image(gx, LANES[tg.lane]!.y, `tp-boat-${tg.face.color}`).setOrigin(0.5, 214 / 260).setAlpha(0.35).setTintFill(0xffffff).setDepth(laneDepth(tg.lane) - 1));
        this.ghost.setScale(tg.scale);
      }
      this.ghost.setPosition(gx, LANES[tg.lane]!.y).setVisible(!this.flying);
      now = !this.flying && Math.abs(gx - TUBE.x) < 60 * tg.scale;
    } else this.ghost?.setVisible(false);
    const pulse = now ? 0.75 + 0.25 * Math.sin(time / 60) : 0.55;
    const color = now ? 0x80ffdb : 0xffffff;
    for (let d = 0.15; d < PATH_END - 0.2; d += 0.22) {
      const a = torpedoAt(d);
      const b = torpedoAt(d + 0.1);
      g.lineStyle(Math.max(2, 7 * a.s), color, pulse * (0.4 + 0.6 * a.s)).lineBetween(TUBE.x, a.y, TUBE.x, b.y);
    }
    if (now) g.fillStyle(0x80ffdb, 0.3).fillCircle(TUBE.x, LANES[tg!.lane]!.y, 40 * tg!.scale);
    this.fireBtn?.setScale(now ? 1 + 0.06 * Math.sin(time / 60) : 1);
  }

  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.layer.push(o);
    return o;
  }

  private keepTask<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.taskObjs.push(o);
    return o;
  }

  private clear() {
    this.taskObjs.forEach((o) => o.destroy());
    this.taskObjs = [];
    this.layer.forEach((o) => o.destroy());
    this.layer = [];
    for (const b of this.boats) {
      b.wake.destroy();
      b.view.destroy();
    }
    this.boats = [];
    this.ghost = undefined;
  }

  private async talk(...lines: Utterance[]): Promise<boolean> {
    const token = ++this.talkToken;
    for (const u of lines) {
      if (token !== this.talkToken) return false;
      voice.say(u);
      await voice.idle(9000);
      if (!this.sys.isActive()) return false;
    }
    return token === this.talkToken;
  }

  private wait(ms: number) {
    return new Promise<boolean>((r) => this.time.delayedCall(ms, () => r(this.sys.isActive())));
  }

  private persist() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.save));
    } catch {
      /* private mode */
    }
  }

  // ---------- story ----------

  private async intro() {
    const panel = this.keep(this.add.rectangle(W / 2, 300, 900, 300, 0x0b2233, 0.78).setStrokeStyle(4, 0xffd166).setDepth(HUD_DEPTH));
    void panel;
    this.keep(this.add.text(W / 2, 200, 'Торпеды Пыхтелкина', { fontFamily: FONT, fontSize: '54px', color: '#ffd166', stroke: '#0b2233', strokeThickness: 8 }).setOrigin(0.5).setDepth(HUD_DEPTH));
    this.keep(this.add.text(W / 2, 290, 'Сорока Трещотка утащила наш груз.\nПотопи её лодки-приманки и верни всё домой!', { fontFamily: FONT, fontSize: '30px', color: '#ffffff', align: 'center' }).setOrigin(0.5).setDepth(HUD_DEPTH));
    this.keep(this.add.text(W / 2, 360, `Уровень ${this.level}`, { fontFamily: FONT, fontSize: '26px', color: '#bde0fe' }).setOrigin(0.5).setDepth(HUD_DEPTH));
    this.keep(button(this, W / 2, 420, 'В поход!', () => void this.startRound(), { w: 320, h: 84, color: 0x2a9d8f }).setDepth(HUD_DEPTH + 1));
    this.magpieFlies();
    void this.talk(phrase('kettle.torp.hello'), phrase('magpie.torp.taunt'));
  }

  /** Treshchotka flies across the sky laughing. */
  private magpieFlies() {
    const m = this.add.image(W + 120, 150, 'char-magpie').setDisplaySize(130, 130).setDepth(5).setFlipX(false);
    this.tweens.add({ targets: m, x: -150, duration: 6500, ease: 'Sine.easeInOut', onComplete: () => m.destroy() });
    this.tweens.add({ targets: m, y: 110, yoyo: true, repeat: 5, duration: 550, ease: 'Sine.easeInOut' });
  }

  // ---------- one round ----------

  private async startRound() {
    this.clear();
    voice.stop();
    this.talkToken++;
    this.clean = 0;
    this.total = 0;
    this.held = 0;
    this.reloaded = false;
    this.torpedoes = TASKS_PER_ROUND + SPARE_TORPEDOES;
    this.drawHud();
    this.run = startRun(GAME_ID, { level: this.level });
    const pool = cargoPool(this.level);
    const cargo = planWords(pool, TASKS_PER_ROUND, 2, this.rng);
    const tasks = planRound(this.level, this.rng, cargo, pool);
    for (let i = 0; i < tasks.length; i++) {
      if (!(await this.playTask(tasks[i]!, i))) return;
    }
    await this.wait(400);
    this.finish();
  }

  private hud: Phaser.GameObjects.GameObject[] = [];

  private drawHud() {
    this.hud.forEach((o) => o.destroy());
    this.hud = [];
    const k = <T extends Phaser.GameObjects.GameObject>(o: T) => {
      this.hud.push(o);
      this.layer.push(o);
      return o;
    };
    k(this.add.text(30, 34, `Уровень ${this.level}`, { fontFamily: FONT, fontSize: '26px', color: '#fff', stroke: '#0b2233', strokeThickness: 6 }).setOrigin(0, 0.5).setDepth(HUD_DEPTH));
    // The hold: returned cargo lines up here.
    this.hold = k(this.add.container(30, 74).setDepth(HUD_DEPTH));
    this.hold.add(this.add.rectangle(0, 0, TASKS_PER_ROUND * 46 + 14, 54, 0x0b2233, 0.55).setOrigin(0, 0.5).setStrokeStyle(3, 0xffd166));
    for (let i = 0; i < TASKS_PER_ROUND; i++) this.hold.add(this.add.rectangle(30 + i * 46, 0, 38, 38, 0xffffff, 0.15).setStrokeStyle(2, 0xffffff, 0.5));
    this.ammoRow = k(this.add.container(36, 690).setDepth(HUD_DEPTH));
    this.fireBtn = k(this.add.container(FIRE.x, FIRE.y).setDepth(HUD_DEPTH).setSize(FIRE.r * 2, FIRE.r * 2));
    const ring = this.add.circle(0, 6, FIRE.r, 0x9d0208).setStrokeStyle(6, 0x2b2d42);
    const top = this.add.circle(0, 0, FIRE.r - 6, 0xe63946).setStrokeStyle(4, 0x2b2d42);
    const shine = this.add.ellipse(-18, -24, 60, 26, 0xffffff, 0.35);
    const icon = this.add.image(0, -8, 'tp-torpedo').setDisplaySize(26, 78);
    const label = this.add.text(0, 40, 'Пуск!', { fontFamily: FONT, fontSize: '26px', color: '#fff', stroke: '#2b2d42', strokeThickness: 5 }).setOrigin(0.5);
    this.fireBtn.add([ring, top, shine, icon, label]);
    this.fireBtn.setInteractive(new Phaser.Geom.Circle(FIRE.r, FIRE.r, FIRE.r), Phaser.Geom.Circle.Contains);
    this.fireBtn.on('pointerdown', () => this.fire());
    this.updateAmmo();
  }

  private updateAmmo() {
    const row = this.ammoRow;
    if (!row) return;
    row.removeAll(true);
    const n = Math.max(0, this.torpedoes);
    for (let i = 0; i < Math.min(n, 12); i++) row.add(this.add.image(i * 18, 0, 'tp-torpedo').setDisplaySize(14, 42).setAngle(20));
  }

  private say(t: Task): Utterance[] {
    const clips = promptClips(t).map((id) => english(id));
    return [join(...clips)];
  }

  private async playTask(t: Task, index: number): Promise<boolean> {
    // Old boats sail away; new ones come in.
    this.boats.forEach((b) => {
      b.gone = true;
      b.wake.stop();
      this.tweens.add({ targets: b.view, alpha: 0, duration: 400, onComplete: () => b.view.destroy() });
      this.time.delayedCall(1200, () => b.wake.destroy());
    });
    this.boats = [];
    this.ghost?.destroy();
    this.ghost = undefined;
    this.task = undefined;
    this.taskObjs.forEach((o) => o.destroy());
    this.taskObjs = [];
    const prompt = promptText(t, (id) => ENGLISH[id] ?? id);
    const bubble = this.keepTask(this.add.text(W / 2, 40, prompt, {
      fontFamily: FONT, fontSize: '38px', color: '#0b2233', backgroundColor: '#ffffff', padding: { x: 22, y: 8 },
    }).setOrigin(0.5).setDepth(HUD_DEPTH).setInteractive({ useHandCursor: true }));
    bubble.on('pointerup', () => void this.talk(...this.say(t)));
    this.keepTask(this.add.text(W / 2, 92, `Лодка ${index + 1} из ${TASKS_PER_ROUND}`, { fontFamily: FONT, fontSize: '22px', color: '#ffffff', stroke: '#0b2233', strokeThickness: 5 }).setOrigin(0.5).setDepth(HUD_DEPTH));
    this.spawn(t);
    const intro: Utterance[] = [];
    const tgLane = t.lanes[t.answer]!;
    const once = (key: string, id: PhraseId) => {
      if (this.explained.has(key)) return;
      this.explained.add(key);
      intro.push(phrase(id));
    };
    if (this.spec.ghost) once('ghost', 'kettle.torp.lead.ghost');
    else once('lead', 'kettle.torp.lead');
    if (tgLane > 0) once('far', 'kettle.torp.far');
    if (t.kind === 'count' || t.kind === 'combo') once('count', 'kettle.torp.count');
    this.ghostOn = this.spec.ghost;
    // Let the boats sail in while the kettle talks.
    this.task = t;
    if (!(await this.talk(...intro, ...this.say(t)))) return false;
    const item = itemOf(t);
    this.run?.ask(item, { kind: t.kind, lane: tgLane });
    let wrong = 0;
    let misses = 0;
    const t0 = Date.now();
    const solved = await new Promise<boolean>((resolve) => {
      this.onShot = () => {
        const snap = this.boats.map((b) => ({ x: b.x, vx: b.vx, lane: b.lane, scale: b.gone ? 0 : b.scale }));
        const tg = snap[t.answer]!;
        const res = traceShot(snap, this.spec.unitMs, this.spec.lanes);
        const late = res.kind === 'miss' ? timing(tg, this.spec.unitMs) : undefined;
        void this.launch(res).then(async (alive) => {
          if (!alive) return resolve(false);
          if (res.kind === 'miss') {
            misses++;
            this.run?.event('miss', { item, timing: late, lane: tgLane });
            if (misses >= ghostAfter(this.level) && !this.ghostOn) {
              this.ghostOn = true;
              this.run?.event('hint', { step: 1, kind: 'ghost' });
            }
            this.timingLabel(late === 'early');
            await this.talk(phrase(late === 'early' ? 'kettle.torp.early' : 'kettle.torp.late'));
            this.flying = false;
            return;
          }
          const boat = this.boats[res.boat]!;
          const correct = fits(t, boat.face);
          if (!correct && boat.lane < tgLane) {
            // A near boat was in the way: a planning slip, not a wrong answer.
            misses++;
            this.run?.event('blocked', { item, lane: tgLane });
            if (misses >= ghostAfter(this.level) && !this.ghostOn) {
              this.ghostOn = true;
              this.run?.event('hint', { step: 1, kind: 'ghost' });
            }
            this.tweens.addCounter({ from: 0, to: 360, duration: 900, ease: 'Cubic.easeOut', onUpdate: (tw) => (boat.spin = tw.getValue() ?? 0), onComplete: () => (boat.spin = 0) });
            await this.talk(phrase('kettle.torp.blocked'));
            this.flying = false;
            return;
          }
          this.run?.answer({ item, correct, firstTry: correct && wrong === 0 && misses === 0, chosen: correct ? undefined : faceId(boat.face), ms: Date.now() - t0, level: this.level, skill: t.kind });
          if (correct) {
            this.onShot = undefined;
            const ok = await this.sink(boat, t, wrong === 0 && misses === 0);
            if (!ok) return resolve(false);
            this.flying = false;
            resolve(true);
          } else {
            wrong++;
            await this.bounce(boat, t, wrong);
            this.flying = false;
          }
        });
      };
    });
    this.onShot = undefined;
    this.task = undefined;
    if (!solved) return false;
    this.total++;
    const ok = isClean(wrong, misses);
    if (ok) this.clean++;
    const word = t.kind === 'count' ? itemOf(t) : t.boats[t.answer]!.cargo ?? t.boats[t.answer]!.color;
    recordWord(word, ok, GAME_ID);
    return true;
  }

  // ---------- boats ----------

  private spawn(t: Task) {
    const states = placeBoats(t, this.spec, this.rng);
    const now = this.time.now;
    t.boats.forEach((f, i) => {
      const st = states[i]!;
      const view = this.boatView(f, st.vx);
      view.setScale(st.scale).setDepth(laneDepth(st.lane));
      const wake = this.add.particles(0, 0, 'tp-dot', {
        speedX: { min: -20, max: 20 }, speedY: { min: -8, max: 4 }, scale: { start: 0.55 * st.scale, end: 1.4 * st.scale }, alpha: { start: 0.7, end: 0 },
        lifespan: 900, frequency: 70,
      });
      wake.setDepth(laneDepth(st.lane) - 1);
      const b: Boat = { ...st, face: f, view, wake, x0: st.x, t0: now, bob: this.rng() * 6, gone: false, spin: 0 };
      view.setPosition(st.x, LANES[st.lane]!.y);
      view.setAlpha(0);
      this.tweens.add({ targets: view, alpha: 1, duration: 500, delay: i * 60 });
      this.boats.push(b);
    });
  }

  private boatView(f: BoatFace, vx: number): Phaser.GameObjects.Container {
    const parts: Phaser.GameObjects.GameObject[] = [];
    const hull = this.add.image(0, 0, `tp-boat-${f.color}`).setOrigin(0.5, 214 / 260);
    // Sailing left: mirror the boat so the bow leads.
    if (vx < 0) hull.setFlipX(true);
    parts.push(hull);
    const sx = vx < 0 ? 2 : -2;
    if (f.cargo) parts.push(this.add.image(sx, -116, `snake-${f.cargo}`).setDisplaySize(78, 78));
    else parts.push(this.add.image(sx, -116, 'char-magpie').setDisplaySize(76, 76));
    if (f.boxes) {
      // 1–3 in a row; 4 = 2 + 2; 5 = 3 + 2: shapes a child can count or see at once.
      const rows = f.boxes <= 3 ? [f.boxes] : [f.boxes === 4 ? 2 : 3, 2];
      const size = 40;
      const cx = vx < 0 ? 62 : -62;
      rows.forEach((n, r) => {
        for (let i = 0; i < n; i++) parts.push(this.add.image(cx + (i - (n - 1) / 2) * size, -52 - r * (size - 4), this.textures.exists('crate') ? 'crate' : 'tp-crate').setDisplaySize(size, size));
      });
    }
    return this.add.container(0, 0, parts);
  }

  // ---------- firing ----------

  private fire() {
    if (!this.task || !this.onShot || this.flying) return;
    if (this.torpedoes <= 0) {
      this.torpedoes += RELOAD_TORPEDOES;
      this.reloaded = true;
      this.run?.event('reload', {});
      void this.talk(phrase('kettle.torp.reload'));
    }
    this.torpedoes--;
    this.updateAmmo();
    this.flying = true;
    this.onShot();
  }

  /** Plays the torpedo's run decided at launch; resolves when it hits or fades. */
  private launch(res: ReturnType<typeof traceShot>): Promise<boolean> {
    const unit = this.spec.unitMs;
    const endD = res.kind === 'hit' ? res.lane + 1 : PATH_END;
    const ms = res.kind === 'hit' ? res.ms : PATH_END * unit;
    this.cameras.main.shake(90, 0.002);
    this.fireBtn?.setScale(0.9);
    this.time.delayedCall(120, () => this.fireBtn?.setScale(1));
    // Burst of bubbles from the tube.
    const burst = this.add.particles(TUBE.x, TUBE.y - 10, 'tp-bubble', {
      speed: { min: 60, max: 160 }, angle: { min: 200, max: 340 }, scale: { min: 0.5, max: 1.1 }, alpha: { start: 1, end: 0 }, lifespan: 700, emitting: false,
    }).setDepth(SUB_DEPTH + 2);
    burst.explode(18);
    this.time.delayedCall(900, () => burst.destroy());
    const torp = this.add.image(TUBE.x, TUBE.y, 'tp-torpedo').setAlpha(0.92).setDepth(laneDepth(0) + 2);
    const trail = this.add.particles(0, 0, 'tp-bubble', {
      speedX: { min: -30, max: 30 }, speedY: { min: -10, max: 20 }, scale: { start: 0.7, end: 0.2 }, alpha: { start: 0.9, end: 0 }, lifespan: 900, frequency: 30,
    });
    trail.startFollow(torp, 0, 40);
    const foam = this.add.graphics().setDepth(laneDepth(2) + 2);
    return new Promise<boolean>((resolve) => {
      this.tweens.addCounter({
        from: 0, to: endD, duration: ms,
        onUpdate: (tw) => {
          const d = tw.getValue() ?? 0;
          const p = torpedoAt(d);
          torp.setPosition(TUBE.x, p.y).setScale(p.s * 0.75);
          // In front of the lane it has not reached yet.
          const depth = d < 1 ? laneDepth(0) + 2 : d < 2 ? laneDepth(1) + 2 : laneDepth(2) + 2;
          torp.setDepth(depth);
          trail.setDepth(depth - 1);
          trail.followOffset.y = 60 * p.s;
          // A widening foam stripe behind it.
          foam.clear();
          for (let k = 0; k < 12; k++) {
            const dk = (d * k) / 12;
            const a = torpedoAt(dk);
            foam.fillStyle(0xffffff, 0.08 + 0.25 * (k / 12)).fillEllipse(TUBE.x, a.y, 26 * a.s, 10 * a.s);
          }
        },
        onComplete: () => {
          torp.destroy();
          trail.stopFollow();
          trail.stop();
          this.tweens.add({ targets: foam, alpha: 0, duration: 600, onComplete: () => foam.destroy() });
          this.time.delayedCall(1000, () => trail.destroy());
          if (!this.sys.isActive()) return resolve(false);
          if (res.kind === 'miss') {
            const p = torpedoAt(PATH_END);
            this.splash(TUBE.x, p.y, 0.4);
          } else {
            const b = this.boats[res.boat]!;
            this.boom(TUBE.x, LANES[b.lane]!.y, b.scale);
          }
          resolve(true);
        },
      });
    });
  }

  private splash(x: number, y: number, s: number) {
    const e = this.add.particles(x, y, 'tp-dot', {
      speedY: { min: -260 * s, max: -120 * s }, speedX: { min: -80 * s, max: 80 * s }, gravityY: 500 * s, scale: { start: 0.8 * s, end: 0.2 * s },
      alpha: { start: 0.9, end: 0 }, lifespan: 700, emitting: false,
    }).setDepth(laneDepth(2) + 3);
    e.explode(14);
    this.time.delayedCall(900, () => e.destroy());
  }

  /** The torpedo meets a boat: a water column, spray and planks. */
  private boom(x: number, y: number, s: number) {
    const depth = laneDepth(0) + 3;
    this.cameras.main.shake(220, 0.006 * s);
    const flash = this.add.circle(x, y - 40 * s, 60 * s, 0xfff3b0, 0.9).setDepth(depth);
    this.tweens.add({ targets: flash, scale: 2.2, alpha: 0, duration: 300, onComplete: () => flash.destroy() });
    const column = this.add.particles(x, y, 'tp-dot', {
      speedY: { min: -620 * s, max: -300 * s }, speedX: { min: -110 * s, max: 110 * s }, gravityY: 900 * s, scale: { start: 2.2 * s, end: 0.5 * s },
      alpha: { start: 1, end: 0 }, lifespan: 1100, emitting: false, tint: [0xffffff, 0xcaf0f8, 0x90e0ef],
    }).setDepth(depth);
    column.explode(64);
    const planks = this.add.particles(x, y - 30 * s, 'tp-plank', {
      speed: { min: 180 * s, max: 380 * s }, angle: { min: 200, max: 340 }, gravityY: 700 * s, rotate: { min: 0, max: 720 }, scale: s,
      lifespan: 1200, emitting: false,
    }).setDepth(depth);
    planks.explode(10);
    const ring = this.add.ellipse(x, y, 120 * s, 30 * s).setStrokeStyle(6 * s, 0xffffff, 0.9).setDepth(depth - 1);
    this.tweens.add({ targets: ring, scaleX: 3, scaleY: 2.2, alpha: 0, duration: 900, onComplete: () => ring.destroy() });
    this.time.delayedCall(1400, () => {
      column.destroy();
      planks.destroy();
    });
  }

  /** Right boat: it sinks with bubbles, its cargo pops up and flies to the hold. */
  private async sink(b: Boat, t: Task, first: boolean): Promise<boolean> {
    b.gone = true;
    b.wake.stop();
    const y = LANES[b.lane]!.y;
    this.tweens.add({ targets: b.view, angle: Math.sign(b.vx) * 28, y: y + 70 * b.scale, alpha: 0, duration: 1300, ease: 'Quad.easeIn' });
    const bubbles = this.add.particles(b.x, y, 'tp-bubble', {
      x: { min: -60 * b.scale, max: 60 * b.scale }, speedY: { min: -90, max: -40 }, scale: { min: 0.4, max: 1 }, alpha: { start: 1, end: 0 }, lifespan: 900, frequency: 40,
    }).setDepth(laneDepth(b.lane) + 2);
    this.time.delayedCall(1500, () => bubbles.destroy());
    this.ghost?.setVisible(false);
    // The cargo comes up in a little float crate.
    const f = t.boats[t.answer]!;
    const icon = t.kind === 'cargo' ? `snake-${f.cargo}` : t.kind === 'color' ? `tp-boat-${f.color}` : this.textures.exists('crate') ? 'crate' : 'tp-crate';
    const crate = this.keep(this.add.container(b.x, y, [
      this.add.circle(0, 0, 46, 0xffffff).setStrokeStyle(5, hexNum(paintOf(f.color))),
      this.add.image(0, t.kind === 'color' ? 6 : 0, icon).setDisplaySize(t.kind === 'color' ? 70 : 62, t.kind === 'color' ? 61 : 62),
      ...(t.kind === 'count' || t.kind === 'combo' ? [this.add.text(22, 22, String(f.boxes), { fontFamily: FONT, fontSize: '30px', color: '#0b2233', backgroundColor: '#ffd166', padding: { x: 6, y: 0 } }).setOrigin(0.5)] : []),
    ]).setDepth(HUD_DEPTH - 1).setScale(0.2));
    this.tweens.add({ targets: crate, y: y - 120, scale: 1.3, duration: 600, ease: 'Back.easeOut' });
    const lines: Utterance[] = [];
    if (t.kind === 'cargo') lines.push(english(f.cargo!));
    if (t.kind === 'color' || t.kind === 'combo') lines.push(english(f.color));
    if (t.kind === 'count' || t.kind === 'combo') lines.push(english(`n${f.boxes}`));
    if (first) lines.push(english('torp.great'));
    else lines.push(english('torp.hit'));
    const ok = await this.talk(...lines);
    if (!ok) return false;
    // Into the hold.
    const slot = this.held++;
    const hx = 30 + 30 + slot * 46;
    await new Promise<void>((r) => this.tweens.add({ targets: crate, x: hx, y: 74, scale: 0.4, duration: 600, ease: 'Cubic.easeInOut', onComplete: () => r() }));
    const sparkle = this.add.particles(hx, 74, 'tp-spark', { speed: { min: 40, max: 120 }, lifespan: 500, scale: { start: 1, end: 0 }, emitting: false }).setDepth(HUD_DEPTH + 1);
    sparkle.explode(12);
    this.time.delayedCall(700, () => sparkle.destroy());
    return this.wait(200);
  }

  /** Wrong boat: it is a decoy with rubber bumpers. It spins, the magpie laughs, the task stays. */
  private async bounce(b: Boat, t: Task, wrong: number) {
    this.tweens.addCounter({ from: 0, to: 360, duration: 900, ease: 'Cubic.easeOut', onUpdate: (tw) => (b.spin = tw.getValue() ?? 0), onComplete: () => (b.spin = 0) });
    const f = b.face;
    const name = t.kind === 'cargo' && f.cargo ? english(f.cargo) : t.kind === 'count' && f.boxes ? english(`n${f.boxes}`) : english(f.color);
    if (wrong >= 2) this.glow(t);
    await this.talk(name, phrase('kettle.torp.wrong'), ...this.say(t));
  }

  /** «Рано!» / «Поздно!» over the target boat, with an arrow the way to correct. */
  private timingLabel(early: boolean) {
    const tg = this.task && this.boats[this.task.answer];
    if (!tg) return;
    const y = LANES[tg.lane]!.y - 250 * tg.scale;
    const label = this.add.text(tg.x, y, early ? 'Рано! Подожди' : 'Поздно! Пускай раньше', {
      fontFamily: FONT, fontSize: '30px', color: '#ffffff', backgroundColor: early ? '#277da1' : '#e76f51', padding: { x: 12, y: 4 },
    }).setOrigin(0.5).setDepth(HUD_DEPTH);
    label.x = Phaser.Math.Clamp(label.x, label.width / 2 + 10, W - label.width / 2 - 10);
    this.tweens.add({ targets: label, y: y - 30, alpha: { from: 1, to: 0 }, delay: 1600, duration: 700, onComplete: () => label.destroy() });
  }

  /** After two wrong boats the right one shines. */
  private glow(t: Task) {
    const b = this.boats[t.answer];
    if (!b || b.view.getData('glow')) return;
    b.view.setData('glow', true);
    const g = this.add.ellipse(0, -100, 300, 300, 0xffd166, 0).setStrokeStyle(10, 0xffd166);
    b.view.addAt(g, 0);
    this.tweens.add({ targets: g, alpha: 0.35, yoyo: true, repeat: -1, duration: 400 });
    this.run?.event('hint', { step: 2, kind: 'glow' });
  }

  // ---------- end ----------

  private finish() {
    this.boats.forEach((b) => {
      b.wake.destroy();
      b.view.destroy();
    });
    this.boats = [];
    this.clear();
    this.task = undefined;
    const stars = starsFor(this.clean, this.total, this.reloaded);
    const d = nextLevelSmart(GAME_ID, this.level, { ...statsFromRun(this.run, this.clean, this.total), stars }, { maxLevel: MAX_LEVEL, up: 0.83, down: 0.5 });
    this.run?.end({ completed: true, stars, score: this.clean, total: this.total, level: this.level, reloaded: this.reloaded, ...levelLog(d) });
    this.run = undefined;
    const from = this.level;
    this.save.level = d.level;
    this.persist();
    this.magpieFlies();
    this.keep(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.45).setInteractive().setDepth(HUD_DEPTH + 1));
    this.keep(this.add.rectangle(W / 2, 330, 820, 440, 0xfffaf0).setStrokeStyle(8, 0x1d4e57).setDepth(HUD_DEPTH + 1));
    this.keep(this.add.text(W / 2, 160, stars === 3 ? 'Весь груз дома!' : 'Поход окончен!', { fontFamily: FONT, fontSize: '50px', color: '#1d4e57' }).setOrigin(0.5).setDepth(HUD_DEPTH + 2));
    for (let i = 0; i < 3; i++) this.keep(this.add.star(W / 2 - 110 + i * 110, 245, 5, 22, 48, i < stars ? 0xffd166 : 0xdee2e6).setStrokeStyle(4, 0x3d2b1f).setDepth(HUD_DEPTH + 2));
    this.keep(this.add.text(W / 2, 312, `Метко и вовремя: ${this.clean} из ${this.total}`, { fontFamily: FONT, fontSize: '28px', color: '#2b2d42' }).setOrigin(0.5).setDepth(HUD_DEPTH + 2));
    this.keep(this.add.text(W / 2, 354, levelNote(from, d), { fontFamily: FONT, fontSize: '28px', color: d.change > 0 ? '#2a9d8f' : '#7a4a24' }).setOrigin(0.5).setDepth(HUD_DEPTH + 2));
    this.keep(button(this, W / 2 - 170, 460, 'Ещё раз', () => void this.again(), { w: 260, h: 84, color: 0x2a9d8f }).setDepth(HUD_DEPTH + 3));
    this.keep(button(this, W / 2 + 170, 460, 'Домой', () => goHome(this), { w: 260, h: 84, color: 0x6c757d }).setDepth(HUD_DEPTH + 3));
    this.keep(showProgress(this, { game: GAME_ID, level: from, stars, next: d.level }).bar);
    void this.talk(phrase(stars === 3 ? 'kettle.torp.end' : 'kettle.torp.end.more'), phrase('magpie.torp.end'));
  }

  private async again() {
    this.level = this.save.level;
    this.spec = spec(this.level);
    return this.startRound();
  }
}

/** Cargo words for a level: things only, easy words first, harder ones from level 3. */
export function cargoPool(level: number): string[] {
  const cats = new Set<string>(CARGO_CATS);
  const things = PICTURES.filter((w) => cats.has(w.cat) && !NOT_CARGO.has(w.id));
  return byLevel(upToLevel(things, levelForStage(level))).map((w) => w.id);
}
