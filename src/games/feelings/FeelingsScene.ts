import { portraitBase } from '../../art/sheets';
import Phaser from 'phaser';
import { richBackdrop } from '../../art/rich';
import { EMOTIONS, FACE_CHARS, faceSvg, type Emotion, type Face, type FaceChar } from '../../art/emotions';
import { startRun, type Run } from '../../core/analytics';
import { voice } from '../../core/audio';
import { english, ENGLISH, phrase, type PhraseId, type Utterance } from '../../core/phrases';
import { levelLog, levelNote, nextLevelSmart, statsFromRun } from '../../core/smartLevel';
import { readWordLog, planWords, recordWord } from '../../core/wordLog';
import { button, FONT, H, W, loadingHint } from '../../scenes/ui';
import { beep, bell } from '../common/beep';
import { goHome } from '../common/home';
import { showProgress } from '../common/progressUi';
import { mulberry32, type Rng } from '../common/rng';
import {
  GAME_ID, MAX_LEVEL, memoryClean, planRound, readSave, SAVE_KEY, shuffle, spec, starsFor, storyId, TASKS_PER_ROUND,
  wordsUpTo, type Card, type FeelingsSave, type Task,
} from './logic';

const toUri = (s: string) => `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(s)))}`;
const faceKey = (char: FaceChar, face: Face) => `fe-${char}-${face}`;

/** Card colours per hero, so a hero is easy to spot across cards. */
const CHAR_COLOR: Record<FaceChar, number> = {
  kettle: 0x8d99ae, raccoon: 0x6c757d, blot: 0x7b2cbf, walrus: 0xb5651d, strelka: 0x4cc9f0, general: 0x40916c,
};
const CHAR_NAME: Record<FaceChar, string> = {
  kettle: 'Пыхтелкин', raccoon: 'Болтик', blot: 'Клякса', walrus: 'Пломбир', strelka: 'Стрелка', general: 'Генерал Ладья',
};
const PANEL_Y = 112;
const HUD_DEPTH = 24;

interface CardView {
  box: Phaser.GameObjects.Container;
  card: Card;
}

/**
 * «Настроение команды»: Captain Klyaksa learns how the crew feels and the child
 * names feelings in English on crew portrait cards. See logic.ts for the tasks.
 */
export class FeelingsScene extends Phaser.Scene {
  private rng!: Rng;
  private save!: FeelingsSave;
  private level = 1;
  private run?: Run;
  private talkToken = 0;
  /** Things of the task on screen, cleared between tasks. */
  private layer: Phaser.GameObjects.GameObject[] = [];
  private clean = 0;
  private total = 0;
  private busy = false;
  private explained = new Set<string>();
  private dots: Phaser.GameObjects.GameObject[] = [];
  private blot?: Phaser.GameObjects.Image;

  constructor() {
    super('Feelings');
  }

  preload() {
    loadingHint(this, 'Собираем команду');
    for (const c of FACE_CHARS) {
      for (const f of ['calm', ...EMOTIONS] as Face[]) {
        const key = faceKey(c, f);
        if (!this.textures.exists(key)) this.load.svg(key, toUri(faceSvg(c, f, portraitBase(this, c))), { width: 240, height: 240 });
      }
    }
  }

  create() {
    this.rng = mulberry32(Date.now() & 0xffffffff);
    try {
      this.save = readSave(localStorage.getItem(SAVE_KEY));
    } catch {
      this.save = readSave(null);
    }
    this.level = this.save.level;
    this.layer = [];
    this.drawCabin();
    button(this, 1190, 40, 'Домой', () => this.leave(), { w: 160, h: 64, color: 0x6c757d }).setDepth(HUD_DEPTH);
    this.events.once('shutdown', () => {
      this.talkToken++;
      voice.stop();
      this.run?.end({ completed: false });
      this.run = undefined;
    });
    this.time.delayedCall(0, () => void this.startRound());
  }

  private leave() {
    this.run?.end({ completed: false });
    this.run = undefined;
    goHome(this);
  }

  // ---------- look ----------

