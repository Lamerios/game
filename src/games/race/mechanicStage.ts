import Phaser from 'phaser';
import { analytics } from '../../core/analytics';
import { english } from '../../core/phrases';
import { pushPadMode } from '../../core/input/pad';
import { nextLevelSmart } from '../../core/smartLevel';
import { FONT } from '../../scenes/ui';
import type { Host } from './garage';
import {
  chooseKinds,
  FLOATS,
  gearTurn,
  IRON,
  makePuzzle,
  MECH_RULES,
  parseMech,
  recordStop,
  seesawSide,
  STORE_KEY,
  type Item,
  type Load,
  type MechKind,
  type Opt,
  type Puzzle,
  type Setup,
  type Turn,
} from './mechanic';

type G = Phaser.GameObjects.Graphics;
type Add = <T extends Phaser.GameObjects.GameObject>(g: T) => T;

/** Middle of the picture area (right of the car and the raccoon). */
const CX = 860;
const INK = 0x2b2d42;
const IRON_C = 0x8d99ae;
const WOOD = 0xb5835a;
const RED = 0xe63946;
const BLUE = 0x457b9d;

// ---------- small drawings, each around (0, 0) ----------

function arcArrow(g: G, x: number, y: number, r: number, dir: Turn, color = RED, width = 8) {
  const a0 = dir === 1 ? -2.6 : -0.55;
  const a1 = dir === 1 ? 1.75 : -4.9;
  g.lineStyle(width, color).beginPath().arc(x, y, r, a0, a1, dir === -1).strokePath();
  const ex = x + Math.cos(a1) * r;
  const ey = y + Math.sin(a1) * r;
  const tx = -Math.sin(a1) * dir;
  const ty = Math.cos(a1) * dir;
  const rx = Math.cos(a1);
  const ry = Math.sin(a1);
  const s = width * 1.8;
  g.fillStyle(color).fillTriangle(ex + tx * s * 1.3, ey + ty * s * 1.3, ex + rx * s, ey + ry * s, ex - rx * s, ey - ry * s);
}

function straightArrow(g: G, x: number, y: number, up: boolean, color = RED, len = 70) {
  const d = up ? -1 : 1;
  g.lineStyle(10, color).lineBetween(x, y - (d * len) / 2, x, y + (d * len) / 2 - d * 14);
  g.fillStyle(color).fillTriangle(x, y + (d * len) / 2 + d * 6, x - 18, y + (d * len) / 2 - d * 18, x + 18, y + (d * len) / 2 - d * 18);
}

function gearShape(g: G, r: number, color: number) {
  const teeth = Math.max(8, Math.round(r / 5));
  const pts: Phaser.Types.Math.Vector2Like[] = [];
  for (let i = 0; i < teeth * 4; i++) {
    const a = (i / (teeth * 4)) * Math.PI * 2;
    const out = i % 4 === 1 || i % 4 === 2;
    const rr = out ? r + 9 : r - 2;
    pts.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr });
  }
  g.fillStyle(color).fillPoints(pts, true);
  g.lineStyle(3, INK).strokePoints(pts, true);
  g.fillStyle(0xffffff, 0.25).fillCircle(0, 0, r * 0.62);
  g.fillStyle(INK).fillCircle(0, 0, 7);
  // a mark so the turning shows
  g.fillStyle(0xffd166).fillCircle(0, -r * 0.42, 7);
}

export function drawItem(g: G, item: Item, s = 1) {
  g.lineStyle(3 * s, INK);
  switch (item) {
    case 'log':
      g.fillStyle(WOOD).fillRoundedRect(-48 * s, -18 * s, 96 * s, 36 * s, 14 * s).strokeRoundedRect(-48 * s, -18 * s, 96 * s, 36 * s, 14 * s);
      g.fillStyle(0xe0b084).fillEllipse(40 * s, 0, 16 * s, 34 * s).strokeEllipse(40 * s, 0, 16 * s, 34 * s);
      g.lineStyle(2 * s, 0x7f5539).lineBetween(-30 * s, -6 * s, 10 * s, -6 * s).lineBetween(-20 * s, 7 * s, 20 * s, 7 * s);
      break;
    case 'ball':
      g.fillStyle(RED).fillCircle(0, 0, 28 * s).strokeCircle(0, 0, 28 * s);
      g.fillStyle(0xffffff).fillRect(-27 * s, -5 * s, 54 * s, 10 * s);
      break;
    case 'duck':
      g.fillStyle(0xffd166).fillEllipse(0, 8 * s, 64 * s, 34 * s).strokeEllipse(0, 8 * s, 64 * s, 34 * s);
      g.fillCircle(-18 * s, -16 * s, 15 * s).strokeCircle(-18 * s, -16 * s, 15 * s);
      g.fillStyle(0xf77f00).fillTriangle(-32 * s, -18 * s, -46 * s, -12 * s, -32 * s, -9 * s);
      g.fillStyle(INK).fillCircle(-21 * s, -19 * s, 3 * s);
      break;
    case 'leaf':
      g.fillStyle(0x52b788).fillEllipse(0, 0, 64 * s, 30 * s).strokeEllipse(0, 0, 64 * s, 30 * s);
      g.lineStyle(2 * s, 0x2d6a4f).lineBetween(-30 * s, 0, 30 * s, 0);
      break;
    case 'nail':
      g.fillStyle(IRON_C).fillRect(-4 * s, -24 * s, 8 * s, 46 * s).strokeRect(-4 * s, -24 * s, 8 * s, 46 * s);
      g.fillRect(-13 * s, -30 * s, 26 * s, 7 * s).strokeRect(-13 * s, -30 * s, 26 * s, 7 * s);
      g.fillTriangle(-4 * s, 22 * s, 4 * s, 22 * s, 0, 32 * s);
      break;
    case 'stone':
      g.fillStyle(0x6c757d).fillPoints([{ x: -30 * s, y: 6 * s }, { x: -18 * s, y: -18 * s }, { x: 8 * s, y: -22 * s }, { x: 30 * s, y: -4 * s }, { x: 24 * s, y: 18 * s }, { x: -14 * s, y: 20 * s }], true);
      g.strokePoints([{ x: -30 * s, y: 6 * s }, { x: -18 * s, y: -18 * s }, { x: 8 * s, y: -22 * s }, { x: 30 * s, y: -4 * s }, { x: 24 * s, y: 18 * s }, { x: -14 * s, y: 20 * s }], true);
      break;
    case 'key':
      g.lineStyle(8 * s, IRON_C).strokeCircle(-22 * s, 0, 12 * s);
      g.fillStyle(IRON_C).fillRect(-10 * s, -4 * s, 44 * s, 8 * s);
      g.fillRect(20 * s, 4 * s, 6 * s, 10 * s).fillRect(28 * s, 4 * s, 6 * s, 14 * s);
      break;
    case 'anchor':
      g.lineStyle(7 * s, 0x495057).strokeCircle(0, -28 * s, 7 * s);
      g.lineBetween(0, -21 * s, 0, 24 * s).lineBetween(-16 * s, -12 * s, 16 * s, -12 * s);
      g.beginPath().arc(0, 2 * s, 24 * s, 0.25, Math.PI - 0.25).strokePath();
      g.fillStyle(0x495057).fillTriangle(-26 * s, 4 * s, -18 * s, 12 * s, -30 * s, 16 * s).fillTriangle(26 * s, 4 * s, 18 * s, 12 * s, 30 * s, 16 * s);
      break;
    case 'nut': {
      const pts = Array.from({ length: 6 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 3) * 26 * s, y: Math.sin((i * Math.PI) / 3) * 26 * s }));
      g.fillStyle(IRON_C).fillPoints(pts, true).strokePoints(pts, true);
      g.fillStyle(INK).fillCircle(0, 0, 10 * s);
      break;
    }
  }
}

