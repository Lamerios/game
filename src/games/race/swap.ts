import Phaser from 'phaser';
import { track } from '../../core/analytics';
import { voice } from '../../core/audio';
import { dayKey } from '../../core/daily';
import { english, phrase, type PhraseId } from '../../core/phrases';
import { loadShop, options, saveShop, swapLeft, swapMax, swapRate, swapStars, SWAP_DAILY, SWAP_MAX } from '../../core/shop';
import { button, FONT, H, W } from '../../scenes/ui';
import type { Host } from './garage';

const DEPTH = 80;
const say = (id: string, n?: number) => phrase(id as PhraseId, n === undefined ? {} : { n });

/**
 * The coin exchange in the garage (race coins) and the hangar (flight coins):
 * coins become stars for Plombir's shop.
 *
 * Today one star costs RATE coins (2–5, another rate in the other place). The
 * child picks how many stars, then taps each bag: RATE coins drop in and the
 * running total is said in English (four, eight, twelve…). Then "how many coins
 * in all?" with three answers, and the sum is written as multiplication:
 * «3 раза по 4 = 12», «3 × 4 = 12». A wrong answer: the bags light up one by one
 * with the count by RATE, then the right answer is shown.
 */
export function runSwap(host: Host, air: boolean): Promise<void> {
  const sc = host.scene;
  const place = air ? 'hangar' : 'garage';
  const game = air ? 'flight' : 'race';
  const day = dayKey(Date.now());
  const rate = swapRate(day, place);
  const objs: Phaser.GameObjects.GameObject[] = [];
  const k = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    objs.push(o);
    (o as unknown as Phaser.GameObjects.Components.Depth).setDepth?.(DEPTH);
    return o;
  };
  let stage: Phaser.GameObjects.GameObject[] = [];
  const st = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    stage.push(k(o));
    return o;
  };
  const clearStage = () => {
    stage.forEach((o) => o.destroy());
    stage = [];
  };
  let closed = false;

  return new Promise<void>((done) => {
    const close = () => {
      if (closed) return;
      closed = true;
      objs.forEach((o) => o.destroy());
      done();
    };

    // a full-screen board over the garage: catches every tap below
    k(sc.add.rectangle(W / 2, H / 2, W, H, 0x0b132b, 1).setInteractive());
    k(sc.add.text(W / 2, 44, 'Обменник', { fontFamily: FONT, fontSize: '52px', color: '#ffd166', fontStyle: 'bold', stroke: '#14213d', strokeThickness: 10 }).setOrigin(0.5));
    k(button(sc, 1170, 46, 'Назад', close, { w: 170, h: 64, color: 0x6c757d }));
    k(sc.add.image(80, 64, 'char-raccoon').setDisplaySize(110, 110));

    // today's rate: ★ = ●●●● 4
    const rateBox = k(sc.add.container(W / 2, 140));
    rateBox.add(sc.add.rectangle(0, 0, 640, 92, 0xfffaf0).setStrokeStyle(5, 0xffd166));
    rateBox.add(sc.add.text(-300, 0, 'Курс дня:', { fontFamily: FONT, fontSize: '28px', color: '#6c757d' }).setOrigin(0, 0.5));
    rateBox.add(sc.add.star(-110, 0, 5, 14, 32, 0xffc300).setStrokeStyle(4, 0xb87700));
    rateBox.add(sc.add.text(-62, 0, '=', { fontFamily: FONT, fontSize: '48px', color: '#2b2d42', fontStyle: 'bold' }).setOrigin(0.5));
    for (let i = 0; i < rate; i++) rateBox.add(sc.add.image(-14 + i * 44, 0, 'race-coin').setDisplaySize(40, 40));
    rateBox.add(sc.add.text(-14 + rate * 44 + 10, 0, String(rate), { fontFamily: FONT, fontSize: '48px', color: '#2b2d42', fontStyle: 'bold' }).setOrigin(0, 0.5));
    rateBox.setDepth(DEPTH);

    const info = k(sc.add.text(W / 2, 214, '', { fontFamily: FONT, fontSize: '26px', color: '#ffffff' }).setOrigin(0.5));
    const sub = k(
      sc.add
        .text(W / 2, 690, '', { fontFamily: FONT, fontSize: '24px', color: '#ffffff', backgroundColor: '#14213dcc', padding: { x: 14, y: 6 }, align: 'center', wordWrap: { width: 1100 } })
        .setOrigin(0.5)
        .setVisible(false),
    );
    let token = 0;
    const talk = async (...u: ReturnType<typeof phrase>[]) => {
      const my = ++token;
      for (const x of u) {
        if (closed || my !== token) return false;
        sub.setText(x.show).setVisible(true);
        voice.say(x);
        await voice.idle(8000);
      }
      if (closed || my !== token) return false;
      sub.setVisible(false);
      return true;
    };
    const showInfo = () => {
      const left = swapLeft(loadShop(), day);
      info.setText(`Мои монеты: ${host.progress().coins}   ·   сегодня можно ещё ★ ${left} из ${SWAP_DAILY}`);
    };

    // ---- 1. how many stars ----
    const pick = (first: boolean) => {
      clearStage();
      showInfo();
      const coins = host.progress().coins;
      const left = swapLeft(loadShop(), day);
      const max = swapMax(coins, rate, left);
      if (max === 0) {
        st(sc.add.text(W / 2, 380, left === 0 ? 'На сегодня хватит — приходи завтра!' : `Нужно хотя бы ${rate} монет${rate > 4 ? '' : 'ы'}`, { fontFamily: FONT, fontSize: '38px', color: '#ffd166' }).setOrigin(0.5));
        void talk(left === 0 ? say('raccoon.swap.limit') : say('raccoon.swap.poor', rate));
        return;
      }
      st(sc.add.text(W / 2, 290, 'Сколько звёзд хочешь?', { fontFamily: FONT, fontSize: '34px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5));
      for (let n = 1; n <= SWAP_MAX; n++) {
        const x = W / 2 + (n - 3) * 190;
        const ok = n <= max;
        const c = st(sc.add.container(x, 420));
        c.add(sc.add.rectangle(0, 0, 170, 170, 0xffffff, ok ? 0.14 : 0.04).setStrokeStyle(4, ok ? 0xffd166 : 0x495057));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2;
          const r = n === 1 ? 0 : 38;
          c.add(sc.add.star(Math.cos(a) * r, -14 + Math.sin(a) * r, 5, 9, 20, 0xffc300, ok ? 1 : 0.3).setStrokeStyle(3, 0xb87700, ok ? 1 : 0.3));
        }
        c.add(sc.add.text(0, 62, String(n), { fontFamily: FONT, fontSize: '34px', color: ok ? '#ffd166' : '#6c757d', fontStyle: 'bold' }).setOrigin(0.5));
        c.setDepth(DEPTH).setSize(170, 170);
        if (ok)
          c.setInteractive({ useHandCursor: true }).on('pointerup', () => {
            host.beep([660, 880], 0.06);
            voice.say(english(`n${n}`));
            fill(n);
          });
      }
      if (first) void talk(say('raccoon.swap.hello'), say('raccoon.swap.rate', rate));
      else void talk(say('raccoon.swap.rate', rate));
    };

    // ---- 2. fill the bags, the voice counts by `rate` in English ----
    const fill = (n: number) => {
      clearStage();
      const gap = Math.min(230, 1180 / n);
      const x0 = W / 2 - ((n - 1) * gap) / 2;
      const bags: { box: Phaser.GameObjects.Container; full: boolean; tag: Phaser.GameObjects.Text }[] = [];
      let filled = 0;
      for (let b = 0; b < n; b++) {
        const x = x0 + b * gap;
        const box = st(sc.add.container(x, 390));
        // a sack: body, tie, and the star it buys
        box.add(sc.add.star(0, -132, 5, 12, 26, 0xffc300).setStrokeStyle(4, 0xb87700));
        box.add(sc.add.ellipse(0, 10, 190, 170, 0xb08968).setStrokeStyle(5, 0x7f5539));
        box.add(sc.add.rectangle(0, -78, 70, 18, 0x7f5539));
        const cols = rate <= 3 ? rate : Math.ceil(rate / 2);
        for (let i = 0; i < rate; i++) {
          const cx = (i % cols - (cols - 1) / 2) * 46;
          const cy = (Math.floor(i / cols) - (rate > 3 ? 0.5 : 0)) * 46 + 10;
          box.add(sc.add.circle(cx, cy, 19, 0x000000, 0.18).setStrokeStyle(2, 0xffffff, 0.6).setName(`slot${i}`));
        }
        const tag = sc.add.text(0, 118, '', { fontFamily: FONT, fontSize: '34px', color: '#ffd166', fontStyle: 'bold' }).setOrigin(0.5);
        box.add(tag);
        box.setDepth(DEPTH).setSize(200, 200).setInteractive({ useHandCursor: true });
        const bag = { box, full: false, tag };
        bags.push(bag);
        box.on('pointerup', () => {
          if (bag.full) return;
          bag.full = true;
          filled++;
          const total = filled * rate;
          for (let i = 0; i < rate; i++) {
            const slot = box.getByName(`slot${i}`) as Phaser.GameObjects.Arc;
            const coin = sc.add.image(-x + W / 2 - 300, -390 + 214, 'race-coin').setDisplaySize(38, 38);
            box.add(coin);
            sc.tweens.add({ targets: coin, x: slot.x, y: slot.y, duration: 260, delay: i * 60, ease: 'Quad.easeOut' });
          }
          host.beep([500 + filled * 60], 0.07);
          voice.say(english(`n${total}`));
          if (filled === n) sc.time.delayedCall(900, () => !closed && ask(n, bags));
        });
      }
      void talk(say('raccoon.swap.fill', rate));
    };

    // ---- 3. how many coins in all? ----
    const ask = (n: number, bags: { box: Phaser.GameObjects.Container; tag: Phaser.GameObjects.Text }[]) => {
      const right = n * rate;
      const t0 = Date.now();
      let misses = 0;
      const line = st(sc.add.text(W / 2, 562, `${n} ${n === 1 ? 'раз' : n < 5 ? 'раза' : 'раз'} по ${rate} = ?`, { fontFamily: FONT, fontSize: '44px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5));
      const opts = options(right, Math.random);
      const btns = opts.map((v, i) => {
        const b = st(button(sc, W / 2 + (i - 1) * 220, 632, String(v), () => void answer(v, b), { w: 180, h: 72, color: 0x2a9d8f }));
        b.setDepth(DEPTH);
        return b;
      });
      let busy = false;
      const answer = async (v: number, b: Phaser.GameObjects.Container) => {
        if (busy || closed) return;
        busy = true;
        track(game, 'swap.answer', { item: `${n}x${rate}`, correct: v === right, firstTry: misses === 0, chosen: String(v), ms: Date.now() - t0, skill: 'mult' });
        if (v !== right) {
          misses++;
          host.beep([300, 220], 0.12);
          sc.tweens.add({ targets: b, x: b.x + 10, yoyo: true, repeat: 2, duration: 60 });
          b.setAlpha(0.35).disableInteractive();
          await talk(say('raccoon.swap.wrong'));
          // count the bags together: four, eight, twelve…
          for (let i = 0; i < bags.length && !closed; i++) {
            const bag = bags[i]!;
            bag.tag.setText(String((i + 1) * rate));
            sc.tweens.add({ targets: bag.box, scale: 1.08, yoyo: true, duration: 220 });
            voice.say(english(`n${(i + 1) * rate}`));
            await voice.idle(3000);
            await new Promise((r) => sc.time.delayedCall(250, r));
          }
          btns.forEach((x, i) => opts[i] === right && sc.tweens.add({ targets: x, scale: 1.12, yoyo: true, repeat: 3, duration: 200 }));
          busy = false;
          return;
        }
        btns.forEach((x) => x.setVisible(false).disableInteractive());
        host.beep([523, 659, 784, 1046], 0.1);
        line.setText(`${n} ${n === 1 ? 'раз' : n < 5 ? 'раза' : 'раз'} по ${rate} = ${right}`).setColor('#52d273');
        st(sc.add.text(W / 2, 632, `${n} × ${rate} = ${right}`, { fontFamily: FONT, fontSize: '56px', color: '#ffd166', fontStyle: 'bold', stroke: '#14213d', strokeThickness: 8 }).setOrigin(0.5));
        bags.forEach((bag, i) => bag.tag.setText(String((i + 1) * rate)));
        // pay: coins leave the race/flight save, stars go to the wallet
        host.setProgress({ ...host.progress(), coins: Math.max(0, host.progress().coins - right) });
        saveShop(swapStars(loadShop(), n, day));
        track(game, 'swap.done', { stars: n, rate, coins: right, misses });
        showInfo();
        bags.forEach((bag, i) => {
          const star = bag.box.getAt(0) as Phaser.GameObjects.Star;
          sc.tweens.add({ targets: star, y: star.y - 40, scale: 1.5, yoyo: true, duration: 300, delay: i * 120 });
        });
        await talk(say(`raccoon.swap.times.${n}`, rate), say('raccoon.swap.total', right));
        voice.say(english('star'));
        await voice.idle(2000);
        await talk(say('raccoon.swap.right'), say('raccoon.swap.done'));
        if (closed) return;
        btns.forEach((x) => x.destroy());
        st(button(sc, 1080, 632, 'Ещё', () => pick(false), { w: 200, h: 68, color: 0x2a9d8f })).setDepth(DEPTH);
      };
      void talk(say(`raccoon.swap.times.${n}`, rate), say('raccoon.swap.ask'));
    };

    pick(true);
  });
}