  private drawCabin() {
    const g = this.add.graphics();
    // Captain's cabin: vertical planks with nails, a beam, a porthole with the sea.
    const tones = [0x9c6b45, 0x93623d, 0xa47350, 0x8d5c38];
    if (!richBackdrop(this, 'art-workshop', W, H, 0.8)) for (let i = 0, x = 0; x < W; i++, x += 96) {
      g.fillStyle(tones[i % tones.length]!).fillRect(x, 0, 96, H);
      g.fillStyle(0xffffff, 0.06).fillRect(x + 6, 0, 10, H);
      g.fillStyle(0x3d2412, 0.5).fillRect(x + 94, 0, 3, H);
      g.fillStyle(0x3d2412, 0.6).fillCircle(x + 48, 176, 4).fillCircle(x + 48, 664, 4);
      g.lineStyle(2, 0x6e4528, 0.35).strokeEllipse(x + 30 + ((i * 37) % 40), 330 + ((i * 113) % 260), 16, 30);
    }
    g.fillStyle(0x5c3a24).fillRect(0, 150, W, 22).fillStyle(0x3d2412, 0.5).fillRect(0, 170, W, 4);
    g.fillStyle(0x3d2412, 0.45).fillRect(0, H - 34, W, 34);
    this.blot = this.add.image(110, 610, 'char-blot').setDisplaySize(190, 175).setDepth(5);
    this.tweens.add({ targets: this.blot, y: 602, yoyo: true, repeat: -1, duration: 1300, ease: 'Sine.easeInOut' });
    const hit = this.add.rectangle(110, 610, 180, 170, 0, 0).setInteractive({ useHandCursor: true }).setDepth(6);
    hit.on('pointerup', () => this.repeat?.());
  }