function carShape(g: G, color: number, s = 1) {
  g.fillStyle(color).fillRoundedRect(-34 * s, -14 * s, 68 * s, 20 * s, 6 * s);
  g.fillRoundedRect(-16 * s, -28 * s, 32 * s, 16 * s, 5 * s);
  g.fillStyle(0xa8dadc).fillRect(-10 * s, -24 * s, 20 * s, 9 * s);
  g.fillStyle(INK).fillCircle(-20 * s, 8 * s, 9 * s).fillCircle(20 * s, 8 * s, 9 * s);
  g.fillStyle(0xdee2e6).fillCircle(-20 * s, 8 * s, 3.5 * s).fillCircle(20 * s, 8 * s, 3.5 * s);
}

/** Wrench lying along +x from the nut at (0, 0); `len` 1–3. */
function wrenchShape(g: G, len: number, s = 1) {
  const L = (50 + len * 70) * s;
  g.fillStyle(0xadb5bd).fillRoundedRect(10 * s, -9 * s, L, 18 * s, 9 * s);
  g.lineStyle(3 * s, INK).strokeRoundedRect(10 * s, -9 * s, L, 18 * s, 9 * s);
  g.fillStyle(0xadb5bd).fillCircle(0, 0, 26 * s).strokeCircle(0, 0, 26 * s);
  g.fillStyle(0x6c757d).fillRect(L - 20 * s, -9 * s, 24 * s, 18 * s);
  return L;
}

function hexNut(g: G, r: number) {
  const pts = Array.from({ length: 6 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 3 + Math.PI / 6) * r, y: Math.sin((i * Math.PI) / 3 + Math.PI / 6) * r }));
  g.fillStyle(0x6c757d).fillPoints(pts, true).lineStyle(3, INK).strokePoints(pts, true);
  g.fillStyle(INK).fillCircle(0, 0, r * 0.35);
}

function hand(g: G, x: number, y: number, s = 1) {
  g.fillStyle(0xf4a261).fillCircle(x, y, 16 * s).lineStyle(2, INK).strokeCircle(x, y, 16 * s);
  for (let i = 0; i < 4; i++) g.fillStyle(0xf4a261).fillCircle(x - 12 * s + i * 8 * s, y - 16 * s, 5 * s);
}

function wheelShape(g: G, shape: 'circle' | 'square' | 'triangle', r: number) {
  g.fillStyle(INK).lineStyle(3, 0xffffff);
  if (shape === 'circle') g.fillCircle(0, 0, r).strokeCircle(0, 0, r * 0.45);
  else if (shape === 'square') g.fillRect(-r * 0.88, -r * 0.88, r * 1.76, r * 1.76).strokeRect(-r * 0.4, -r * 0.4, r * 0.8, r * 0.8);
  else g.fillTriangle(0, -r, r * 0.95, r * 0.7, -r * 0.95, r * 0.7);
  g.fillStyle(0xdee2e6).fillCircle(0, 0, r * 0.18);
}

function bucket(g: G) {
  g.fillStyle(IRON_C).fillPoints([{ x: -26, y: -20 }, { x: 26, y: -20 }, { x: 20, y: 24 }, { x: -20, y: 24 }], true);
  g.lineStyle(3, INK).strokePoints([{ x: -26, y: -20 }, { x: 26, y: -20 }, { x: 20, y: 24 }, { x: -20, y: 24 }], true);
  g.beginPath().arc(0, -20, 24, Math.PI, 0).strokePath();
}

