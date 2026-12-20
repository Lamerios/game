import Phaser from 'phaser';
import { analytics, startRun, type Run } from '../../core/analytics';
import { voice } from '../../core/audio';
import { english, phrase, type PhraseId, type Utterance } from '../../core/phrases';
import { addBonus, parseShop, SHOP_KEY } from '../../core/shop';
import { button, FONT, H, W } from '../../scenes/ui';
import { beep, bell } from '../common/beep';
import { goHome, RETURN_TO } from '../common/home';
import { mulberry32, type Rng } from '../common/rng';
import { BOX_COLORS, clipId, lighthouseTalk, type BoxColor } from '../radio/content';
import { advance, GAME_ID, grant, nodeOf, onRunEnd, readSave, replay, SAVE_KEY, startGame, type ExpeditionSave, type Road } from './logic';

const BOX_TINT: Record<BoxColor, number> = { red: 0xff6b6b, blue: 0x5aa9ff, green: 0x6bd968 };

function load(): ExpeditionSave {
  try {
    return readSave(localStorage.getItem(SAVE_KEY));
  } catch {
    return readSave(null);
  }
}
function store(s: ExpeditionSave) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    /* private mode */
  }
}

// A game started from the story moves it on when a run of it is finished — even
// while this scene is stopped (the race or the lab is on screen then).
analytics.onEvent((e) => {
  if (e.type !== 'run.end') return;
  const s = load();
  if (!s.pending) return;
  const next = onRunEnd(s, e.game, e.data?.completed === true, e.ts);
  if (next !== s) store(next);
});

/**
 * «Маяк погас» (plan v1, W01–W02): the first expedition. A radio call in
 * English (which box?), the road by race or by plane, Bolt's gears for the
 * lamp, and a lit lighthouse at night. Every node is a checkpoint: the child
 * can stop after any of them and come back to the same place; the prize is
 * given once.
 */
export class ExpeditionScene extends Phaser.Scene {
  private rng!: Rng;
  private save!: ExpeditionSave;
  private run?: Run;
  private token = 0;
  private layer: Phaser.GameObjects.GameObject[] = [];
  private bg?: Phaser.GameObjects.Graphics;

  constructor() {
    super('Expedition');
  }

  preload() {
    const base = `${import.meta.env.BASE_URL}snake/`;
    for (const id of ['box', 'car', 'plane', 'radio']) if (!this.textures.exists(`snake-${id}`)) this.load.image(`snake-${id}`, `${base}${id}.webp`);
  }

  create(data?: { returning?: boolean }) {
    this.rng = mulberry32(Date.now() & 0xffffffff);
    this.save = load();
    this.layer = [];
    this.bg = this.add.graphics();
    this.add.image(130, 560, 'char-rumb').setDisplaySize(190, 190).setDepth(3);
    button(this, 1190, 40, 'Домой', () => this.leave(), { w: 160, h: 64, color: 0x6c757d }).setDepth(40);
    this.events.once('shutdown', () => {
      this.token++;
      voice.stop();
      this.run?.end({ completed: false, reason: 'page_closed' });
    });
    this.run = startRun(GAME_ID, { story: 'lighthouse', node: this.save.node });
    this.time.delayedCall(0, () => void this.go(data?.returning === true));
  }