  /** Re-says the current question (tap on Klyaksa). */
  private repeat?: () => void;

  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.layer.push(o);
    return o;
  }

  private clear() {
    this.layer.forEach((o) => o.destroy());
    this.layer = [];
  }

  private async talk(...lines: Utterance[]): Promise<boolean> {
    const token = ++this.talkToken;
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

  /** The question on a parchment strip at the top. */
  private prompt(text: string, sub?: string) {
    const bg = this.keep(this.add.rectangle(W / 2 - 60, PANEL_Y - 40, 900, sub ? 110 : 78, 0xfff3d6).setStrokeStyle(5, 0x3d2b1f));
    bg.setOrigin(0.5, 0);
    this.keep(this.add.text(W / 2 - 60, PANEL_Y - 2, text, { fontFamily: FONT, fontSize: text.length > 42 ? '28px' : '36px', color: '#3d2b1f', align: 'center', wordWrap: { width: 860 } }).setOrigin(0.5));
    if (sub) this.keep(this.add.text(W / 2 - 60, PANEL_Y + 40, sub, { fontFamily: FONT, fontSize: '26px', color: '#7a4a24' }).setOrigin(0.5));
  }

  private drawDots(done: number) {
    this.dots.forEach((d) => d.destroy());
    this.dots = [];
    for (let i = 0; i < TASKS_PER_ROUND; i++) {
      const d = this.add.circle(48 + i * 34, 40, 12, i < done ? 0xffd166 : 0x3d2b1f, i < done ? 1 : 0.5).setStrokeStyle(3, 0xfff3d6).setDepth(HUD_DEPTH);
      this.dots.push(d);
    }
    this.dots.push(this.add.text(48 + TASKS_PER_ROUND * 34, 40, `Уровень ${this.level}`, { fontFamily: FONT, fontSize: '26px', color: '#fff3d6' }).setOrigin(0, 0.5).setDepth(HUD_DEPTH));
  }

  /** A portrait card; `open` false shows the back. */
  private makeCard(x: number, y: number, w: number, h: number, card: Card, label: boolean): Phaser.GameObjects.Container {
    const color = CHAR_COLOR[card.char];
    const shadow = this.add.rectangle(6, 8, w, h, 0x000000, 0.25);
    const frame = this.add.rectangle(0, 0, w, h, color).setStrokeStyle(5, 0x2b2d42);
    const inner = this.add.rectangle(0, label ? -10 : 0, w - 16, h - (label ? 36 : 16), 0xfffaf0);
    const size = Math.min(w - 20, h - (label ? 46 : 20));
    const img = this.add.image(0, label ? -14 : 0, faceKey(card.char, card.face)).setDisplaySize(size, size);
    const parts: Phaser.GameObjects.GameObject[] = [shadow, frame, inner, img];
    if (label) parts.push(this.add.text(0, h / 2 - 15, CHAR_NAME[card.char], { fontFamily: FONT, fontSize: w < 200 ? '18px' : '22px', color: '#ffffff', stroke: '#2b2d42', strokeThickness: 4 }).setOrigin(0.5));
    const c = this.add.container(x, y, parts).setSize(w, h);
    c.setData('img', img);
    return c;
  }

  /** Positions for n cards in the play area (one row up to 4, then 2 rows). */
  private grid(n: number, area = { top: 190, bottom: 640, left: 230, right: 1250 }): { x: number; y: number; w: number; h: number }[] {
    const rows = n <= 4 ? 1 : 2;
    const cols = Math.ceil(n / rows);
    const aw = area.right - area.left;
    const ah = area.bottom - area.top;
    const w = Math.min(250, aw / cols - 24);
    const h = Math.min(w * 1.18, ah / rows - 20);
    return Array.from({ length: n }, (_, i) => {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const inRow = Math.min(cols, n - r * cols);
      const x = area.left + aw / 2 + (c - (inRow - 1) / 2) * (aw / cols);
      const y = area.top + ah / 2 + (r - (rows - 1) / 2) * (ah / rows);
      return { x, y, w, h };
    });
  }

  private pop(o: Phaser.GameObjects.Container, delay: number) {
    o.setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: o, scale: 1, alpha: 1, delay, duration: 260, ease: 'Back.easeOut' });
  }

  private glow(o: Phaser.GameObjects.Container, color = 0xffd166) {
    const w = (o.width || 200) + 24;
    const h = (o.height || 200) + 24;
    const ring = this.add.rectangle(0, 0, w, h, color, 0).setStrokeStyle(10, color);
    o.addAt(ring, 0);
    this.tweens.add({ targets: ring, alpha: 0.3, yoyo: true, repeat: -1, duration: 380 });
    return ring;
  }

  private praise(): Utterance {
    return phrase(`blot.feel.right.${Math.floor(this.rng() * 3)}` as PhraseId);
  }

  // ---------- round ----------

  private async startRound() {
    this.clear();
    this.clean = 0;
    this.total = 0;
    const pool = wordsUpTo(spec(this.level).words);
    // Spaced repetition: due and least-known feelings come first.
    const focus = planWords(pool, 4, 2, this.rng, Date.now(), readWordLog()) as Emotion[];
    const tasks = planRound(this.level, this.rng, focus);
    this.run = startRun(GAME_ID, { level: this.level });
    this.drawDots(0);
    if (!this.explained.has('hello')) {
      this.explained.add('hello');
      this.prompt('Настроение команды');
      if (!(await this.talk(phrase('blot.feel.hello')))) return;
      this.clear();
    }
    for (let i = 0; i < tasks.length; i++) {
      const t = tasks[i]!;
      const ok = await this.play(t);
      if (ok === undefined) return;
      this.total++;
      if (ok) this.clean++;
      this.drawDots(i + 1);
      this.clear();
    }
    this.finish();
  }

  private play(t: Task): Promise<boolean | undefined> {
    if (t.kind === 'memory') return this.playMemory(t.pairs);
    if (t.kind === 'story') return this.playStory(t);
    return this.playPick(t);
  }

  // ---------- listen / who: pick a card ----------

  private async playPick(t: Extract<Task, { kind: 'listen' | 'who' }>): Promise<boolean | undefined> {
    const question: Utterance[] =
      t.kind === 'listen' ? [english(`emo.who.${t.word}`)] : [phrase(`blot.feel.who.${t.char}` as PhraseId), english(t.word)];
    this.prompt(t.kind === 'listen' ? `Who is ${ENGLISH[t.word] ?? t.word}?` : `Найди: ${CHAR_NAME[t.char]}`, t.kind === 'who' ? 'Слушай, какое настроение' : undefined);
    const spots = this.grid(t.cards.length);
    const views: CardView[] = t.cards.map((card, i) => {
      const s = spots[i]!;
      const box = this.keep(this.makeCard(s.x, s.y, s.w, s.h, card, t.kind === 'who'));
      this.pop(box, i * 70);
      return { box, card };
    });
    this.repeat = () => void this.talk(...question);
    const intro: Utterance[] = [];
    if (t.kind === 'listen' && !this.explained.has('listen')) intro.push(phrase('blot.feel.listen'));
    if (t.kind === 'who' && !this.explained.has('who')) intro.push(phrase('blot.feel.who.how'));
    this.explained.add(t.kind);
    const t0 = Date.now();
    void this.talk(...intro, ...question);

    let wrong = 0;
    return new Promise((resolve) => {
      views.forEach((v, i) => {
        v.box.setInteractive({ useHandCursor: true });
        v.box.on('pointerup', async () => {
          if (this.busy || !this.sys.isActive()) return;
          if (i === t.answer) {
            this.busy = true;
            views.forEach((o) => o.box.disableInteractive());
            const first = wrong === 0;
            this.run?.answer({ item: t.word, correct: true, firstTry: first, ms: Date.now() - t0, skill: t.kind, level: this.level });
            recordWord(t.word, first, GAME_ID);
            this.glow(v.box, 0x80ed99);
            bell(this);
            this.tweens.add({ targets: v.box, scale: 1.08, yoyo: true, duration: 200 });
            views.forEach((o) => o !== v && this.tweens.add({ targets: o.box, alpha: 0.35, duration: 300 }));
            await this.talk(english(`emo.it.${t.word}`), this.praise());
            this.busy = false;
            resolve(this.sys.isActive() ? first : undefined);
          } else {
            wrong++;
            this.busy = true;
            this.run?.answer({ item: t.word, correct: false, chosen: v.card.face, ms: Date.now() - t0, skill: t.kind, level: this.level });
            beep(this, [220, 180], 0.15, 'square', 0.06);
            this.tweens.add({ targets: v.box, x: v.box.x + 10, yoyo: true, repeat: 2, duration: 50 });
            // Name what was picked: the wrong card still teaches its word.
            const same = t.kind === 'who' && v.card.face === t.word;
            const lines: Utterance[] = same ? [phrase('blot.feel.wrong.who')] : [english(`emo.it.${v.card.face}`), phrase(t.kind === 'who' ? 'blot.feel.wrong.who' : 'blot.feel.wrong')];
            if (wrong >= 2) this.glow(views[t.answer]!.box);
            this.busy = false;
            await this.talk(...lines, ...question);
          }
        });
      });
    });
  }

  // ---------- story: pick the word by ear ----------

  private async playStory(t: Extract<Task, { kind: 'story' }>): Promise<boolean | undefined> {
    const story = phrase(storyId(t.word, t.story) as PhraseId);
    const ask = phrase(`blot.feel.ask.${t.char}` as PhraseId);
    this.prompt(story.show);
    const hero = this.keep(this.makeCard(400, 400, 260, 310, { char: t.char, face: t.word }, true));
    const img = hero.getData('img') as Phaser.GameObjects.Image;
    img.setTexture(faceKey(t.char, 'calm'));
    const q = this.add.text(0, 0, '?', { fontFamily: FONT, fontSize: '96px', color: '#ffd166', stroke: '#3d2b1f', strokeThickness: 10 }).setOrigin(0.5);
    hero.add(q);
    q.setPosition(110, -140);
    this.pop(hero, 0);

    // Word buttons: the first tap says the word, a tap on the chosen one answers.
    const n = t.options.length;
    const bw = 340;
    const bh = n > 3 ? 82 : 96;
    const gap = n > 3 ? 96 : 116;
    const y0 = 400 - ((n - 1) * gap) / 2;
    let chosen = -1;
    const btns = t.options.map((e, i) => {
      const bg = this.add.rectangle(0, 0, bw, bh, 0x277da1).setStrokeStyle(6, 0x1b4965);
      const icon = this.add.text(-bw / 2 + 36, 0, '🔊', { fontSize: '34px' }).setOrigin(0.5);
      const label = this.add.text(20, 0, ENGLISH[e] ?? e, { fontFamily: FONT, fontSize: '42px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
      const c = this.keep(this.add.container(870, y0 + i * gap, [bg, icon, label]).setSize(bw, bh).setInteractive({ useHandCursor: true }));
      c.setData('bg', bg);
      this.pop(c, 200 + i * 90);
      return c;
    });
    const mark = (i: number) =>
      btns.forEach((b, k) => {
        const bg = b.getData('bg') as Phaser.GameObjects.Rectangle;
        bg.setFillStyle(k === i ? 0xf4a261 : 0x277da1).setStrokeStyle(6, k === i ? 0xffd166 : 0x1b4965);
        b.setScale(k === i ? 1.06 : 1);
      });
    const intro: Utterance[] = [story, ask];
    if (!this.explained.has('story')) intro.push(phrase('blot.feel.story.how'));
    this.explained.add('story');
    this.repeat = () => void this.talk(story, ask);
    const t0 = Date.now();
    void this.talk(...intro);

    let wrong = 0;
    return new Promise((resolve) => {
      btns.forEach((b, i) => {
        b.on('pointerup', async () => {
          if (this.busy || !this.sys.isActive()) return;
          const e = t.options[i]!;
          if (chosen !== i) {
            chosen = i;
            mark(i);
            void this.talk(english(e));
            return;
          }
          if (i === t.answer) {
            this.busy = true;
            btns.forEach((o) => o.disableInteractive());
            const first = wrong === 0;
            this.run?.answer({ item: t.word, correct: true, firstTry: first, ms: Date.now() - t0, skill: 'story', level: this.level });
            recordWord(t.word, first, GAME_ID);
            q.destroy();
            this.tweens.add({ targets: img, scaleX: 0, duration: 140, yoyo: true, onYoyo: () => img.setTexture(faceKey(t.char, t.word)) });
            this.glow(hero, 0x80ed99);
            this.glow(b, 0x80ed99);
            bell(this);
            await this.talk(english(`emo.it.${t.word}`), this.praise());
            this.busy = false;
            resolve(this.sys.isActive() ? first : undefined);
          } else {
            wrong++;
            chosen = -1;
            mark(-1);
            this.run?.answer({ item: t.word, correct: false, chosen: e, ms: Date.now() - t0, skill: 'story', level: this.level });
            beep(this, [220, 180], 0.15, 'square', 0.06);
            // Show how that feeling would look, then back to the question.
            img.setTexture(faceKey(t.char, e));
            this.tweens.add({ targets: b, alpha: 0.4, duration: 300 });
            b.disableInteractive();
            if (wrong >= 2) this.glow(btns[t.answer]!);
            await this.talk(english(`emo.it.${e}`), phrase('blot.feel.wrong.story'));
            if (this.sys.isActive()) img.setTexture(faceKey(t.char, 'calm'));
          }
        });
      });
    });
  }

  // ---------- memory: face ↔ word ----------

  private async playMemory(pairs: Card[]): Promise<boolean | undefined> {
    this.prompt('Игра на память: лицо + слово');
    this.repeat = () => void this.talk(phrase('blot.feel.memory'));
    void this.talk(phrase('blot.feel.memory'));
    type Mem = { box: Phaser.GameObjects.Container; front: Phaser.GameObjects.Container; back: Phaser.GameObjects.Container; word: Emotion; isWord: boolean; open: boolean; done: boolean };
    const deck = shuffle(this.rng, pairs.flatMap((p) => [{ ...p, isWord: false }, { ...p, isWord: true }]));
    const spots = this.grid(deck.length, { top: 190, bottom: 650, left: 220, right: 1260 });
    const cards: Mem[] = deck.map((d, i) => {
      const s = spots[i]!;
      const w = Math.min(s.w, 165);
      const h = Math.min(s.h, 200);
      const back = this.add.container(0, 0, [
        this.add.rectangle(5, 7, w, h, 0x000000, 0.25),
        this.add.rectangle(0, 0, w, h, 0x3c096c).setStrokeStyle(5, 0x2b2d42),
        this.add.rectangle(0, 0, w - 18, h - 18, 0x5a189a).setStrokeStyle(3, 0xc77dff),
        this.add.text(0, 0, '?', { fontFamily: FONT, fontSize: '64px', color: '#e0aaff', fontStyle: 'bold' }).setOrigin(0.5),
      ]);
      let front: Phaser.GameObjects.Container;
      if (d.isWord) {
        const label = ENGLISH[d.face] ?? d.face;
        front = this.add.container(0, 0, [
          this.add.rectangle(5, 7, w, h, 0x000000, 0.25),
          this.add.rectangle(0, 0, w, h, 0xffd166).setStrokeStyle(5, 0x2b2d42),
          this.add.rectangle(0, 0, w - 16, h - 16, 0xfffaf0),
          this.add.text(0, -h * 0.22, '🔊', { fontSize: '34px' }).setOrigin(0.5),
          this.add.text(0, h * 0.12, label, { fontFamily: FONT, fontSize: label.length > 7 ? '26px' : '32px', color: '#1b4965', fontStyle: 'bold' }).setOrigin(0.5),
        ]);
      } else {
        front = this.makeCard(0, 0, w, h, d, false);
      }
      front.setVisible(false);
      const box = this.keep(this.add.container(s.x, s.y, [back, front]).setSize(w, h).setInteractive({ useHandCursor: true }));
      this.pop(box, i * 40);
      return { box, front, back, word: d.face, isWord: d.isWord, open: false, done: false };
    });

    const flip = (m: Mem, open: boolean) =>
      new Promise<void>((r) => {
        m.open = open;
        this.tweens.add({
          targets: m.box, scaleX: 0, duration: 110, yoyo: true,
          onYoyo: () => {
            m.front.setVisible(open);
            m.back.setVisible(!open);
          },
          onComplete: () => r(),
        });
      });

    let misses = 0;
    let first: Mem | undefined;
    const t0 = Date.now();
    return new Promise((resolve) => {
      cards.forEach((m) => {
        m.box.on('pointerup', async () => {
          if (this.busy || m.open || m.done || !this.sys.isActive()) return;
          await flip(m, true);
          if (m.isWord) void this.talk(english(m.word));
          else beep(this, [660], 0.08, 'sine', 0.06);
          if (!first) {
            first = m;
            return;
          }
          const a = first;
          first = undefined;
          this.busy = true;
          if (a.word === m.word && a.isWord !== m.isWord) {
            a.done = m.done = true;
            this.glow(a.box, 0x80ed99);
            this.glow(m.box, 0x80ed99);
            bell(this);
            await this.wait(500);
            await this.talk(english(m.word));
            this.busy = false;
            if (cards.every((c) => c.done)) {
              const ok = memoryClean(pairs.length, misses);
              this.run?.answer({ item: 'memory', correct: ok, firstTry: ok, ms: Date.now() - t0, skill: 'memory', level: this.level, misses });
              for (const p of pairs) recordWord(p.face, true, GAME_ID);
              await this.talk(this.praise());
              resolve(this.sys.isActive() ? ok : undefined);
            }
          } else {
            misses++;
            await this.wait(1100);
            if (!this.sys.isActive()) return resolve(undefined);
            await Promise.all([flip(a, false), flip(m, false)]);
            this.busy = false;
          }
        });
      });
    });
  }

  // ---------- end ----------

  private persist() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.save));
    } catch {
      /* private mode */
    }
  }

  private finish() {
    this.clear();
    this.repeat = undefined;
    const stars = starsFor(this.clean, this.total);
    const d = nextLevelSmart(GAME_ID, this.level, { ...statsFromRun(this.run, this.clean, this.total), stars }, { maxLevel: MAX_LEVEL, up: 0.83, down: 0.5 });
    this.run?.end({ completed: true, stars, score: this.clean, total: this.total, level: this.level, ...levelLog(d) });
    this.run = undefined;
    const from = this.level;
    this.save.level = d.level;
    this.persist();
    this.keep(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.45).setInteractive().setDepth(HUD_DEPTH + 1));
    this.keep(this.add.rectangle(W / 2, 320, 860, 440, 0xfffaf0).setStrokeStyle(8, 0x5a189a).setDepth(HUD_DEPTH + 1));
    this.keep(this.add.text(W / 2, 150, stars === 3 ? 'Ты понимаешь всю команду!' : 'Хорошая работа!', { fontFamily: FONT, fontSize: '46px', color: '#5a189a' }).setOrigin(0.5).setDepth(HUD_DEPTH + 2));
    for (let i = 0; i < 3; i++) this.keep(this.add.star(W / 2 - 110 + i * 110, 230, 5, 22, 48, i < stars ? 0xffd166 : 0xdee2e6).setStrokeStyle(4, 0x3d2b1f).setDepth(HUD_DEPTH + 2));
    this.keep(this.add.text(W / 2, 300, `С первого раза: ${this.clean} из ${this.total}`, { fontFamily: FONT, fontSize: '28px', color: '#2b2d42' }).setOrigin(0.5).setDepth(HUD_DEPTH + 2));
    this.keep(this.add.text(W / 2, 342, levelNote(from, d), { fontFamily: FONT, fontSize: '28px', color: d.change > 0 ? '#2a9d8f' : '#7a4a24' }).setOrigin(0.5).setDepth(HUD_DEPTH + 2));
    this.keep(this.add.image(W / 2 + 330, 210, faceKey('blot', stars === 3 ? 'excited' : 'happy')).setDisplaySize(150, 150).setDepth(HUD_DEPTH + 2));
    this.keep(button(this, W / 2 - 170, 450, 'Ещё раз', () => void this.again(), { w: 260, h: 84, color: 0x2a9d8f }).setDepth(HUD_DEPTH + 3));
    this.keep(button(this, W / 2 + 170, 450, 'Домой', () => goHome(this), { w: 260, h: 84, color: 0x6c757d }).setDepth(HUD_DEPTH + 3));
    this.keep(showProgress(this, { game: GAME_ID, level: from, stars, next: d.level }).bar);
    void this.talk(...(stars === 3 ? [phrase('blot.feel.end'), english('excited')] : [phrase('blot.feel.end.more')]));
  }

  private async again() {
    this.level = this.save.level;
    return this.startRound();
  }
}