function miniSeesaw(g: G, side: 'left' | 'right' | 'even') {
  const a = side === 'even' ? 0 : side === 'left' ? -0.32 : 0.32;
  g.fillStyle(INK).fillTriangle(0, 6, -20, 40, 20, 40);
  const dx = Math.cos(a) * 80;
  const dy = Math.sin(a) * 80;
  g.lineStyle(10, WOOD).lineBetween(-dx, 4 - dy, dx, 4 + dy);
  if (side === 'even') {
    g.lineStyle(6, 0x2a9d8f).lineBetween(-14, -26, 14, -26).lineBetween(-14, -14, 14, -14);
  } else {
    const x = side === 'left' ? -60 : 60;
    straightArrow(g, x, -24, false, RED, 40);
  }
}

// ---------- the picture for each puzzle ----------

interface Stage {
  /** Plays out what really happens. `chosen` is the child's pick. */
  observe: (chosen: Opt) => Promise<void>;
}

const tween = (sc: Phaser.Scene, cfg: Phaser.Types.Tweens.TweenBuilderConfig) => new Promise<void>((r) => sc.tweens.add({ ...cfg, onComplete: () => r() }));
const sleep = (sc: Phaser.Scene, ms: number) => new Promise<void>((r) => sc.time.delayedCall(ms, r));

function seesawBlocks(g: G, l: Load, side: -1 | 1) {
  for (let k = 0; k < l.w; k++) {
    const x = side * l.d * 95;
    const y = -12 - 38 * (k + 1);
    g.fillStyle(0x8d99ae).fillRoundedRect(x - 24, y, 48, 36, 5).lineStyle(3, 0xffffff).strokeRoundedRect(x - 24, y, 48, 36, 5);
    g.fillStyle(INK).fillCircle(x, y + 18, 5);
  }
}

