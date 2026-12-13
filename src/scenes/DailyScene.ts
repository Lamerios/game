import Phaser from 'phaser';
import { startRun, type Run } from '../core/analytics';
import { voice } from '../core/audio';
import { markWarmup, WARMUP_COINS, warmupOptions, warmupWords } from '../core/daily';
import { COLORS as PAINTS, PICTURES } from '../core/dictionary';
import { english, ENGLISH, phrase, type Utterance } from '../core/phrases';
import { addCoins, coins } from '../core/treasure';
import { readWordLog, recordWord } from '../core/wordLog';
import { preloadWordPictures } from '../games/snake/SnakeScene';
import { mulberry32, type Rng } from '../games/common/rng';
import { button, FONT, H, W } from './ui';

export const DAILY_GAME = 'daily';
/** Words the warm-up can show: pictures and colour splashes. */
export const WARMUP_POOL: readonly string[] = [...PICTURES, ...PAINTS].map((w) => w.id).filter((id) => ENGLISH[id] !== undefined);

/**
 * «Разминка»: before the first game of the day Rumb brings back up to five
 * English words whose review is due (spaced repetition). Hear the word, tap
 * its picture; a miss shows the right one and the word comes again at once.
 * A chest of coins at the end, then straight on to the game the child picked.
 */
export class DailyScene extends Phaser.Scene {
  private next: { scene: string; data?: object } = { scene: 'Menu' };
  private rng!: Rng;
  private run?: Run;
  private talkToken = 0;
  private layer: Phaser.GameObjects.GameObject[] = [];
  private words: string[] = [];

  constructor() {
    super('Daily');
  }

  init(data: { next?: string; nextData?: object }) {
    this.next = { scene: data?.next ?? 'Menu', data: data?.nextData };
  }

  preload() {
    this.words = warmupWords(readWordLog(), WARMUP_POOL, Date.now());
    preloadWordPictures(this, WARMUP_POOL.filter((id) => readWordLog()[id] || this.words.includes(id)));
  }

  create() {
    this.rng = mulberry32(Date.now() & 0xffffffff);
    this.layer = [];
    this.add.rectangle(W / 2, H / 2, W, H, 0x1b4965);
    const g = this.add.graphics();
    g.fillStyle(0x2a6f97, 1).fillRoundedRect(60, 120, W - 120, H - 170, 30);
    this.add.text(W / 2, 64, 'Разминка', { fontFamily: FONT, fontSize: '52px', color: '#ffd166', fontStyle: 'bold', stroke: '#14365a', strokeThickness: 10 }).setOrigin(0.5);
    this.add.image(110, H - 110, 'char-rumb').setDisplaySize(150, 150);
    this.add.image(W - 200, 64, 'coin').setDisplaySize(44, 44);
    this.add.text(W - 170, 64, String(coins()), { fontFamily: FONT, fontSize: '32px', color: '#ffd166', stroke: '#3d2b1f', strokeThickness: 6 }).setOrigin(0, 0.5).setName('coins');
    this.events.once('shutdown', () => {
      this.talkToken++;
      voice.stop();
      this.run?.end({ completed: false });
    });
    this.time.delayedCall(0, () => void this.play());
  }

  private async talk(...lines: Utterance[]): Promise<boolean> {
    const token = ++this.talkToken;
    for (const u of lines) {
      if (token !== this.talkToken || !this.sys.isActive()) return false;
      voice.say(u);
      await voice.idle(9000);
    }
    return token === this.talkToken && this.sys.isActive();
  }

  private wait(ms: number) {
    return new Promise<boolean>((r) => this.time.delayedCall(ms, () => r(this.sys.isActive())));
  }

  private clear() {
    this.layer.forEach((o) => o.destroy());
    this.layer = [];
  }

  private dots: Phaser.GameObjects.Arc[] = [];

