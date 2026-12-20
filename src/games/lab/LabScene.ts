import Phaser from 'phaser';
import { startRun, type Run } from '../../core/analytics';
import { voice } from '../../core/audio';
import { english, phrase, type PhraseId, type Utterance } from '../../core/phrases';
import { button, FONT, H, W } from '../../scenes/ui';
import { beep, bell } from '../common/beep';
import { goHome } from '../common/home';
import { mulberry32, type Rng } from '../common/rng';
import { KINDS, LAB_WORD, LABS } from './content';
import { GAME_ID, planRound, readSave, record, SAVE_KEY, type Experiment, type LabSave } from './logic';
import { answerOf, mirror, variant, type Kind, gearSpeed, gearTurn, hydraulic, kindOf, moment, pulley, rampDist, rampTime, simulate, type Lab, type Side, type Turn } from './models';

const HUD = 40;
const PANEL = [540, 1000] as const;
const TOP = 150;
const BOTTOM = 560;
const RUN_MS = 2600;
const WOOD = 0xb5651d;
const INK = 0x2b2d42;

/** Single-panel experiments: one machine, two answers under it. */
const single = (l: Lab) => l.model === 'gears';

/**
 * «Опыты Болтика» (plan v1, P01–P07): two setups side by side, the child
 * guesses which one does the job, presses «Пуск» and sees both run as the
 * model computes them; Bolt says why in one line, then the same idea with new
 * numbers. Physics: models.ts (pure); this file only draws it over time.
 */
export class LabScene extends Phaser.Scene {
  private rng!: Rng;
  private save!: LabSave;
  private run?: Run;
  private token = 0;
  private g!: Phaser.GameObjects.Graphics;
  private texts = new Map<string, Phaser.GameObjects.Text>();
  private layer: Phaser.GameObjects.GameObject[] = [];
  private lab?: Lab;
  private picked?: Side;
  private shownResult = false;

  /** Started from a story (an expedition): one experiment of this kind, then back. */
  private only?: Kind;

  constructor() {
    super('Lab');
  }

  init(data?: { only?: Kind }) {
    this.only = data?.only && KINDS.includes(data.only) ? data.only : undefined;
  }

  create() {
    this.rng = mulberry32(Date.now() & 0xffffffff);
    try {
      this.save = readSave(localStorage.getItem(SAVE_KEY));
    } catch {
      this.save = readSave(null);
    }
    this.texts = new Map();
    this.layer = [];
    this.drawRoom();
    this.g = this.add.graphics().setDepth(5);
    button(this, 1190, 40, 'Домой', () => this.leave(), { w: 160, h: 64, color: 0x6c757d }).setDepth(HUD);
    this.events.once('shutdown', () => {
      this.token++;
      voice.stop();
      this.run?.end({ completed: false, reason: 'page_closed' });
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

  private drawRoom() {
    const g = this.add.graphics();
    g.fillStyle(0xe9d8a6).fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 80) g.fillStyle(0xdcc48a, 0.5).fillRect(x, 0, 4, H);
    g.fillStyle(0x6f4518).fillRect(0, BOTTOM + 30, W, H - BOTTOM - 30);
    g.fillStyle(0x8b5a2b).fillRect(0, BOTTOM + 24, W, 10);
    const bolt = this.add.image(140, 470, 'char-raccoon').setDisplaySize(200, 200);
    this.tweens.add({ targets: bolt, y: 462, yoyo: true, repeat: -1, duration: 1300, ease: 'Sine.easeInOut' });
  }

  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.layer.push(o);
    return o;
  }

  private clear() {
    this.layer.forEach((o) => o.destroy());
    this.layer = [];
    this.texts.forEach((t) => t.destroy());
    this.texts.clear();
    this.g.clear();
  }

  /** A label that is created once and moved on each frame. */
  private tx(key: string, x: number, y: number, s: string, size = 26, color = '#2b2d42') {
    let t = this.texts.get(key);
    if (!t) {
      t = this.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: 'bold', stroke: '#ffffff', strokeThickness: 5 }).setOrigin(0.5).setDepth(6);
      this.texts.set(key, t);
    }
    t.setPosition(x, y).setText(s);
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

  private title(text: string) {
    this.keep(this.add.rectangle(760, 56, 760, 70, 0xfff3d6).setStrokeStyle(5, 0x3d2b1f).setDepth(HUD - 1));
    this.keep(this.add.text(760, 56, text, { fontFamily: FONT, fontSize: '30px', color: '#3d2b1f' }).setOrigin(0.5).setDepth(HUD - 1));
  }