  private leave() {
    this.token++;
    voice.stop();
    this.run?.end({ completed: false, reason: 'home', node: this.save.node });
    this.run = undefined;
    this.registry.remove(RETURN_TO);
    goHome(this);
  }

  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.layer.push(o);
    return o;
  }

  private clear() {
    this.layer.forEach((o) => o.destroy());
    this.layer = [];
  }

  private set(s: ExpeditionSave) {
    this.save = s;
    store(s);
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

  private ru(id: string) {
    return phrase(`rumb.light.${id}` as PhraseId);
  }

  private title(text: string) {
    this.keep(this.add.rectangle(740, 56, 760, 70, 0xfff3d6).setStrokeStyle(5, 0x3d2b1f).setDepth(30));
    this.keep(this.add.text(740, 56, text, { fontFamily: FONT, fontSize: '30px', color: '#3d2b1f' }).setOrigin(0.5).setDepth(30));
  }

  /** The bay with the lighthouse; `lit` = the lamp shines, night falls. */
  private scenery(lit: boolean, night: boolean) {
    const g = this.bg!;
    g.clear();
    g.fillGradientStyle(night ? 0x0b132b : 0x8ecae6, night ? 0x0b132b : 0x8ecae6, night ? 0x1c2541 : 0xcaf0f8, night ? 0x1c2541 : 0xcaf0f8).fillRect(0, 0, W, H);
    if (night) for (let i = 0; i < 40; i++) g.fillStyle(0xffffff, 0.7).fillCircle((i * 197) % W, (i * 89) % 300, 2);
    g.fillStyle(night ? 0x14213d : 0x219ebc).fillRect(0, 470, W, H - 470);
    g.fillStyle(0x6c757d).fillEllipse(1080, 490, 300, 70);
    // the tower
    g.fillStyle(0xffffff).fillTriangle(1040, 470, 1120, 470, 1095, 230).fillTriangle(1040, 470, 1065, 230, 1095, 230);
    g.fillStyle(0xe63946).fillRect(1055, 300, 50, 30).fillRect(1048, 390, 64, 30);
    g.fillStyle(0x2b2d42).fillRect(1060, 200, 40, 34);
    g.fillStyle(lit ? 0xffd166 : 0x495057).fillRect(1066, 206, 28, 24);
    g.fillStyle(0xe63946).fillTriangle(1054, 202, 1106, 202, 1080, 176);
    if (lit) {
      g.fillStyle(0xffe066, 0.5).fillTriangle(1080, 218, 560, 120, 560, 330);
      g.fillStyle(0xffe066, 0.35).fillTriangle(1080, 218, 1280, 160, 1280, 280);
    }
  }

  // ---------- the story ----------

  private async go(returning: boolean) {
    this.clear();
    const node = nodeOf(this.save);
    this.scenery(node === 'lit' || node === undefined, node === 'lit' || node === undefined || node === 'call');
    if (node === undefined) return this.finished();
    if (returning && this.save.pending) {
      // came back from a game of the story without finishing it
      this.title('Маяк погас');
      const again = this.save.pending.game === 'lab' ? 'lab.again' : 'road.again';
      if (!(await this.talk(this.ru(again)))) return;
      return this.retry();
    }
    if (returning && !(await this.talk(this.ru('resume')))) return;
    if (node === 'call') return this.call();
    if (node === 'road') return this.road();
    if (node === 'gears') return this.gears();
    return this.lit();
  }

  private retry() {
    const pending = this.save.pending!;
    this.keep(button(this, 560, 380, 'Ещё раз', () => {
      if (pending.game === 'lab') return this.startLab();
      this.startRoad(pending.game as Road);
    }, { w: 280, h: 90, color: 0x2a9d8f }));
    if (pending.game !== 'lab') {
      this.keep(button(this, 880, 380, 'Другой путь', () => {
        this.set({ ...this.save, pending: undefined });
        void this.go(false);
      }, { w: 300, h: 90, color: 0x1d3557 }));
    }
  }

  /** Node 1: the keeper on the radio says which box (English, by colour). */
  private async call() {
    this.title('Маяк погас');
    if (this.save.node === 0 && !(await this.talk(this.ru('intro')))) return;
    this.keep(this.add.image(560, 200, 'snake-radio').setDisplaySize(150, 150));
    if (!(await this.talk(this.ru('call')))) return;
    const lines = lighthouseTalk(this.save.box);
    const playTalk = async () => {
      for (const l of lines.slice(0, 2)) {
        if (!(await this.talk(english(clipId(l.who, l.text))))) return false;
        await new Promise((r) => this.time.delayedCall(450, r));
      }
      return true;
    };
    if (!(await playTalk())) return;
    this.run?.ask('lighthouse.box', { conceptId: 'en.colors', taskId: `${this.run.id}.box` });
    let wrong = 0;
    const order = [...BOX_COLORS].sort(() => this.rng() - 0.5);
    await new Promise<void>((done) => {
      order.forEach((c, i) => {
        const x = 420 + i * 220;
        const img = this.keep(this.add.image(x, 400, 'snake-box').setDisplaySize(160, 160).setTint(BOX_TINT[c]).setInteractive({ useHandCursor: true }));
        img.on('pointerup', () => {
          const ok = c === this.save.box;
          this.run?.answer({ item: 'lighthouse.box', correct: ok, chosen: c, firstTry: ok && wrong === 0 });
          if (!ok) {
            wrong++;
            beep(this, [330, 262], 0.15, 'sine', 0.08);
            this.tweens.add({ targets: img, x: x + 10, yoyo: true, repeat: 3, duration: 50 });
            void this.talk(this.ru('box.again')).then((ok2) => ok2 && playTalk());
            return;
          }
          bell(this);
          this.tweens.add({ targets: img, y: 360, scale: img.scale * 1.15, duration: 300, yoyo: true });
          done();
        });
      });
    });
    const confirm = lines[2]!;
    if (!(await this.talk(english(clipId(confirm.who, confirm.text)), this.ru('box.ok')))) return;
    this.set(advance(this.save));
    void this.go(false);
  }

  /** Node 2: by car through the forest or by plane over the sea. */
  private async road() {
    this.title('Доставка ящика');
    const pick = (x: number, key: string, label: string, road: Road) => {
      const c = this.keep(this.add.container(x, 360, [
        this.add.rectangle(0, 0, 280, 260, 0xfffaf0).setStrokeStyle(6, 0x3d2b1f),
        this.add.image(0, -20, key).setDisplaySize(180, 180),
        this.add.text(0, 100, label, { fontFamily: FONT, fontSize: '28px', color: '#3d2b1f' }).setOrigin(0.5),
      ]).setSize(280, 260).setInteractive({ useHandCursor: true }));
      c.on('pointerup', () => this.startRoad(road));
    };
    pick(560, 'snake-car', 'Через лес', 'race');
    pick(900, 'snake-plane', 'Над морем', 'flight');
    await this.talk(this.ru('road'));
  }

  private startRoad(road: Road) {
    void (async () => {
      this.set(startGame({ ...this.save, road }, road, Date.now()));
      this.run?.event('expedition.choose', { node: 'road', choice: road });
      await this.talk(this.ru(road === 'race' ? 'go.race' : 'go.flight'));
      this.registry.set(RETURN_TO, 'Expedition');
      this.run?.end({ completed: false, reason: 'story_game', node: this.save.node });
      this.run = undefined;
      this.scene.start(road === 'race' ? 'Race' : 'Flight');
    })();
  }

  /** Node 3: Bolt's gears (the lab, one experiment of gear directions). */
  private async gears() {
    this.title('Механизм маяка');
    if (!(await this.talk(this.ru('back'), this.ru('lab')))) return;
    this.startLab();
  }

  private startLab() {
    this.set(startGame(this.save, 'lab', Date.now()));
    this.registry.set(RETURN_TO, 'Expedition');
    this.run?.end({ completed: false, reason: 'story_game', node: this.save.node });
    this.run = undefined;
    this.scene.start('Lab', { only: 'gears.direction' });
  }

  /** Node 4: night, the lamp shines, a ship answers; the prize once. */
  private async lit() {
    this.scenery(true, true);
    this.title('Маяк горит!');
    const ship = this.keep(this.add.image(300, 470, 'yacht-side').setDisplaySize(200, 150));
    this.tweens.add({ targets: ship, x: 460, duration: 3000, ease: 'Sine.easeInOut' });
    const flash = this.keep(this.add.circle(470, 420, 14, 0xffd166).setAlpha(0));
    this.tweens.add({ targets: flash, alpha: 1, yoyo: true, repeat: 3, duration: 300, delay: 2600 });
    if (!(await this.talk(this.ru('lit')))) return;
    const g = grant(this.save);
    let s = g.save;
    if (g.stars) {
      try {
        const shop = parseShop(JSON.parse(localStorage.getItem(SHOP_KEY) ?? 'null'));
        localStorage.setItem(SHOP_KEY, JSON.stringify(addBonus(shop, g.stars)));
      } catch {
        /* no shop save: nothing to add to */
      }
      this.run?.event('reward.grant', { grantId: 'lighthouse.lit', stars: g.stars });
      bell(this);
      if (!(await this.talk(this.ru('prize')))) return;
    }
    s = { ...advance(s), done: s.done + 1 };
    this.set(s);
    this.run?.end({ completed: true, reason: 'finished', node: s.node });
    this.run = undefined;
    this.finished();
  }

  /** The story is done: watch the ending again (no new prize) or play it from the start. */
  private finished() {
    this.scenery(true, true);
    this.title('Маяк горит!');
    void this.talk(this.ru('again'));
    this.keep(button(this, 560, 380, 'Финал', () => {
      this.clear();
      void this.lit();
    }, { w: 260, h: 90, color: 0x2a9d8f }));
    this.keep(button(this, 880, 380, 'Сначала', () => {
      this.set(replay(this.save, this.rng));
      this.run = startRun(GAME_ID, { story: 'lighthouse', node: 0 });
      void this.go(false);
    }, { w: 300, h: 90, color: 0x1d3557 }));
  }
}
