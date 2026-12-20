import Phaser from 'phaser';
import { track } from '../../core/analytics';
import { english, type Utterance } from '../../core/phrases';
import { voice } from '../../core/audio';
import { readWordLog, recordWord } from '../../core/wordLog';
import { COLORS as WORD_COLORS } from '../../core/dictionary';
import { button, FONT, H, W } from '../../scenes/ui';
import type { Host } from './garage';
import { install, installed, kitPlan, partLine, planTask, SLOTS, tier, wordId, type Part, type PartKind } from './kit';
import { ICON_H, ICON_W, iconKey, kitKey, partIconSvg, vehicleInfo } from './kitArt';

const toUri = (s: string) => `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(s)))}`;

/** Loads an SVG texture now (after preload), if it isn't there yet. */
export function ensureTexture(scene: Phaser.Scene, key: string, svg: string, scale = 1): Promise<void> {
  if (scene.textures.exists(key)) return Promise.resolve();
  return new Promise((done) => {
    scene.load.svg(key, toUri(svg), { scale });
    scene.load.once(Phaser.Loader.Events.COMPLETE, () => done());
    scene.load.start();
  });
}

/** The English colour words the shared word log knows (gold isn't one of them). */
const LOG_COLORS = new Set(WORD_COLORS.map((c) => c.id));

/**
 * «Мастерская»: the mechanic puts the next part on a car (a plane), but asks
 * for it in English first. Step one: which part («Spoiler!»). Step two: which
 * one exactly — at first the child picks any colour and hears its name, later
 * the voice names the colour, later the size and the colour.
 */