  // ---------- the round ----------

  private async round(first: boolean) {
    this.clear();
    if (first && !this.only && !(await this.talk(phrase('raccoon.lab.intro')))) return;
    const only = this.only;
    const card = only && LABS.find((l) => kindOf(l) === only);
    const plan: Experiment[] = card ? [{ kind: only, first: this.rng() < 0.5 ? card : mirror(card), transfer: variant(card, this.rng, `${card.id}t`) }] : planRound(this.save, this.rng);
    this.run = startRun(GAME_ID, { open: this.save.open, ...(only ? { story: only } : {}) });
    let right = 0;
    for (let i = 0; i < plan.length; i++) {
      const r = await this.experiment(plan[i]!, i);
      if (r === undefined) return;
      right += r;
    }
    this.run.end({ completed: true, reason: 'finished', score: right });
    this.run = undefined;
    if (only) {
      goHome(this);
      return;
    }
    this.more();
  }

  /** The task, then the same idea with new numbers. Returns right predictions (0–2), undefined = left. */
  private async experiment(e: Experiment, idx: number): Promise<number | undefined> {
    let right = 0;
    for (const [lab, transfer] of [[e.first, false], [e.transfer, true]] as const) {
      this.clear();
      this.title(`${this.only ? 'Механизм маяка' : `Опыт ${idx + 1} из 2`}${transfer ? ' · новая установка' : ''}`);
      if (transfer && !(await this.talk(phrase('raccoon.lab.transfer')))) return undefined;
      const ok = await this.task(lab, transfer);
      if (ok === undefined) return undefined;
      const r = record(this.save, e.kind, transfer, ok);
      this.save = r.save;
      this.store();
      if (ok) right++;
    }
    return right;
  }

  /** One prediction: pick, «Пуск», watch, why. true = guessed right. */
  private async task(lab: Lab, transfer: boolean): Promise<boolean | undefined> {
    const run = this.run!;
    this.lab = lab;
    this.picked = undefined;
    this.shownResult = false;
    const kind = kindOf(lab);
    const answer = answerOf(lab)!;
    run.ask(lab.id, { kind, transfer, conceptId: `mech.${kind}` });
    this.draw(0);
    const hits = this.hitAreas(lab);
    let go: Phaser.GameObjects.Container | undefined;
    if (!(await this.talk(phrase(`raccoon.lab.${kind}.q` as PhraseId)))) return undefined;
    const t0 = Date.now();
    run.event('task.ready', { item: lab.id });
    void this.talk(phrase('raccoon.lab.pick'));
    // pick (can change it until «Пуск»), then «Пуск»
    const chosen = await new Promise<Side | undefined>((done) => {
      hits.forEach((h, i) => {
        const zone = this.keep(this.add.zone(h.x, h.y, h.w, h.h).setInteractive({ useHandCursor: true }).setDepth(7));
        zone.on('pointerup', () => {
          if (this.shownResult) return;
          this.picked = i as Side;
          beep(this, [660], 0.06);
          this.draw(0);
          if (!go) {
            go = this.keep(button(this, 760, 650, 'Пуск', () => this.picked !== undefined && done(this.picked), { w: 260, h: 84, color: 0x2a9d8f }).setDepth(HUD));
            this.tweens.add({ targets: go, scale: 1.06, yoyo: true, repeat: -1, duration: 420 });
          }
        });
      });
      this.events.once('shutdown', () => done(undefined));
    });
    if (chosen === undefined) return undefined;
    go?.destroy();
    const ok = chosen === answer;
    run.answer({ item: lab.id, correct: ok, chosen: String(chosen), ms: Date.now() - t0, skill: kind, transfer });
    // both machines run as the model says
    voice.stop();
    beep(this, [392, 523], 0.1);
    await new Promise<void>((done) => {
      const c = { t: 0 };
      this.tweens.add({ targets: c, t: 1, duration: RUN_MS, ease: 'Linear', onUpdate: () => this.draw(c.t), onComplete: () => done() });
    });
    if (!this.sys.isActive()) return undefined;
    this.shownResult = true;
    this.draw(1);
    run.event('lab.run', { item: lab.id, goalMet: ok, model: lab.model });
    if (ok) bell(this);
    const word = LAB_WORD[lab.model];
    const said = await this.talk(phrase(ok ? 'raccoon.lab.right' : 'raccoon.lab.wrong'), phrase(`raccoon.lab.${kind}.why` as PhraseId), phrase('raccoon.lab.word'), english(word));
    if (!said) return undefined;
    this.tx('word', 760, 610, word, 44, '#1d3557');
    await new Promise((r) => this.time.delayedCall(900, r));
    return ok;
  }