function buildStage(sc: Phaser.Scene, st: Add, s: Setup): Stage {
  const gfx = (x = 0, y = 0) => st(sc.add.graphics({ x, y }));
  switch (s.kind) {
    case 'gears': {
      const gap = 4;
      const k = Math.min(1.5, 660 / (s.sizes.reduce((a, r) => a + 2 * r, 0) + gap * (s.n - 1)));
      const sizes = s.sizes.map((r) => r * k);
      const total = sizes.reduce((a, r) => a + 2 * r, 0) + gap * (s.n - 1);
      let x = CX - total / 2;
      const gears = sizes.map((r, i) => {
        x += r;
        const g = gfx(x, 340);
        gearShape(g, r, i === 0 ? 0xf4a261 : i === s.n - 1 ? 0x90be6d : 0xadb5bd);
        g.setAngle((i * 17) % 30);
        x += r + gap;
        return { g, r };
      });
      const a = gfx();
      arcArrow(a, gears[0]!.g.x, 340, gears[0]!.r + 20, s.first);
      const q = st(sc.add.text(gears[s.n - 1]!.g.x, 340 - gears[s.n - 1]!.r - 40, '?', { fontFamily: FONT, fontSize: '48px', color: '#ffd166', fontStyle: 'bold' }).setOrigin(0.5));
      return {
        observe: async () => {
          q.destroy();
          const base = gears[0]!.r;
          await Promise.all(gears.map((it, i) => tween(sc, { targets: it.g, angle: it.g.angle + gearTurn(s.first, i) * 360 * (base / it.r), duration: 2600, ease: 'Sine.easeInOut' })));
          const last = gears[s.n - 1]!;
          arcArrow(a, last.g.x, 340, last.r + 20, gearTurn(s.first, s.n - 1), 0x38b000);
        },
      };
    }
    case 'seesaw': {
      const fulcrum = gfx(CX, 0);
      fulcrum.fillStyle(0xadb5bd).fillTriangle(0, 400, -40, 470, 40, 470).lineStyle(3, 0xffffff).strokeTriangle(0, 400, -40, 470, 40, 470);
      const beam = gfx(CX, 400);
      beam.fillStyle(WOOD).fillRoundedRect(-320, -12, 640, 24, 8).lineStyle(3, INK).strokeRoundedRect(-320, -12, 640, 24, 8);
      for (const d of [1, 2, 3]) for (const sd of [-1, 1]) beam.fillStyle(0x7f5539).fillCircle(sd * d * 95, 0, 4);
      seesawBlocks(beam, s.left, -1);
      seesawBlocks(beam, s.right, 1);
      return {
        observe: async () => {
          const side = seesawSide(s.left, s.right);
          if (side === 'even') {
            await tween(sc, { targets: beam, angle: { from: -4, to: 4 }, yoyo: true, repeat: 1, duration: 300 });
            beam.setAngle(0);
          } else await tween(sc, { targets: beam, angle: side === 'left' ? -11 : 11, duration: 1100, ease: 'Bounce.easeOut' });
          await sleep(sc, 400);
        },
      };
    }
    case 'ramp': {
      const floors = [315, 462];
      const colors = [RED, BLUE];
      const ground = gfx();
      const cars = floors.map((fy, lane) => {
        const good = lane === s.better;
        const h = s.mode === 'height' ? (good ? 110 : 45) : s.mode === 'sand' ? 70 : 0;
        if (h) ground.fillStyle(0x6c757d).fillTriangle(500, fy, 500, fy - h, 620, fy);
        // the floor: plain road, sand or ice
        const floorColor = s.mode === 'sand' && !good ? 0xe9c46a : s.mode === 'ice' && !good ? 0xcaf0f8 : 0x495057;
        ground.fillStyle(floorColor).fillRect(500, fy, 740, 22);
        if (s.mode === 'sand' && !good) for (let i = 0; i < 70; i++) ground.fillStyle(0xbc6c25).fillCircle(620 + ((i * 53) % 610), fy + 4 + ((i * 7) % 14), 2);
        if (s.mode === 'ice' && !good) for (let i = 0; i < 12; i++) ground.lineStyle(2, 0xffffff).lineBetween(560 + i * 55, fy + 4, 585 + i * 55, fy + 16);
        const c = gfx(h ? 515 : 540, fy - 17 - (h ? h - 12 : 0));
        carShape(c, colors[lane]!);
        if (h) c.setRotation(Math.atan2(h, 120));
        return { c, fy, h, good };
      });
      if (s.mode === 'ice') for (const it of cars) straightArrowSide(gfx(), it.c.x + 60, it.c.y - 6);
      return {
        observe: async () => {
          await Promise.all(
            cars.map(async (it) => {
              const dist = s.mode === 'height' ? (it.good ? 560 : 230) : s.mode === 'sand' ? (it.good ? 560 : 190) : it.good ? 150 : 560;
              if (it.h) await tween(sc, { targets: it.c, x: 625, y: it.fy - 17, rotation: 0, duration: 520, ease: 'Quad.easeIn' });
              await tween(sc, { targets: it.c, x: it.c.x + dist, duration: 600 + dist * 3, ease: 'Cubic.easeOut' });
            }),
          );
          await sleep(sc, 300);
        },
      };
    }
    case 'float': {
      const tank = gfx();
      tank.fillStyle(0x48cae4, 0.75).fillRect(520, 330, 680, 140);
      tank.lineStyle(6, 0xffffff, 0.8).strokeRect(520, 250, 680, 220);
      tank.lineStyle(3, 0xffffff, 0.6).lineBetween(520, 330, 1200, 330);
      const xs = s.items.length === 2 ? [720, 1000] : [640, 860, 1080];
      const items = s.items.map((it, i) => {
        const g = gfx(xs[i], 215);
        drawItem(g, it, s.big[i] ? 1.5 : s.kind === 'float' && s.big.some(Boolean) && !FLOATS[it] ? 0.7 : 1);
        return { g, it };
      });
      return {
        observe: async () => {
          await Promise.all(items.map((x) => tween(sc, { targets: x.g, y: FLOATS[x.it] ? 328 : 440, duration: FLOATS[x.it] ? 700 : 1300, ease: FLOATS[x.it] ? 'Back.easeOut' : 'Quad.easeIn' })));
          items.filter((x) => FLOATS[x.it]).forEach((x) => sc.tweens.add({ targets: x.g, y: 320, yoyo: true, repeat: -1, duration: 600, ease: 'Sine.easeInOut' }));
          await sleep(sc, 700);
        },
      };
    }
    case 'magnet': {
      const table = gfx();
      table.fillStyle(WOOD).fillRect(520, 465, 680, 18).lineStyle(3, INK).strokeRect(520, 465, 680, 18);
      const mag = gfx(CX, 250);
      mag.lineStyle(30, RED).beginPath().arc(0, 0, 46, Math.PI, 0).strokePath();
      mag.fillStyle(RED).fillRect(-61, 0, 30, 34).fillRect(31, 0, 30, 34);
      mag.fillStyle(0xdee2e6).fillRect(-61, 34, 30, 18).fillRect(31, 34, 30, 18);
      const xs = s.items.length === 2 ? [720, 1000] : [640, 860, 1080];
      const items = s.items.map((it, i) => {
        const g = gfx(xs[i], 430);
        drawItem(g, it);
        return { g, it };
      });
      return {
        observe: async () => {
          await tween(sc, { targets: mag, y: 285, duration: 500 });
          const iron = items.filter((x) => IRON[x.it]);
          const rest = items.filter((x) => !IRON[x.it]);
          rest.forEach((x) => sc.tweens.add({ targets: x.g, angle: { from: -6, to: 6 }, yoyo: true, repeat: 2, duration: 120 }));
          await Promise.all(iron.map((x, i) => tween(sc, { targets: x.g, x: CX - 20 + i * 40, y: 362 + i * 18, angle: 20 - i * 30, duration: 450, ease: 'Quad.easeIn' })));
          await sleep(sc, 800);
        },
      };
    }
    case 'wrench': {
      const plate = gfx();
      plate.fillStyle(0x495057).fillRoundedRect(560, 370, 120, 110, 12).lineStyle(3, INK).strokeRoundedRect(560, 370, 120, 110, 12);
      const nut = gfx(620, 425);
      hexNut(nut, 30);
      let shown: G | undefined;
      const labels: Phaser.GameObjects.Text[] = [];
      if (s.mode === 'hand') {
        shown = gfx(620, 425);
        const L = wrenchShape(shown, 3);
        hand(shown, 62, 0);
        hand(shown, L - 8, 0);
        shown.fillStyle(0xffffff);
        labels.push(st(sc.add.text(620 + 62, 375, '1', { fontFamily: FONT, fontSize: '32px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5)));
        labels.push(st(sc.add.text(620 + L - 8, 375, '2', { fontFamily: FONT, fontSize: '32px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5)));
      }
      return {
        observe: async (chosen) => {
          const tryWith = async (len: number, at: 'near' | 'end', ok: boolean) => {
            shown?.destroy();
            labels.forEach((t) => t.setVisible(false));
            const w = gfx(620, 425);
            const L = wrenchShape(w, len);
            hand(w, at === 'near' ? 62 : L - 8, 0);
            shown = w;
            if (ok) await tween(sc, { targets: [w, nut], angle: -55, duration: 1300, ease: 'Sine.easeInOut' });
            else await tween(sc, { targets: w, angle: { from: -3, to: 3 }, yoyo: true, repeat: 4, duration: 90 });
            await sleep(sc, 300);
          };
          if (s.mode === 'hand') {
            const at = chosen.t === 'hand' ? chosen.at : 'end';
            if (at === 'near') await tryWith(3, 'near', false);
            await tryWith(3, 'end', true);
          } else {
            const len = chosen.t === 'wrench' ? chosen.len : 3;
            if (len < 3) await tryWith(len, 'end', false);
            await tryWith(3, 'end', true);
          }
        },
      };
    }
    case 'wheels': {
      // Two identical carts, differing only in the tested feature.
      // No slip: travelled distance equals wheel radius times angle (radians).
      const road=gfx();
      const floors=[310,470];
      const startX=640;
      const distance=270;
      const modes=s.mode;
      const carts=floors.map((fy,i)=>{
        const radius=s.sizes[i]!, offset=s.offsets[i]!;
        road.fillStyle(0x38505e).fillRect(500,fy,740,14);
        road.lineStyle(2,0xf0cd91).lineBetween(500,fy,1240,fy);
        for(let x=520;x<=1220;x+=50)road.lineStyle(2,0x82959e).lineBetween(x,fy+2,x,fy+12);
        if(modes==='turns'){
          road.lineStyle(5,0xa0efab).lineBetween(startX+distance,fy-92,startX+distance,fy);
        }
        // The beam underside is at a fixed height between the two cart roofs.
        const clearance=(s.sizes[0]!+s.sizes[1]!)/2+48;
        if(modes==='bridge'){
          road.fillStyle(0xa56638).fillRect(985,fy-clearance-19,148,19);
          road.lineStyle(3,0xf8d49b).strokeRect(985,fy-clearance-19,148,19);
          road.lineStyle(3,0xf8d49b).lineBetween(985,fy-clearance,1133,fy-clearance);
        }
        const body=gfx();
        const wheels=[gfx(),gfx()];
        const counter=st(sc.add.text(1177,fy-127,'',{fontFamily:FONT,fontSize:'22px',color:'#ffffff',backgroundColor:'#17374a',padding:{x:6,y:3}}).setOrigin(.5));
        const render=(x:number,theta:number)=>{
          const axleY=fy-radius+offset*Math.sin(theta);
          const axleX=x+offset*Math.cos(theta);
          body.clear().fillStyle(i===0?0xd95d47:0x398ac1).fillRoundedRect(axleX-68,axleY-48,136,30,7);
          body.lineStyle(3,0xffd597).strokeRoundedRect(axleX-68,axleY-48,136,30,7);
          body.lineStyle(5,0xced4da).lineBetween(axleX-48,axleY,axleX+48,axleY);
          wheels.forEach((g,j)=>{
            g.clear(); g.setPosition(x+(j?48:-48),fy-radius);
            wheelShape(g,'circle',radius);
            g.fillStyle(0xf4bc53).fillCircle(offset*Math.cos(theta),offset*Math.sin(theta),6);
            g.lineStyle(4,0xe6a953).lineBetween(0,0,radius*.85*Math.cos(theta),radius*.85*Math.sin(theta));
          });
          if(modes==='turns'||modes==='distance')counter.setText((theta/(Math.PI*2)).toFixed(1)+' об.');
        };
        render(startX,0);
        return {radius,offset,render,counter};
      });
      return {observe:async()=>{
        const o={t:0};
        await tween(sc,{targets:o,t:1,duration:2600,ease:'Linear',onUpdate:()=>{
          carts.forEach(({radius,render})=>{
            const target=modes==='distance'?Math.PI*2*radius:modes==='bridge'?(radius===Math.min(...s.sizes)?540:277):modes==='axle'?260:distance;
            const d=target*o.t;
            render(startX+d,d/radius);
          });
        }});
        if(modes==='bridge'){
          carts.forEach(({counter,radius})=>counter.setText(radius===Math.min(...s.sizes)?'Проехал':'Не влез'));
        }
        await sleep(sc,400);
      }};
    }
    case 'liquid':
      return liquidStage(sc, gfx, s.mode);
    case 'pulley': {
      const frame = gfx();
      frame.fillStyle(WOOD).fillRect(740, 190, 240, 18).lineStyle(3, INK).strokeRect(740, 190, 240, 18);
      frame.lineStyle(8, INK).lineBetween(860, 208, 860, 240);
      const wheel = gfx(860, 250);
      wheel.fillStyle(0xadb5bd).fillCircle(0, 0, 36).lineStyle(4, INK).strokeCircle(0, 0, 36).fillStyle(INK).fillCircle(0, 0, 6);
      wheel.lineStyle(3, INK).lineBetween(-30, 0, 30, 0);
      const rope = gfx();
      const pail = gfx(896, 440);
      bucket(pail);
      const hd = gfx();
      const arrow = gfx();
      straightArrow(arrow, 780, 400, false);
      let t = 0;
      const draw = () => {
        rope.clear().lineStyle(5, 0x7f5539);
        rope.beginPath().arc(860, 250, 36, Math.PI, 0).strokePath();
        rope.lineBetween(824, 250, 824, 400 + t * 110);
        rope.lineBetween(896, 250, 896, 420 - t * 110);
        pail.y = 440 - t * 110;
        hd.clear();
        hand(hd, 824, 410 + t * 110);
      };
      draw();
      return {
        observe: async () => {
          arrow.destroy();
          const o = { v: 0 };
          await tween(sc, { targets: o, v: 1, duration: 1600, ease: 'Sine.easeInOut', onUpdate: () => ((t = o.v), draw()) });
          await sleep(sc, 400);
        },
      };
    }
  }
}

const WATER = 0x48cae4;
const OIL = 0xffd166;

/** A glass, open at the top, bottom at y = 0, filled to `level` px. */
function glass(g: G, x: number, w: number, h: number, level: number, color = WATER) {
  if (level > 0) g.fillStyle(color, 0.9).fillRect(x - w / 2 + 3, -level, w - 6, level);
  g.lineStyle(5, 0xffffff, 0.9).beginPath().moveTo(x - w / 2, -h).lineTo(x - w / 2, 0).lineTo(x + w / 2, 0).lineTo(x + w / 2, -h).strokePath();
}

/** Teapot: body x 0..160, spout on the right; water stands at `body` in the pot and `spout` in the spout (px from the bottom). */
function teapot(g: G, body: number, spout: number) {
  g.fillStyle(WATER, 0.9).fillRect(3, -body, 154, body);
  g.lineStyle(14, WATER, 0.9);
  if (spout > 0) g.lineBetween(178, -6, 178, -Math.min(spout, 150));
  g.lineStyle(5, 0xffffff, 0.9).strokeRect(0, -150, 160, 150);
  g.lineStyle(5, 0xffffff, 0.9).beginPath().moveTo(160, -12).lineTo(186, -12).lineTo(186, -170).strokePath();
  g.beginPath().moveTo(160, -2).lineTo(170, -2).lineTo(170, -170).strokePath();
  g.lineStyle(8, 0xffffff, 0.9).beginPath().arc(-6, -80, 40, Math.PI * 0.5, Math.PI * 1.5).strokePath();
}

function liquidStage(sc: Phaser.Scene, gfx: (x?: number, y?: number) => G, mode: 'conserve' | 'vessels' | 'oil' | 'holes'): Stage {
  if (mode === 'conserve') {
    // tall narrow glass on the left, wide bowl on the right, the same water
    const g = gfx(0, 460);
    glass(g, 700, 70, 220, 180);
    glass(g, 1020, 260, 90, 48);
    return {
      observe: async () => {
        // pour each into an identical glass: the levels come out equal
        const o = { t: 0 };
        await tween(sc, {
          targets: o,
          t: 1,
          duration: 1800,
          ease: 'Sine.easeInOut',
          onUpdate: () => {
            // first the tall glass and the bowl empty, then two same glasses fill up in their places
            g.clear();
            const a = Math.min(1, o.t * 2);
            const c = Math.max(0, o.t * 2 - 1);
            if (o.t < 0.5) {
              glass(g, 700, 70, 220, 180 * (1 - a));
              glass(g, 1020, 260, 90, 48 * (1 - a));
            } else {
              glass(g, 700, 110, 160, 114 * c);
              glass(g, 1020, 110, 160, 114 * c);
            }
          },
        });
        g.lineStyle(4, 0x38b000).lineBetween(630, -114, 1090, -114);
        await sleep(sc, 400);
      },
    };
  }
  if (mode === 'vessels') {
    const g = gfx(740, 460);
    teapot(g, 30, 30);
    const jug = gfx(0, 0);
    return {
      observe: async () => {
        const o = { t: 0 };
        await tween(sc, {
          targets: o,
          t: 1,
          duration: 2000,
          onUpdate: () => {
            const lv = 30 + 80 * o.t;
            g.clear();
            teapot(g, lv, lv);
            jug.clear().lineStyle(10, WATER).lineBetween(780, 250, 780, 460 - lv);
          },
        });
        jug.clear();
        g.lineStyle(4, 0x38b000).lineBetween(-20, -110, 220, -110);
        await sleep(sc, 400);
      },
    };
  }
  if (mode === 'oil') {
    const g = gfx(0, 470);
    glass(g, CX, 220, 240, 110);
    const bottle = gfx(CX + 60, 210);
    bottle.fillStyle(OIL).fillRoundedRect(-18, -40, 36, 60, 8).fillRect(-7, 20, 14, 18).lineStyle(3, INK).strokeRoundedRect(-18, -40, 36, 60, 8);
    return {
      observe: async () => {
        // drops fall in, sink a little and come back up into a yellow layer on top
        const drops = Array.from({ length: 6 }, (_, i) => gfx(CX - 60 + i * 24, 250).fillStyle(OIL).fillCircle(0, 0, 11));
        await Promise.all(drops.map((d, i) => tween(sc, { targets: d, y: 420 - (i % 3) * 20, duration: 500 + i * 80, ease: 'Quad.easeIn' })));
        await Promise.all(drops.map((d, i) => tween(sc, { targets: d, y: 350, duration: 700 + i * 60, ease: 'Sine.easeOut' })));
        drops.forEach((d) => d.destroy());
        g.fillStyle(OIL, 0.95).fillRect(CX - 107, -134, 214, 24);
        await sleep(sc, 500);
      },
    };
  }
  // holes: a bottle with three holes; compare speeds over the same time interval
  const g = gfx(640, 470);
  g.fillStyle(WATER, 0.85).fillRect(-57, -230, 114, 230);
  g.lineStyle(5, 0xffffff, 0.9).strokeRect(-60, -240, 120, 240);
  const hs = [190, 120, 50];
  hs.forEach((h) => g.fillStyle(INK).fillCircle(60, -h, 7));
  const jets = gfx(640, 470);
  return {
    observe: async () => {
      const o = { t: 0 };
      await tween(sc, {
        targets: o,
        t: 1,
        duration: 1600,
        onUpdate: () => {
          jets.clear().lineStyle(8, WATER);
          hs.forEach((h) => {
            const reach = 2 * Math.sqrt((230 - h) * 50) * o.t; // deeper hole → stronger jet
            jets.beginPath().moveTo(62, -h);
            for (let k = 1; k <= 12; k++) {
              const x = (reach * k) / 12;
              const fall = x * x / (4 * (230 - h));
              jets.lineTo(62 + x, -h + fall);
            }
            jets.strokePath();
          });
        },
      });
      await sleep(sc, 500);
    },
  };
}

function liquidIcon(g: G, mode: 'conserve' | 'vessels' | 'oil' | 'holes', v: string) {
  g.y += 45;
  if (mode === 'conserve') {
    if (v === 'same') {
      g.lineStyle(10, 0x2a9d8f).lineBetween(-30, -60, 30, -60).lineBetween(-30, -36, 30, -36);
      return;
    }
    const w = v === 'tall' ? 40 : 130;
    const h = v === 'tall' ? 100 : 45;
    const lv = v === 'tall' ? 80 : 26;
    g.fillStyle(WATER).fillRect(-w / 2 + 3, -lv, w - 6, lv);
    g.lineStyle(5, INK).beginPath().moveTo(-w / 2, -h).lineTo(-w / 2, 0).lineTo(w / 2, 0).lineTo(w / 2, -h).strokePath();
    return;
  }
  if (mode === 'vessels') {
    const spout = v === 'low' ? 18 : v === 'same' ? 55 : 92;
    g.x -= 10;
    g.fillStyle(WATER).fillRect(-60, -55, 80, 55);
    g.lineStyle(16, WATER).lineBetween(44, -4, 44, -spout);
    g.lineStyle(4, INK).strokeRect(-62, -95, 84, 95);
    g.beginPath().moveTo(22, -8).lineTo(34, -8).lineTo(34, -104).strokePath();
    g.beginPath().moveTo(22, 0).lineTo(54, 0).lineTo(54, -104).strokePath();
    // the pot's water line carried over to the spout
    for (let x = 22; x < 70; x += 10) g.lineStyle(2, RED).lineBetween(x, -55, x + 5, -55);
    return;
  }
  if (mode === 'oil') {
    g.fillStyle(WATER).fillRect(-42, -90, 84, 90);
    if (v === 'top') g.fillStyle(OIL).fillRect(-42, -104, 84, 20);
    else if (v === 'bottom') g.fillStyle(OIL).fillRect(-42, -20, 84, 20);
    else for (let i = 0; i < 9; i++) g.fillStyle(OIL).fillCircle(-30 + (i % 3) * 30, -20 - Math.floor(i / 3) * 30, 8);
    g.lineStyle(4, INK).beginPath().moveTo(-45, -112).lineTo(-45, 0).lineTo(45, 0).lineTo(45, -112).strokePath();
    return;
  }
  const hs: Record<string, number> = { high: 85, mid: 55, low: 22 };
  g.fillStyle(WATER).fillRect(-30, -100, 60, 100);
  g.lineStyle(4, INK).strokeRect(-32, -104, 64, 104);
  for (const k of Object.keys(hs)) g.fillStyle(k === v ? RED : INK).fillCircle(32, -hs[k]!, k === v ? 9 : 5);
  g.lineStyle(6, WATER).lineBetween(40, -hs[v]!, 80, -hs[v]! + 10);
}

function straightArrowSide(g: G, x: number, y: number) {
  g.lineStyle(6, 0xffffff, 0.8).lineBetween(x, y, x + 40, y);
  g.fillStyle(0xffffff, 0.8).fillTriangle(x + 52, y, x + 38, y - 10, x + 38, y + 10);
}

function drawOpt(g: G, o: Opt) {
  switch (o.t) {
    case 'turn':
      arcArrow(g, 0, 0, 42, o.dir, INK, 10);
      break;
    case 'side':
      miniSeesaw(g, o.side);
      break;
    case 'car':
      carShape(g, o.lane === 0 ? RED : BLUE, 1.6);
      break;
    case 'item':
      drawItem(g, o.item, o.big ? 1.2 : 1);
      break;
    case 'wrench': {
      const L = wrenchShape(g, o.len, 0.7);
      g.x -= (L + 10 * 0.7 - 26 * 0.7) / 2;
      break;
    }
    case 'hand': {
      const L = wrenchShape(g, 3, 0.7);
      g.x -= (L + 10 * 0.7 - 26 * 0.7) / 2;
      hand(g, o.at === 'near' ? 44 : L - 6, 0, 0.9);
      break;
    }
    case 'wheel': {
      const col=o.lane===0?0xd95d47:0x398ac1;
      g.fillStyle(col).fillRoundedRect(-80,-65,160,20,6);
      wheelShape(g,'circle',o.radius);
      g.fillStyle(0xf4bc53).fillCircle(o.offset,0,7);
      break;
    }
    case 'shape':
      wheelShape(g, o.shape, 42);
      break;
    case 'liq':
      liquidIcon(g, o.mode, o.v);
      break;
    case 'bucket':
      g.x -= 30;
      bucket(g);
      straightArrow(g, 62, 0, o.dir === 'up', o.dir === 'up' ? 0x38b000 : RED, 70);
      break;
  }
}

// ---------- the round in the pit stop ----------

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return parseMech(raw ? (JSON.parse(raw) as unknown) : null);
  } catch {
    return parseMech(null);
  }
}

/**
 * Two puzzles from the mechanic between the push-ups and the maze. Each one
 * fills one more piece of the repair bar.
 */
export async function mechanicTasks(host: Host, run: number, add: Add, progress: () => void): Promise<boolean> {
  const sc = host.scene;
  const p = load();
  const kinds: MechKind[] = chooseKinds(p, host.rng);
  const oks: boolean[] = [];
  const ms: number[] = [];
  const padDone = pushPadMode(sc, 'focus');
  try {
    for (let i = 0; i < kinds.length; i++) {
      const pz = makePuzzle(kinds[i]!, p.level, host.rng);
      const res = await one(host, run, add, pz, i === 0);
      if (!res) return false;
      oks.push(res.ok);
      ms.push(res.ms);
      analytics.log('race', 'mech.answer', { kind: pz.kind, level: pz.level, ok: res.ok, ms: res.ms });
      progress();
    }
  } finally {
    padDone();
  }
  const d = nextLevelSmart('race-mech', p.level, { right: oks.filter(Boolean).length, total: oks.length, ms }, MECH_RULES);
  const next = recordStop(p, kinds, oks, d.level);
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(next));
  } catch {
    /* private mode */
  }
  analytics.log('race', 'mech.stop', { level: p.level, newLevel: d.level, right: oks.filter(Boolean).length, total: oks.length });
  return host.alive(run);
}

export async function one(host: Pick<Host, 'scene' | 'alive' | 'talk' | 'ru' | 'wait' | 'beep'>, run: number, add: Add, pz: Puzzle, first?: boolean, signal?: AbortSignal): Promise<{ ok: boolean; ms: number } | undefined> {
  const sc = host.scene;
  const stage: Phaser.GameObjects.GameObject[] = [];
  const st: Add = (g) => {
    stage.push(add(g));
    return g;
  };
  const clear = () => stage.forEach((g) => g.destroy());
  st(sc.add.rectangle(CX, 340, 780, 300, 0x1d2d50, 1).setStrokeStyle(3, 0xffffff, 0.35));
  const pic = buildStage(sc, st, pz.setup);

  // answer cards
  const n = pz.options.length;
  const cw = n === 3 ? 230 : 260;
  const cards = pz.options.map((o, i) => {
    const x = CX + (i - (n - 1) / 2) * (cw + 24);
    const bg = sc.add.graphics();
    bg.fillStyle(0xfffaf0).fillRoundedRect(-cw / 2, -80, cw, 160, 18);
    const ring = sc.add.graphics();
    const ic = sc.add.graphics();
    drawOpt(ic, o);
    const c = st(sc.add.container(x, 600, [bg, ic, ring]).setSize(cw, 160).setInteractive({ useHandCursor: true }));
    if(o.t==='wheel') c.setData('wheelLane',o.lane);
    const mark = (color: number) => ring.clear().lineStyle(8, color).strokeRoundedRect(-cw / 2, -80, cw, 160, 18);
    mark(0x8d99ae);
    return { c, mark };
  });

  let ready = false;
  let picked!: (i: number) => void;
  const choice = new Promise<number>((r) => (picked = r));
  cards.forEach((card, i) =>
    card.c.on('pointerdown', () => {
      if (!ready) return;
      ready = false;
      picked(i);
    }),
  );
  const onKey = (e: KeyboardEvent) => {
    const k = ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].indexOf(e.code) % 3;
    if (k >= 0 && k < n && ready) {
      ready = false;
      picked(k);
    }
  };
  sc.input.keyboard?.on('keydown', onKey);
  const off = () => sc.input.keyboard?.off('keydown', onKey);

  if (first && !(await host.talk(host.ru('raccoon.race.mech.intro')))) return off(), undefined;
  if (first === false && !(await host.talk(host.ru('raccoon.race.mech.next')))) return off(), undefined;
  if (!(await host.talk(host.ru(pz.q)))) return off(), undefined;
  const t0 = sc.time.now;
  ready = true;
  for(const card of cards)card.c.setData('answerReady',true);
  const cancel = () => picked(-1);
  sc.events.once('shutdown', cancel);
  signal?.addEventListener('abort',cancel,{once:true});
  if(signal?.aborted)cancel();
  const i = await choice;
  sc.events.off('shutdown', cancel);
  signal?.removeEventListener('abort',cancel);
  off();
  if (i < 0 || !host.alive(run)) return undefined;
  const ms = Math.round(sc.time.now - t0);
  const ok = i === pz.answer;
  cards[i]!.mark(ok ? 0x38b000 : 0xf77f00);
  host.beep(ok ? [659, 880] : [330], 0.1);
  if (!(await host.talk(host.ru(ok ? 'raccoon.race.mech.right' : 'raccoon.race.mech.check')))) return undefined;
  await pic.observe(pz.options[i]!);
  if (!host.alive(run)) return undefined;
  cards[pz.answer]!.mark(0x38b000);
  if (!ok) sc.tweens.add({ targets: cards[pz.answer]!.c, scale: 1.08, yoyo: true, repeat: 2, duration: 220 });
  if (!(await host.talk(host.ru(pz.why)))) return undefined;
  const word = st(sc.add.text(230, 250, '', { fontFamily: FONT, fontSize: '44px', color: '#ffd166', fontStyle: 'bold', stroke: '#14213d', strokeThickness: 8 }).setOrigin(0.5).setDepth(3300));
  word.setText(englishText(pz.en));
  if (!(await host.talk(english(pz.en)))) return undefined;
  if (!(await host.wait(500, run))) return undefined;
  clear();
  return { ok, ms };
}

const EN_TEXT: Record<string, string> = { water: 'water', oil: 'oil', 'race.up': 'Up!', 'mech.floats': 'It floats!', 'mech.sinks': 'It sinks!' };
const englishText = (id: string) => EN_TEXT[id] ?? id;