export function runWorkshop(host: Host, run: number, air: boolean, id: string): Promise<void> {
  const sc = host.scene;
  const game = air ? 'flight' : 'race';
  const v = vehicleInfo(air, id);
  const objs: Phaser.GameObjects.GameObject[] = [];
  const k = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    objs.push(host.keep(o));
    (o as unknown as Phaser.GameObjects.Components.Depth).setDepth?.(4000);
    return o;
  };
  return new Promise<void>((finish) => {
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      objs.forEach((o) => o.destroy());
      finish();
    };
    const alive = () => !closed && host.alive(run);

    k(sc.add.rectangle(W / 2, H / 2, W, H, 0x1b263b, 1).setInteractive());
    const bg = k(sc.add.graphics());
    bg.fillStyle(0x0d1b2a).fillRect(0, 470, W, H - 470);
    for (let x = 0; x < W; x += 80) bg.fillStyle(0xffd166, 0.8).fillRect(x, 470, 40, 8);
    // a pegboard with tools
    bg.fillStyle(0x415a77).fillRoundedRect(560, 110, 690, 340, 18);
    for (let y = 130; y < 440; y += 28) for (let x = 580; x < 1240; x += 28) bg.fillStyle(0x324a5f).fillCircle(x, y, 3);
    k(sc.add.text(W / 2 + 60, 44, 'Мастерская', { fontFamily: FONT, fontSize: '52px', color: '#ffd166', fontStyle: 'bold', stroke: '#14213d', strokeThickness: 10 }).setOrigin(0.5));
    k(button(sc, 1170, 46, 'Назад', () => close(), { w: 170, h: 64, color: 0x6c757d }));
    const rac = k(sc.add.image(80, 70, 'char-raccoon').setDisplaySize(120, 120));
    const sub = k(
      sc.add
        .text(W / 2, 680, '', { fontFamily: FONT, fontSize: '26px', color: '#ffffff', backgroundColor: '#14213dcc', padding: { x: 14, y: 8 }, align: 'center', wordWrap: { width: 1100 } })
        .setOrigin(0.5)
        .setVisible(false),
    );
    host.setRaccoon(rac, sub);

    // the vehicle on a lift, its name and the five slots
    k(sc.add.ellipse(290, 470, 420, 60, 0xffd166, 0.25).setStrokeStyle(4, 0xffd166));
    let parts = installed(host.progress(), id);
    const img = k(sc.add.image(290, 470, kitKey(v.base, parts)).setOrigin(0.5, 0.92).setScale(air ? 0.85 : 0.9));
    k(sc.add.text(290, 520, v.name, { fontFamily: FONT, fontSize: '34px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5));
    const plan = kitPlan(air ? 'plane' : 'car', v.shape, v.index);
    const slotObjs: Phaser.GameObjects.GameObject[] = [];
    const drawSlots = () => {
      slotObjs.forEach((o) => o.destroy());
      slotObjs.length = 0;
      for (let i = 0; i < SLOTS; i++) {
        const x = 290 + (i - 2) * 84;
        const on = parts[i];
        slotObjs.push(k(sc.add.rectangle(x, 590, 74, 62, 0xffffff, on ? 0.9 : 0.08).setStrokeStyle(3, on ? 0x52d273 : 0x778da9)));
        if (on) slotObjs.push(k(sc.add.image(x, 590, iconKey(on)).setDisplaySize(64, 51)));
        else slotObjs.push(k(sc.add.text(x, 590, '?', { fontFamily: FONT, fontSize: '30px', color: '#778da9' }).setOrigin(0.5)));
      }
    };
    void Promise.all(plan.flatMap((kind) => kind.colors.map((c) => ({ kind: kind.id, color: c } as Part))).concat(parts).map((p) => ensureTexture(sc, iconKey(p), partIconSvg(p)))).then(() => alive() && drawSlots());

    const p0 = host.progress();
    const heard: Record<string, number> = {};
    for (const [w, e] of Object.entries(readWordLog())) heard[w] = e.seen;
    const task = planTask(p0, air ? 'plane' : 'car', v.shape, v.index, id, host.rng, heard);
    if (!task) {
      void host.talk(host.ru(parts.length >= SLOTS ? 'raccoon.race.kit.full' : 'raccoon.race.kit.need'));
      return;
    }
    const t = tier(p0);
    let cue: Utterance | undefined;
    k(button(sc, 905, 500, 'Ещё раз', () => cue && voice.say(cue), { w: 220, h: 64, color: 0x277da1 }));

    /** Cards in a row on the pegboard; resolves with the index the child got right. */
    const cards = (items: { key: string; small?: boolean }[], right: (i: number) => boolean, onWrong: (i: number) => Promise<void>, caption: (i: number) => string) =>
      new Promise<number>((done) => {
        const n = items.length;
        const cw = n > 3 ? 158 : 196;
        const gap = n > 3 ? 168 : 214;
        const made: Phaser.GameObjects.GameObject[] = [];
        let busy = false;
        let misses = 0;
        const boxes: Phaser.GameObjects.Container[] = [];
        items.forEach((it, i) => {
          const x = 905 + (i - (n - 1) / 2) * gap;
          const box = k(sc.add.container(x, 290));
          box.add(sc.add.rectangle(0, 0, cw, 230, 0xfffaf0).setStrokeStyle(5, 0x2b2d42));
          const w = cw - 26;
          const s = it.small ? 0.55 : 1;
          box.add(sc.add.image(0, -14, it.key).setDisplaySize(w * s, ((w * ICON_H) / ICON_W) * s));
          box.setSize(cw, 230).setInteractive({ useHandCursor: true });
          made.push(box);
          boxes.push(box);
          box.on('pointerup', async () => {
            if (busy || !alive()) return;
            busy = true;
            if (right(i)) {
              host.beep([660, 880, 1046], 0.08);
              box.add(sc.add.text(0, 92, caption(i), { fontFamily: FONT, fontSize: '22px', color: '#2a9d8f', fontStyle: 'bold' }).setOrigin(0.5));
              (box.list[0] as Phaser.GameObjects.Rectangle).setStrokeStyle(7, 0x52d273);
              sc.tweens.add({ targets: box, scale: 1.12, yoyo: true, duration: 200 });
              await host.wait(500, run);
              made.forEach((o) => o.destroy());
              done(i);
              return;
            }
            misses++;
            host.beep([220, 180], 0.12);
            sc.tweens.add({ targets: box, x: box.x + 12, yoyo: true, repeat: 3, duration: 50 });
            await onWrong(i);
            // after two misses the right card glows
            if (misses >= 2) {
              const r = items.findIndex((_, j) => right(j));
              if (r >= 0) sc.tweens.add({ targets: boxes[r], scale: 1.08, yoyo: true, repeat: 3, duration: 260 });
            }
            busy = false;
          });
        });
      });

    const iconOf = (kind: PartKind) => ({ kind: kind.id, color: kind.colors[0]! }) as Part;
    const say = (...u: Utterance[]) => host.talk(...u);

    void (async () => {
      await Promise.all([...task.kinds.map((kd) => ensureTexture(sc, iconKey(iconOf(kd)), partIconSvg(iconOf(kd)))), ...task.variants.map((p) => ensureTexture(sc, iconKey(p), partIconSvg(p)))]);
      if (!alive()) return;
      // ---- step 1: which part ----
      cue = english(wordId(task.kind.id));
      await say(host.ru('raccoon.race.kit.ask'), cue);
      if (!alive()) return;
      let first = true;
      const t0 = Date.now();
      await cards(
        task.kinds.map((kd) => ({ key: iconKey(iconOf(kd)) })),
        (i) => task.kinds[i] === task.kind,
        async (i) => {
          const wrong = task.kinds[i]!;
          if (first) recordWord(wordId(task.kind.id), false, game, Date.now(), [wordId(wrong.id)]);
          first = false;
          track(game, 'kit.answer', { item: wordId(task.kind.id), correct: false, chosen: wordId(wrong.id), step: 1, tier: t });
          await say(english(wordId(wrong.id)), host.ru('raccoon.race.kit.wrong'), cue!);
        },
        (i) => task.kinds[i]!.en.replace(/^A /, '').replace('!', ''),
      );
      if (!alive()) return;
      if (first) recordWord(wordId(task.kind.id), true, game);
      track(game, 'kit.answer', { item: wordId(task.kind.id), correct: true, firstTry: first, step: 1, tier: t, ms: Date.now() - t0 });

      // ---- step 2: which one ----
      let chosen: Part;
      const label = (p: Part) => english(partLine(p)).show.replace(/^A /, '').replace('!', '');
      if (!task.target) {
        cue = undefined;
        await say(host.ru('raccoon.race.kit.choose'));
        if (!alive()) return;
        const i = await cards(task.variants.map((p) => ({ key: iconKey(p), small: p.size === 'small' })), () => true, async () => undefined, (j) => label(task.variants[j]!));
        chosen = task.variants[i]!;
      } else {
        const target = task.target;
        cue = english(partLine(target));
        await say(host.ru(target.size && task.variants.some((p) => p.size !== target.size) ? 'raccoon.race.kit.size' : 'raccoon.race.kit.color'), cue);
        if (!alive()) return;
        let ok = true;
        const t1 = Date.now();
        const same = (a: Part, b: Part) => a.color === b.color && a.size === b.size;
        await cards(
          task.variants.map((p) => ({ key: iconKey(p), small: p.size === 'small' })),
          (i) => same(task.variants[i]!, target),
          async (i) => {
            const wrong = task.variants[i]!;
            if (ok && LOG_COLORS.has(`c-${target.color}`) && wrong.color !== target.color) recordWord(`c-${target.color}`, false, game, Date.now(), LOG_COLORS.has(`c-${wrong.color}`) ? [`c-${wrong.color}`] : undefined);
            ok = false;
            track(game, 'kit.answer', { item: partLine(target), correct: false, chosen: partLine(wrong), step: 2, tier: t });
            await say(english(partLine(wrong)), host.ru('raccoon.race.kit.wrong2'), cue!);
          },
          (i) => label(task.variants[i]!),
        );
        if (!alive()) return;
        if (ok && LOG_COLORS.has(`c-${target.color}`)) recordWord(`c-${target.color}`, true, game);
        track(game, 'kit.answer', { item: partLine(target), correct: true, firstTry: ok, step: 2, tier: t, ms: Date.now() - t1 });
        chosen = target;
      }

      // ---- the part goes on ----
      const next = install(host.progress(), id, chosen);
      host.setProgress(next);
      parts = installed(next, id);
      const key = kitKey(v.base, parts);
      await ensureTexture(sc, key, v.draw(parts));
      if (!alive()) return;
      track(game, 'kit.install', { vehicle: id, part: partLine(chosen), slot: parts.length, tier: t });
      img.setTexture(key);
      sc.tweens.add({ targets: img, y: img.y - 30, yoyo: true, duration: 260, ease: 'Quad.easeOut' });
      for (let i = 0; i < 14; i++) {
        const spark = k(sc.add.star(290 + (Math.random() - 0.5) * 300, 360 + (Math.random() - 0.5) * 160, 5, 6, 14, 0xffd166));
        sc.tweens.add({ targets: spark, y: spark.y - 80, alpha: 0, angle: 180, duration: 900, delay: i * 40, onComplete: () => spark.destroy() });
      }
      host.beep([523, 659, 784, 1046], 0.1);
      drawSlots();
      cue = english(partLine(chosen));
      // the new part big on the pegboard, with its English name
      k(sc.add.image(905, 250, iconKey(chosen)).setDisplaySize(chosen.size === 'small' ? 190 : 300, chosen.size === 'small' ? 152 : 240));
      k(sc.add.text(905, 410, cue.show, { fontFamily: FONT, fontSize: '40px', color: '#ffffff', fontStyle: 'bold', stroke: '#14213d', strokeThickness: 8 }).setOrigin(0.5));
      k(button(sc, 905, 600, 'Готово!', () => close(), { w: 260, h: 80, color: 0x38b000 }));
      await say(cue, host.ru(parts.length >= SLOTS ? 'raccoon.race.kit.all' : 'raccoon.race.kit.done'));
    })();
  });
}