  private more() {
    this.clear();
    this.title('Мастерская Болтика');
    void this.talk(phrase('raccoon.lab.more'));
    this.keep(button(this, 620, 380, 'Ещё опыт', () => void this.round(false), { w: 300, h: 96, color: 0x2a9d8f }));
    this.keep(button(this, 940, 380, 'Хватит', () => {
      void this.talk(phrase('raccoon.lab.end')).then(() => this.sys.isActive() && goHome(this));
    }, { w: 260, h: 96, color: 0x6c757d }));
  }

  // ---------- drawing ----------

  private hitAreas(l: Lab): { x: number; y: number; w: number; h: number }[] {
    if (l.model === 'gears' && l.kind === 'speed') {
      const p = this.gearLayout(l.teeth);
      return p.map((q) => ({ x: q.x, y: q.y, w: q.r * 2 + 20, h: q.r * 2 + 20 }));
    }
    if (single(l)) return [{ x: 620, y: 500, w: 200, h: 110 }, { x: 900, y: 500, w: 200, h: 110 }];
    return PANEL.map((x) => ({ x, y: (TOP + BOTTOM) / 2, w: 420, h: BOTTOM - TOP }));
  }

  private frame(i: Side, x: number, y: number, w: number, h: number) {
    const g = this.g;
    const l = this.lab!;
    const res = this.shownResult ? simulate(l).ok[i] : undefined;
    const color = res === true ? 0x38b000 : res === false ? 0xe76f51 : this.picked === i ? 0xffd166 : 0x8d6e63;
    g.fillStyle(0xffffff, 0.55).fillRoundedRect(x - w / 2, y - h / 2, w, h, 18);
    g.lineStyle(this.picked === i ? 8 : 4, color).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 18);
  }

  private draw(t: number) {
    const l = this.lab!;
    this.g.clear();
    if (single(l)) {
      this.drawGears(l as Extract<Lab, { model: 'gears' }>, t);
      return;
    }
    ([0, 1] as Side[]).forEach((i) => {
      const cx = PANEL[i];
      this.frame(i, cx, (TOP + BOTTOM) / 2, 420, BOTTOM - TOP);
      if (l.model === 'incline') this.drawIncline(l, i, cx, t);
      else if (l.model === 'lever') this.drawLever(l, i, cx, t);
      else if (l.model === 'pulley') this.drawPulley(l, i, cx, t);
      else if (l.model === 'hydraulic') this.drawHydraulic(l, i, cx, t);
    });
  }

  private drawIncline(l: Extract<Lab, { model: 'incline' }>, i: Side, cx: number, t: number) {
    const g = this.g;
    const Lpx = 330;
    const base = BOTTOM - 30;
    const all = [...l.angles, ...(l.kind === 'height' ? [l.opponent] : [])];
    const T = Math.max(...all.map((a) => rampTime(l.length, a))) * 1.05;
    const ramp = (deg: number, color: number, alpha: number, cart: number, key: string) => {
      const r = (deg * Math.PI) / 180;
      const dx = Lpx * Math.cos(r);
      const dy = Lpx * Math.sin(r);
      const x0 = cx - dx / 2;
      g.fillStyle(color, alpha).fillTriangle(x0, base - dy, x0, base, x0 + dx, base);
      g.lineStyle(4, INK, alpha).lineBetween(x0, base - dy, x0 + dx, base);
      const s = (rampDist(l.length, deg, T * t) / l.length) * Lpx;
      const px = x0 + s * Math.cos(r);
      const py = base - dy + s * Math.sin(r);
      // the cart sits on the slope
      const nx = Math.sin(r) * 18;
      const ny = -Math.cos(r) * 18;
      g.fillStyle(cart, 1).fillCircle(px + nx, py + ny, 16);
      g.fillStyle(INK).fillCircle(px + nx * 0.2 + 8 * Math.cos(r), py + ny * 0.2 + 8 * Math.sin(r), 5);
      this.tx(key, x0 - 6, base - dy - 22, `${deg}°`, 20, '#6c757d');
      return x0 + dx;
    };
    if (l.kind === 'height') ramp(l.opponent, 0xadb5bd, 0.45, 0x6c757d, `opp${i}`);
    const end = ramp(l.angles[i], WOOD, 0.9, i === 0 ? 0xe63946 : 0x4361ee, `deg${i}`);
    // the flag at the end
    g.lineStyle(4, INK).lineBetween(end + 10, base, end + 10, base - 70);
    g.fillStyle(0xe63946).fillTriangle(end + 10, base - 70, end + 44, base - 58, end + 10, base - 46);
  }

  private drawLever(l: Extract<Lab, { model: 'lever' }>, i: Side, cx: number, t: number) {
    const g = this.g;
    const unit = 44;
    const fy = BOTTOM - 110;
    const need = moment(l.load, l.loadArm);
    const m = moment(l.effort, l.arms[i]);
    // + = the right side goes down
    const target = l.kind === 'balance' ? Math.sign(m - need) * 0.22 : m > need ? 0.26 : -0.08;
    const ang = target * Math.min(1, t * 1.6) + (l.kind === 'balance' && m === need && t > 0 && t < 1 ? Math.sin(t * 25) * 0.03 * (1 - t) : 0);
    g.fillStyle(0x6c757d).fillTriangle(cx, fy, cx - 34, fy + 70, cx + 34, fy + 70);
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const at = (d: number) => ({ x: cx + d * unit * cos, y: fy - 8 + d * unit * sin });
    const a = at(-4.4);
    const b = at(4.4);
    g.lineStyle(16, WOOD).lineBetween(a.x, a.y, b.x, b.y);
    for (let k = -4; k <= 4; k++) {
      if (!k) continue;
      const p = at(k);
      g.fillStyle(0xffffff).fillCircle(p.x, p.y, 4);
    }
    const box = (d: number, w: number, color: number, key: string) => {
      const p = at(d);
      const s = 22 + w * 7;
      g.fillStyle(color).fillRect(p.x - s / 2, p.y - 8 - s, s, s);
      g.lineStyle(3, INK).strokeRect(p.x - s / 2, p.y - 8 - s, s, s);
      this.tx(key, p.x, p.y - 8 - s / 2, String(w), 22, '#ffffff');
    };
    box(-l.loadArm, l.load, 0x6c757d, `load${i}`);
    if (l.kind === 'balance') box(l.arms[i], l.effort, 0xe9c46a, `eff${i}`);
    else {
      // a hand pressing down with force `effort`
      const p = at(l.arms[i]);
      g.fillStyle(0xf4a261).fillCircle(p.x, p.y - 40, 20);
      g.lineStyle(6, 0xe63946).lineBetween(p.x, p.y - 96, p.x, p.y - 62);
      g.fillStyle(0xe63946).fillTriangle(p.x - 12, p.y - 66, p.x + 12, p.y - 66, p.x, p.y - 52);
      this.tx(`eff${i}`, p.x + 30, p.y - 90, String(l.effort), 24, '#e63946');
    }
  }

  private drawPulley(l: Extract<Lab, { model: 'pulley' }>, i: Side, cx: number, t: number) {
    const g = this.g;
    const n = l.strands[i];
    const pull = l.kind === 'travel' ? l.pull : 4;
    const r = pulley(n, l.effort, l.weight, pull);
    const unit = 22;
    const beamY = TOP + 40;
    g.fillStyle(WOOD).fillRect(cx - 170, beamY - 14, 340, 18);
    const wheelX = cx + 30;
    const wheelY = beamY + 34;
    const handDrop = (r.lifts ? pull : 0.4 * Math.sin(t * Math.PI * 6)) * unit * t;
    const lift = r.height * unit * t;
    const boxY = BOTTOM - 90 - lift;
    const shake = !r.lifts && t > 0 && t < 1 ? Math.sin(t * 60) * 3 : 0;
    g.lineStyle(4, 0x6c757d).lineBetween(wheelX, beamY, wheelX, wheelY);
    g.fillStyle(0xadb5bd).fillCircle(wheelX, wheelY, 22).fillStyle(INK).fillCircle(wheelX, wheelY, 5);
    g.lineStyle(4, 0x7f5539);
    const handY = wheelY + 150 + handDrop;
    g.lineBetween(wheelX + 22, wheelY, wheelX + 22, handY);
    if (n === 1) {
      g.lineBetween(wheelX - 22, wheelY, wheelX - 22, boxY - 40);
      this.drawBox(wheelX - 22 + shake, boxY, l.weight, `w${i}`);
    } else {
      const mx = wheelX - 70;
      const my = boxY - 50;
      g.lineBetween(wheelX - 22, wheelY, mx + 18, my);
      g.lineBetween(mx - 18, my, mx - 18, beamY);
      g.fillStyle(0xadb5bd).fillCircle(mx, my, 18).fillStyle(INK).fillCircle(mx, my, 4);
      g.lineStyle(4, 0x6c757d).lineBetween(mx, my, mx, my + 10);
      this.drawBox(mx + shake, boxY, l.weight, `w${i}`);
    }
    g.fillStyle(0xf4a261).fillCircle(wheelX + 22, handY + 14, 16);
    this.tx(`f${i}`, wheelX + 62, handY + 14, String(l.effort), 24, '#e63946');
    this.tx(`n${i}`, cx - 150, beamY + 30, n === 2 ? '2 ветки' : '1 ветка', 20, '#6c757d');
  }

  private drawBox(x: number, y: number, w: number, key: string) {
    const s = 40 + w * 5;
    this.g.fillStyle(0x6c757d).fillRect(x - s / 2, y - 40, s, s * 0.8);
    this.g.lineStyle(3, INK).strokeRect(x - s / 2, y - 40, s, s * 0.8);
    this.tx(key, x, y - 40 + s * 0.4, String(w), 22, '#ffffff');
  }

  private drawHydraulic(l: Extract<Lab, { model: 'hydraulic' }>, i: Side, cx: number, t: number) {
    const g = this.g;
    const r = hydraulic(l.areaIn, l.areaOut[i], l.stroke, l.forceIn, l.weight);
    const unitW = 34;
    const unitH = 22;
    const floor = BOTTOM - 40;
    const level0 = floor - 170;
    const inW = l.areaIn * unitW;
    const outW = l.areaOut[i] * unitW;
    const inX = cx - 120;
    const outX = cx + 60;
    const down = r.inTravel * unitH * t;
    const up = r.height * unitH * t;
    const shake = !r.lifts && t > 0 && t < 1 ? Math.sin(t * 60) * 2 : 0;
    // pipe and liquid
    g.fillStyle(0x4cc9f0, 0.8).fillRect(inX, floor - 24, outX - inX, 24);
    g.fillStyle(0x4cc9f0, 0.8).fillRect(inX - inW / 2, level0 + down, inW, floor - level0 - down);
    g.fillStyle(0x4cc9f0, 0.8).fillRect(outX - outW / 2, level0 - up, outW, floor - level0 + up);
    // glass
    g.lineStyle(4, INK);
    g.strokeRect(inX - inW / 2, level0 - 120, inW, floor - level0 + 120);
    g.strokeRect(outX - outW / 2, level0 - 150, outW, floor - level0 + 150);
    // divisions on the output
    for (let k = 1; k <= 6; k++) g.lineStyle(2, INK, 0.5).lineBetween(outX + outW / 2, level0 - k * unitH, outX + outW / 2 + 12, level0 - k * unitH);
    if (l.target) g.lineStyle(4, 0xe63946).lineBetween(outX - outW / 2 - 16, level0 - l.target * unitH - 34, outX + outW / 2 + 16, level0 - l.target * unitH - 34);
    // pistons
    g.fillStyle(0x495057).fillRect(inX - inW / 2, level0 + down - 12, inW, 12);
    g.fillStyle(0x495057).fillRect(outX - outW / 2, level0 - up - 12, outW, 12);
    // the push on the input, the load on the output
    g.lineStyle(6, 0xe63946).lineBetween(inX, level0 + down - 70, inX, level0 + down - 26);
    g.fillStyle(0xe63946).fillTriangle(inX - 12, level0 + down - 30, inX + 12, level0 + down - 30, inX, level0 + down - 14);
    this.tx(`f${i}`, inX - 34, level0 + down - 60, String(l.forceIn), 24, '#e63946');
    const s = 34;
    g.fillStyle(0x6c757d).fillRect(outX - s / 2 + shake, level0 - up - 12 - s, s, s);
    this.tx(`w${i}`, outX + shake, level0 - up - 12 - s / 2, String(l.weight), 20, '#ffffff');
  }

  private gearLayout(teeth: readonly number[]) {
    const k = Math.min(6.5, 860 / (2 * teeth.reduce((a, z) => a + z, 0)), 135 / Math.max(...teeth));
    const rs = teeth.map((z) => z * k);
    const total = rs.reduce((a, r) => a + 2 * r, 0);
    let x = 760 - total / 2;
    return rs.map((r) => {
      const p = { x: x + r, y: 290, r };
      x += 2 * r;
      return p;
    });
  }

  private drawGears(l: Extract<Lab, { model: 'gears' }>, t: number) {
    const g = this.g;
    const pos = this.gearLayout(l.teeth);
    const turns = 1.5 * t;
    const dir = l.input === 'cw' ? 1 : -1;
    pos.forEach((p, i) => {
      const speed = gearSpeed(l.teeth, i);
      const ang = dir * speed * turns * Math.PI * 2;
      const z = l.teeth[i]!;
      const pickable = l.kind === 'speed';
      const res = this.shownResult && pickable ? simulate(l).ok[i as Side] : undefined;
      g.fillStyle([0xe9c46a, 0x90be6d, 0x4cc9f0, 0xf4a261][i % 4]!).fillCircle(p.x, p.y, p.r - 6);
      for (let k = 0; k < z; k++) {
        const a = ang + (k / z) * Math.PI * 2 + (i % 2 ? Math.PI / z : 0);
        g.lineStyle(Math.min(16, ((2 * Math.PI * p.r) / z) * 0.5), INK).lineBetween(p.x + Math.cos(a) * (p.r - 10), p.y + Math.sin(a) * (p.r - 10), p.x + Math.cos(a) * (p.r + 6), p.y + Math.sin(a) * (p.r + 6));
      }
      g.fillStyle(INK).fillCircle(p.x, p.y, 8);
      // a mark to see the turning
      g.fillStyle(0xe63946).fillCircle(p.x + Math.cos(ang - Math.PI / 2) * (p.r - 22), p.y + Math.sin(ang - Math.PI / 2) * (p.r - 22), 9);
      if (pickable) {
        const color = res === true ? 0x38b000 : res === false ? 0xe76f51 : this.picked === i ? 0xffd166 : undefined;
        if (color !== undefined) g.lineStyle(7, color).strokeCircle(p.x, p.y, p.r + 12);
      }
    });
    // the input: an arrow on the first gear
    this.arrow(pos[0]!.x, pos[0]!.y, pos[0]!.r + 26, l.input, 0x2a9d8f);
    if (l.kind !== 'speed') {
      ([0, 1] as Side[]).forEach((i) => {
        const x = i === 0 ? 620 : 900;
        const res = this.shownResult ? simulate(l).ok[i] : undefined;
        const color = res === true ? 0x38b000 : res === false ? 0xe76f51 : this.picked === i ? 0xffd166 : 0x8d6e63;
        g.fillStyle(0xffffff, 0.8).fillRoundedRect(x - 100, 445, 200, 110, 16);
        g.lineStyle(this.picked === i ? 8 : 4, color).strokeRoundedRect(x - 100, 445, 200, 110, 16);
        this.arrow(x, 500, 34, l.choices[i], 0xe63946);
      });
      const last = pos[pos.length - 1]!;
      if (!this.shownResult) this.tx('q', last.x, last.y, '?', 56, '#1d3557');
      else this.texts.get('q')?.setVisible(false);
      void gearTurn;
    }
  }

  /** A round arrow: cw = clockwise. */
  private arrow(x: number, y: number, r: number, turn: Turn, color: number) {
    const g = this.g;
    const a0 = -Math.PI * 0.85;
    const a1 = -Math.PI * 0.15;
    g.lineStyle(7, color).beginPath().arc(x, y, r, a0, a1, false).strokePath();
    const end = turn === 'cw' ? a1 : a0;
    const tip = { x: x + Math.cos(end) * r, y: y + Math.sin(end) * r };
    const d = turn === 'cw' ? 1 : -1;
    const tx = -Math.sin(end) * d;
    const ty = Math.cos(end) * d;
    g.fillStyle(color).fillTriangle(tip.x + tx * 14, tip.y + ty * 14, tip.x - ty * 10, tip.y + tx * 10, tip.x + ty * 10, tip.y - tx * 10);
  }
}
