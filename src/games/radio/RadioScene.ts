import Phaser from 'phaser';
import { faceSvg } from '../../art/emotions';
import { startRun, type Run } from '../../core/analytics';
import { voice } from '../../core/audio';
import { english, phrase, type PhraseId, type Utterance } from '../../core/phrases';
import { button, FONT, H, W } from '../../scenes/ui';
import { beep, bell } from '../common/beep';
import { goHome } from '../common/home';
import { mulberry32, type Rng } from '../common/rng';
import { clipId, GUESTS, guest, introLine, type Dialog, type Option, type Speaker } from './content';
import { CALLS_PER_ROUND, GAME_ID, isRight, outcomeOf, pictureOf, planCalls, readSave, record, SAVE_KEY, type RadioSave } from './logic';

const toUri = (s: string) => `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(s)))}`;
const PIC = (id: string) => `snake-${id}`;
const PICTURES = ['radio', 'apple', 'pear', 'banana', 'grapes', 'milk', 'water', 'juice', ...GUESTS.map((g) => g.picture)];
/** Pause between the lines of a talk (plan E04: 350–550 ms). */
const LINE_GAP = 450;
const HUD = 40;
const today = () => new Date().toISOString().slice(0, 10);

/** Where a call is: options only answer in `choose`; a tap that began earlier is ignored (plan B04). */
type Phase = 'talk' | 'choose' | 'check';

/**
 * «Радиорубка» (plan v1, E01–E04): guests call the ship on the radio and speak
 * English; the child helps the crew by what they heard — who is it, how many
 * candles, which fruit or drink — or answers for a guest. No reading, no speed,
 * no lives. Rules and progress: logic.ts; the talks: content.ts.
 */
export class RadioScene extends Phaser.Scene {
  private rng!: Rng;
  private save!: RadioSave;
  private run?: Run;
  private token = 0;
  private layer: Phaser.GameObjects.GameObject[] = [];
  private waves: Phaser.GameObjects.Arc[] = [];
  private state: Phase = 'talk';
  private lastRound: string[] = [];
  private replayNow?: () => void;

  constructor() {
    super('Radio');
  }

  preload() {
    const base = `${import.meta.env.BASE_URL}snake/`;
    for (const id of PICTURES) if (!this.textures.exists(PIC(id))) this.load.image(PIC(id), `${base}${id}.webp`);
    if (!this.textures.exists('radio-strelka')) this.load.svg('radio-strelka', toUri(faceSvg('strelka', 'happy')), { width: 220, height: 220 });
  }

  create() {
    this.rng = mulberry32(Date.now() & 0xffffffff);
    try {
      this.save = readSave(localStorage.getItem(SAVE_KEY));
    } catch {
      this.save = readSave(null);
    }
    this.layer = [];
    this.drawRoom();
    button(this, 1190, 40, 'Домой', () => this.leave(), { w: 160, h: 64, color: 0x6c757d }).setDepth(HUD);
    this.events.once('shutdown', () => {
      this.token++;
      voice.stop();
      this.run?.end({ completed: false, reason: 'page_closed' });
      this.run = undefined;
    });
    this.time.delayedCall(0, () => void this.round(true));
  }

  private leave() {
    this.token++;
    voice.stop();
    this.run?.end({ completed: false, reason: 'home' });
    this.run = undefined;
    goHome(this);
  }