  private async play() {
    const log = readWordLog();
    if (this.words.length === 0) return this.leave();
    this.run = startRun(DAILY_GAME, { words: this.words.length });
    this.dots = this.words.map((_, i) => this.add.circle(W / 2 - (this.words.length - 1) * 22 + i * 44, 150, 13, 0xffffff, 0.3).setStrokeStyle(3, 0xffffff));
    if (!(await this.talk(phrase('rumb.daily.hello')))) return;
    let right = 0;
    for (let i = 0; i < this.words.length; i++) {
      const ok = await this.round(this.words[i]!, warmupOptions(this.words[i]!, log, WARMUP_POOL, this.rng));
      if (ok === undefined) return;
      if (ok) right++;
      this.dots[i]?.setFillStyle(ok ? 0x38b000 : 0xffb703, 1);
    }
    this.clear();
    addCoins(WARMUP_COINS);
    markWarmup();
    this.run.end({ completed: true, right, total: this.words.length, stars: right >= this.words.length ? 3 : right >= this.words.length - 1 ? 2 : 1 });
    this.run = undefined;
    const chest = this.add.image(W / 2, H / 2, 'crate').setDisplaySize(220, 220).setScale(0);
    this.tweens.add({ targets: chest, scale: 1, duration: 450, ease: 'Back.easeOut' });
    for (let k = 0; k < WARMUP_COINS; k++) {
      const c = this.add.image(W / 2, H / 2, 'coin').setDisplaySize(60, 60);
      this.tweens.add({ targets: c, x: W - 200, y: 64, delay: 500 + k * 180, duration: 600, ease: 'Cubic.easeIn', onComplete: () => c.destroy() });
    }
    (this.children.getByName('coins') as Phaser.GameObjects.Text | null)?.setText(String(coins()));
    await this.talk(phrase('rumb.daily.end'));
    await this.wait(300);
    this.leave();
  }

  /** One word: true = right first time, false = after a miss, undefined = the scene closed. */
  private async round(target: string, options: string[]): Promise<boolean | undefined> {
    this.clear();
    const cue = english(target);
    const t0 = Date.now();
    this.run?.ask(target);
    const n = options.length;
    const gap = 330;
    const cards = options.map((id, i) => {
      const x = W / 2 - ((n - 1) * gap) / 2 + i * gap;
      const bg = this.add.rectangle(0, 0, 280, 280, 0xfff3d6).setStrokeStyle(8, 0x5c3317);
      const pic = this.add.image(0, 0, `snake-${id}`).setDisplaySize(230, 230);
      const c = this.add.container(x, 380, [bg, pic]).setSize(280, 280).setInteractive({ useHandCursor: true });
      c.setData('id', id);
      this.layer.push(c);
      return c;
    });
    const listen = button(this, W / 2, 610, 'Ещё раз', () => {
      this.run?.event('repeat', { item: target });
      voice.say(cue);
    }, { w: 300, h: 80, color: 0x2a9d8f });
    this.layer.push(listen);
    if (!(await this.talk(cue))) return undefined;
    let misses = 0;
    for (;;) {
      const picked = await new Promise<string | undefined>((resolve) => {
        cards.forEach((c) => c.once('pointerup', () => resolve(c.getData('id') as string)));
        this.events.once('shutdown', () => resolve(undefined));
      });
      cards.forEach((c) => c.removeAllListeners('pointerup'));
      if (picked === undefined || !this.sys.isActive()) return undefined;
      const ok = picked === target;
      this.run?.answer({ item: target, correct: ok, firstTry: ok && misses === 0, chosen: ok ? undefined : picked, ms: Date.now() - t0 });
      if (ok) {
        // a miss was already written down at the first wrong tap
        if (misses === 0) recordWord(target, true, DAILY_GAME);
        const card = cards.find((c) => c.getData('id') === target)!;
        this.tweens.add({ targets: card, scale: 1.12, yoyo: true, duration: 220 });
        if (!(await this.talk(phrase('rumb.daily.right'), cue))) return undefined;
        return misses === 0;
      }
      misses++;
      if (misses === 1) recordWord(target, false, DAILY_GAME, Date.now(), [picked]);
      const bad = cards.find((c) => c.getData('id') === picked)!;
      this.tweens.add({ targets: bad, angle: { from: -8, to: 8 }, yoyo: true, repeat: 2, duration: 80, onComplete: () => bad.setAngle(0) });
      const good = cards.find((c) => c.getData('id') === target)!;
      const glow = this.add.rectangle(0, 0, 300, 300, 0xffd166, 0).setStrokeStyle(10, 0xffd166);
      good.addAt(glow, 0);
      this.tweens.add({ targets: glow, alpha: 0.3, yoyo: true, repeat: -1, duration: 400 });
      if (!(await this.talk(english(picked), phrase('rumb.daily.wrong'), cue))) return undefined;
    }
  }

  private leave() {
    this.cameras.main.fadeOut(200, 11, 34, 51);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(this.next.scene, this.next.data));
  }
}