  private store() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.save));
    } catch {
      /* private mode */
    }
  }

  // ---------- look ----------

  private drawRoom() {
    const g = this.add.graphics();
    g.fillGradientStyle(0x0b2545, 0x0b2545, 0x13315c, 0x13315c).fillRect(0, 0, W, H);
    // a console along the bottom with lamps
    g.fillStyle(0x1d3557).fillRect(0, H - 120, W, 120).fillStyle(0x457b9d).fillRect(0, H - 124, W, 8);
    for (let x = 60; x < W; x += 140) g.fillStyle([0x38b000, 0xffd166, 0xe63946][(x / 140) % 3 | 0]!, 0.8).fillCircle(x, H - 60, 9);
    // the radio, and Strelka at it
    this.add.image(170, 330, PIC('radio')).setDisplaySize(240, 240);
    for (let i = 0; i < 3; i++) this.waves.push(this.add.circle(170, 250, 40 + i * 34, 0x000000, 0).setStrokeStyle(5, 0x8ecae6, 0).setDepth(2));
    const s = this.add.image(150, 560, 'radio-strelka').setDisplaySize(170, 170);
    this.tweens.add({ targets: s, y: 552, yoyo: true, repeat: -1, duration: 1400, ease: 'Sine.easeInOut' });
    // the radio replays the talk at any time (plan E03: no penalty)
    const hit = this.add.rectangle(170, 330, 240, 240, 0, 0).setInteractive({ useHandCursor: true }).setDepth(3);
    hit.on('pointerup', () => this.replayNow?.());
    this.add.text(170, 470, 'Ещё раз', { fontFamily: FONT, fontSize: '24px', color: '#8ecae6' }).setOrigin(0.5);
  }

  private onAir(on: boolean) {
    this.waves.forEach((w, i) => {
      this.tweens.killTweensOf(w);
      w.setStrokeStyle(5, 0x8ecae6, on ? 0.9 : 0);
      if (on) this.tweens.add({ targets: w, alpha: 0.2, yoyo: true, repeat: -1, duration: 420, delay: i * 140 });
      else w.setAlpha(1);
    });
  }

  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.layer.push(o);
    return o;
  }

  private clear() {
    this.layer.forEach((o) => o.destroy());
    this.layer = [];
    this.replayNow = undefined;
  }

  private title(text: string) {
    this.keep(this.add.rectangle(760, 70, 760, 76, 0xfff3d6).setStrokeStyle(5, 0x3d2b1f));
    this.keep(this.add.text(760, 70, text, { fontFamily: FONT, fontSize: text.length > 34 ? '28px' : '34px', color: '#3d2b1f', align: 'center', wordWrap: { width: 730 } }).setOrigin(0.5));
  }

  private async talk(...lines: Utterance[]): Promise<boolean> {
    const t = ++this.token;
    for (const u of lines) {
      if (t !== this.token || !this.sys.isActive()) return false;
      voice.say(u);
      await voice.idle(12000);
    }
    return t === this.token && this.sys.isActive();
  }

  private wait(ms: number) {
    return new Promise<void>((r) => this.time.delayedCall(ms, r));
  }

  /** One English line in its speaker's voice. */
  private line(who: Speaker, text: string): Utterance {
    return english(clipId(who, text));
  }

  /** Plays lines `from`..`to` (inclusive) of a talk, with the radio on air. Interrupts anything said before. */
  private async playTalk(d: Dialog, from = 0, to = d.lines.length - 1, swap?: { at: number; text: string }): Promise<boolean> {
    const t = ++this.token;
    voice.stop();
    this.onAir(true);
    for (let i = from; i <= to; i++) {
      const l = d.lines[i]!;
      voice.say(this.line(l.who, swap && swap.at === i ? swap.text : l.text));
      await voice.idle(12000);
      if (t !== this.token || !this.sys.isActive()) return false;
      if (i < to) await this.wait(LINE_GAP);
      if (t !== this.token || !this.sys.isActive()) return false;
    }
    this.onAir(false);
    return true;
  }

  // ---------- pictures ----------

  /** A cake with n candles. */
  private cake(x: number, y: number, n: number, size = 200): Phaser.GameObjects.Container {
    // drawn, not the cake picture: that one has its own candles and would spoil the count
    const g = this.add.graphics();
    const cw = size * 0.86;
    g.fillStyle(0xf4a261).fillRoundedRect(-cw / 2, -size * 0.12, cw, size * 0.46, 14);
    g.fillStyle(0xffffff).fillRoundedRect(-cw / 2, -size * 0.16, cw, size * 0.12, 10);
    for (let k = 0; k < 6; k++) g.fillCircle(-cw / 2 + 12 + k * ((cw - 24) / 5), -size * 0.04, 9);
    g.fillStyle(0xe76f51).fillRect(-cw / 2, size * 0.14, cw, 8);
    g.fillStyle(0xadb5bd).fillEllipse(0, size * 0.36, cw + 30, 20);
    const parts: Phaser.GameObjects.GameObject[] = [g];
    const w = size * 0.7;
    for (let i = 0; i < n; i++) {
      const cx = -w / 2 + (w / Math.max(1, n - 1)) * i;
      parts.push(this.add.rectangle(n === 1 ? 0 : cx, -size * 0.32, 10, 44, [0xe63946, 0x4cc9f0, 0xffd166, 0x38b000][i % 4]!).setStrokeStyle(2, 0xffffff));
      parts.push(this.add.ellipse(n === 1 ? 0 : cx, -size * 0.32 - 30, 12, 20, 0xffb703));
    }
    return this.add.container(x, y, parts).setSize(size, size);
  }

  /** The card of one option. */
  private optionCard(d: Dialog, o: Option, x: number, y: number, w: number, h: number): Phaser.GameObjects.Container {
    const parts: Phaser.GameObjects.GameObject[] = [this.add.rectangle(6, 8, w, h, 0, 0.25), this.add.rectangle(0, 0, w, h, 0xfffaf0).setStrokeStyle(6, 0x3d2b1f)];
    const size = Math.min(w, h) - 40;
    if (typeof o === 'number') {
      parts.push(this.cake(0, 10, o, size));
    } else if (d.skill === 'name' && d.mode === 'listen') {
      const g = GUESTS.find((x) => x.name === o)!;
      parts.push(this.add.image(0, -12, PIC(g.picture)).setDisplaySize(size - 30, size - 30));
      parts.push(this.add.text(0, h / 2 - 24, g.ru, { fontFamily: FONT, fontSize: '26px', color: '#3d2b1f' }).setOrigin(0.5));
    } else if (d.mode === 'reply') {
      // a line the guest could say: tap = hear it; the text is for the grown-up
      parts.push(this.add.text(0, -20, '🔊', { fontSize: '64px' }).setOrigin(0.5));
      parts.push(this.add.text(0, h / 2 - 34, String(o), { fontFamily: FONT, fontSize: '24px', color: '#6c757d', align: 'center', wordWrap: { width: w - 20 } }).setOrigin(0.5));
    } else {
      parts.push(this.add.image(0, 0, PIC(pictureOf(String(o)))).setDisplaySize(size, size));
    }
    return this.add.container(x, y, parts).setSize(w, h);
  }

  /** The role card of a reply call: who the child answers for. */
  private roleCard(d: Dialog) {
    const g = guest(d.guest);
    this.keep(this.add.rectangle(760, 240, 520, 200, 0x1d3557, 0.9).setStrokeStyle(5, 0x8ecae6));
    this.keep(this.add.image(620, 228, PIC(g.picture)).setDisplaySize(150, 150));
    this.keep(this.add.text(620, 318, g.ru, { fontFamily: FONT, fontSize: '24px', color: '#ffffff' }).setOrigin(0.5));
    if (d.role?.candles) this.keep(this.cake(870, 250, d.role.candles, 150));
    if (d.role?.fruit) {
      this.keep(this.add.image(850, 240, PIC(pictureOf(d.role.fruit))).setDisplaySize(130, 130));
      const ok = d.role.likes;
      const m = this.keep(this.add.graphics({ x: 940, y: 180 }));
      m.fillStyle(ok ? 0x38b000 : 0xe63946).fillCircle(0, 0, 32).lineStyle(9, 0xffffff);
      if (ok) m.beginPath().moveTo(-14, 0).lineTo(-3, 12).lineTo(16, -12).strokePath();
      else m.beginPath().moveTo(-12, -12).lineTo(12, 12).moveTo(12, -12).lineTo(-12, 12).strokePath();
    }
  }

  // ---------- round ----------

  private async round(first: boolean) {
    this.clear();
    if (first) {
      this.title('Радиорубка');
      if (!(await this.talk(phrase('strelka.radio.intro')))) return;
    }
    if (!this.save.met) {
      if (!(await this.meet())) return;
      this.save = { ...this.save, met: true };
      this.store();
    }
    const calls = planCalls(this.save, this.rng, CALLS_PER_ROUND, this.lastRound);
    this.lastRound = calls.map((c) => c.id);
    this.run = startRun(GAME_ID, { level: this.save.level, calls: calls.length });
    let own = 0;
    for (let i = 0; i < calls.length; i++) {
      this.clear();
      const res = await this.call(calls[i]!, i);
      if (res === undefined) return;
      if (res) own++;
      if (this.opened) {
        this.opened = false;
        if (!(await this.talk(phrase('strelka.radio.open')))) return;
      }
    }
    this.run.end({ completed: true, reason: 'finished', score: own, level: this.save.level });
    this.run = undefined;
    this.more();
  }

  private opened = false;

  /** Meets the four guests once: the radio says "This is Max.", the child can tap each to hear the name again. */
  private async meet(): Promise<boolean> {
    this.clear();
    this.title('Гости на связи');
    if (!(await this.talk(phrase('strelka.radio.meet')))) return false;
    const xs = [470, 670, 870, 1070];
    const cards = GUESTS.map((g, i) => {
      const c = this.keep(this.add.container(xs[i]!, 330, [
        this.add.rectangle(0, 0, 180, 220, 0xfffaf0).setStrokeStyle(6, 0x3d2b1f),
        this.add.image(0, -14, PIC(g.picture)).setDisplaySize(150, 150),
        this.add.text(0, 86, g.ru, { fontFamily: FONT, fontSize: '26px', color: '#3d2b1f' }).setOrigin(0.5),
      ]).setSize(180, 220).setAlpha(0.35));
      c.setInteractive({ useHandCursor: true }).on('pointerup', () => {
        this.tweens.add({ targets: c, y: 316, yoyo: true, duration: 160 });
        void this.talk(this.line(g.id, g.name));
      });
      return c;
    });
    for (let i = 0; i < GUESTS.length; i++) {
      const g = GUESTS[i]!;
      cards[i]!.setAlpha(1);
      this.tweens.add({ targets: cards[i], scale: 1.1, yoyo: true, duration: 250 });
      if (!(await this.talk(this.line('host', introLine(g)), this.line(g.id, g.name)))) return false;
      await this.wait(250);
    }
    await new Promise<void>((done) => {
      const b = this.keep(button(this, 770, 600, 'Дальше', () => done(), { w: 300, h: 84, color: 0x2a9d8f }));
      b.setDepth(5);
    });
    return this.sys.isActive();
  }

  /** One call. true = understood on the first try, false = with help, undefined = left. */
  private async call(d: Dialog, idx: number): Promise<boolean | undefined> {
    const run = this.run!;
    const taskId = `${run.id}.${idx}`;
    const q = this.question(d);
    this.title(`Вызов ${idx + 1} из ${CALLS_PER_ROUND}`);
    // the guest is on screen when the answer isn't the guest (names: hidden behind the radio)
    if (d.mode === 'reply') this.roleCard(d);
    else if (d.skill !== 'name' && d.skill !== 'speaker') {
      this.keep(this.add.image(760, 250, PIC(guest(d.guest).picture)).setDisplaySize(170, 170));
      this.keep(this.add.text(760, 350, guest(d.guest).ru, { fontFamily: FONT, fontSize: '24px', color: '#ffffff' }).setOrigin(0.5));
    } else {
      this.keep(this.add.text(760, 250, '?', { fontFamily: FONT, fontSize: '140px', color: '#8ecae6', fontStyle: 'bold' }).setOrigin(0.5));
    }
    this.state = 'talk';
    run.ask(d.id, { taskId, skill: d.skill, mode: d.mode, level: d.level, conceptId: `en.dialog.${d.skill}` });
    const t0 = Date.now();
    // the goal first (in Russian), then the talk; a reply call stops before the guest's line
    if (!(await this.talk(q))) return undefined;
    const upTo = d.mode === 'reply' ? d.slot! - 1 : d.lines.length - 1;
    if (!(await this.playTalk(d, 0, upTo))) return undefined;
    let replays = 0;
    let wrong = 0;
    let hinted = false;
    let shown = false;
    let picked: Option | undefined;

    const n = d.options.length;
    const w = n === 3 ? 230 : 260;
    const xs = d.options.map((_, i) => 760 + (i - (n - 1) / 2) * (w + 40));
    const y = d.mode === 'reply' ? 470 : 530;
    const views = d.options.map((o, i) => this.keep(this.optionCard(d, o, xs[i]!, y, w, d.mode === 'reply' ? 210 : 250)));
    views.forEach((v, i) => {
      v.setScale(0.6).setAlpha(0);
      this.tweens.add({ targets: v, scale: 1, alpha: 1, delay: i * 80, duration: 240, ease: 'Back.easeOut' });
    });
    this.state = 'choose';
    run.event('task.ready', { taskId, listenMs: Date.now() - t0 });

    this.replayNow = () => {
      if (this.state !== 'choose') return;
      replays++;
      run.event('replay', { taskId });
      void (async () => {
        this.state = 'talk';
        if (await this.playTalk(d, 0, upTo)) this.state = 'choose';
      })();
    };

    // reply: tap a card to hear it, then «Ответить» under it
    let confirm: Phaser.GameObjects.Container | undefined;
    const choice = await new Promise<Option | undefined>((done) => {
      const pick = (i: number) => {
        if (this.state !== 'choose') return;
        const o = d.options[i]!;
        if (d.mode === 'reply') {
          picked = o;
          views.forEach((v, k) => (v.list[1] as Phaser.GameObjects.Rectangle).setStrokeStyle(6, k === i ? 0xffd166 : 0x3d2b1f));
          void this.talk(this.line(d.guest, String(o)));
          confirm?.destroy();
          confirm = this.keep(button(this, xs[i]!, y + 160, 'Ответить', () => this.state === 'choose' && picked !== undefined && this.again?.(picked), { w: 220, h: 70, color: 0x2a9d8f }));
          return;
        }
        this.again?.(o);
      };
      views.forEach((v, i) => {
        // a press that started before the options were ready doesn't count: only a fresh tap (pointerdown + up on the card)
        let down = false;
        v.setInteractive({ useHandCursor: true });
        v.on('pointerdown', () => (down = this.state === 'choose'));
        v.on('pointerup', () => {
          if (down) pick(i);
          down = false;
        });
      });
      this.events.once('shutdown', () => done(undefined));
      // every answer (the first and after a mistake) comes through `again`
      this.again = done;
    });
    if (choice === undefined) return undefined;
    let current: Option = choice;
    for (;;) {
      this.state = 'check';
      const ok = isRight(d, current);
      run.answer({ item: d.id, correct: ok, chosen: ok ? undefined : String(current), attempt: wrong + 1, firstTry: ok && wrong === 0 && !shown, taskId, skill: d.skill });
      if (ok) break;
      wrong++;
      beep(this, [330, 262], 0.15, 'sine', 0.08);
      const i = d.options.indexOf(current);
      this.tweens.add({ targets: views[i], x: views[i]!.x + 12, yoyo: true, repeat: 3, duration: 50 });
      if (wrong === 1) {
        // 1st: say it again — the question and its answer
        run.event('hint', { taskId, step: 1, kind: 'pair' });
        if (!(await this.talk(phrase('strelka.radio.again')))) return undefined;
        if (!(await this.playTalk(d, d.mode === 'reply' ? 0 : d.key[0], d.mode === 'reply' ? upTo : d.key[1]))) return undefined;
      } else if (wrong === 2) {
        // 2nd: the key pair once more, slowly, the other cards dim
        hinted = true;
        run.event('hint', { taskId, step: 2, kind: 'focus' });
        views.forEach((v, k) => k === i && v.setAlpha(0.45));
        if (!(await this.talk(phrase('strelka.radio.hint')))) return undefined;
        if (!(await this.playTalk(d, d.mode === 'reply' ? 0 : d.key[0], d.mode === 'reply' ? upTo : d.key[1]))) return undefined;
      } else {
        // 3rd: show the answer; the child taps it (not counted as known)
        shown = true;
        run.event('hint', { taskId, step: 3, kind: 'show' });
        const right = d.options.findIndex((o) => isRight(d, o));
        views.forEach((v, k) => k !== right && v.setAlpha(0.3));
        this.tweens.add({ targets: views[right], scale: 1.08, yoyo: true, repeat: -1, duration: 380 });
        if (!(await this.talk(phrase('strelka.radio.show')))) return undefined;
      }
      this.state = 'choose';
      const next = await new Promise<Option | undefined>((done) => {
        this.again = done;
        this.events.once('shutdown', () => done(undefined));
      });
      if (next === undefined) return undefined;
      current = next;
    }

    // right: the crew does what the guest asked
    const outcome = outcomeOf({ wrong, replays, hinted, shown });
    run.event('task.end', { taskId, status: 'solved', outcome, hints: (wrong >= 1 ? 1 : 0) + (hinted ? 1 : 0) + (shown ? 1 : 0), replays });
    const r = record(this.save, d.id, outcome, today());
    this.save = r.save;
    this.opened = this.opened || r.opened;
    this.store();
    bell(this);
    const view = views[d.options.indexOf(current)]!;
    this.tweens.killTweensOf(view);
    views.forEach((v) => v !== view && v.setAlpha(0.25));
    this.tweens.add({ targets: view, x: 760, y: 300, scale: 0.8, duration: 500, ease: 'Sine.easeInOut' });
    confirm?.destroy();
    if (d.mode === 'reply') {
      // the chosen line, then the rest of the talk
      if (!(await this.playTalk(d, d.slot!, d.lines.length - 1))) return undefined;
    }
    if (!(await this.talk(phrase(`strelka.radio.good.${Math.floor(this.rng() * 3)}` as PhraseId)))) return undefined;
    await this.wait(300);
    return outcome === 'independent' || outcome === 'replayed';
  }

  /** Called with each tap while waiting for an answer. */
  private again?: (o: Option) => void;

  private question(d: Dialog): Utterance {
    if (d.mode === 'reply') return phrase('strelka.radio.q.reply');
    if (d.skill === 'speaker') return phrase(typeof d.answer === 'number' ? 'strelka.radio.q.speaker.age' : 'strelka.radio.q.speaker.likes');
    return phrase(`strelka.radio.q.${d.skill}` as PhraseId);
  }

  /** «Ещё один вызов» or home: the child may stop after any round (plan E01). */
  private more() {
    this.clear();
    this.title('Ещё один вызов?');
    void this.talk(phrase('strelka.radio.more'));
    this.keep(button(this, 620, 420, 'Ещё вызов', () => void this.round(false), { w: 300, h: 96, color: 0x2a9d8f }));
    this.keep(button(this, 940, 420, 'Хватит', () => {
      void this.talk(phrase('strelka.radio.end')).then(() => this.sys.isActive() && goHome(this));
    }, { w: 260, h: 96, color: 0x6c757d }));
  }
}
