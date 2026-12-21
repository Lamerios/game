import { int, pick, shuffle, type Rng } from '../common/rng';

/**
 * «Задача механика»: while the raccoon fixes the car in the pit stop (or the
 * plane in the hangar), the child solves small puzzles on mechanics and basic
 * physics. Predict → observe → explain: the child picks an answer, then the
 * picture plays out what really happens, then the raccoon says why. A wrong
 * guess is not punished, the animation is the lesson.
 *
 * Pure logic here (what to ask, what is right); drawing and animation are in
 * mechanicStage.ts.
 */

export type MechKind = 'gears' | 'seesaw' | 'ramp' | 'float' | 'magnet' | 'wrench' | 'wheels' | 'pulley' | 'liquid';

export const KINDS: readonly MechKind[] = ['gears', 'seesaw', 'ramp', 'float', 'magnet', 'wrench', 'wheels', 'pulley', 'liquid'];

/** Which puzzles exist on each level (1 easy … 3 hard). */
export const KINDS_AT: Record<number, readonly MechKind[]> = {
  1: KINDS,
  2: ['gears', 'seesaw', 'ramp', 'float', 'magnet', 'wrench', 'wheels', 'liquid'],
  3: ['gears', 'seesaw', 'ramp', 'float', 'magnet', 'wrench', 'wheels', 'liquid'],
};

export const MAX_LEVEL = 3;
/** Puzzles in one pit stop. */
export const PER_STOP = 2;

/** Things that go into water or under a magnet. */
export type Item = 'log' | 'ball' | 'duck' | 'leaf' | 'nail' | 'stone' | 'key' | 'anchor' | 'nut';
export const FLOATS: Record<Item, boolean> = { log: true, ball: true, duck: true, leaf: true, nail: false, stone: false, key: false, anchor: false, nut: false };
export const IRON: Record<Item, boolean> = { log: false, ball: false, duck: false, leaf: false, nail: true, stone: false, key: true, anchor: true, nut: true };

/** One weight on the seesaw side: how many blocks, how far from the middle (1–3). */
export interface Load {
  w: number;
  d: number;
}

export type Side = 'left' | 'right' | 'even';
export type Turn = 1 | -1; // 1 = clockwise

export type Setup =
  | { kind: 'gears'; n: number; first: Turn; sizes: number[] }
  | { kind: 'seesaw'; left: Load; right: Load }
  | { kind: 'ramp'; mode: 'height' | 'sand' | 'ice'; /** lane 0 is the red car (top), lane 1 the blue one */ better: 0 | 1 }
  | { kind: 'float'; items: Item[]; ask: 'float' | 'sink'; big: boolean[] }
  | { kind: 'magnet'; items: Item[]; ask: 'pull' | 'not' }
  | { kind: 'wrench'; mode: 'length' | 'hand'; lengths: number[] }
  | { kind: 'wheels'; mode: WheelMode; sizes: [number, number]; offsets: [number, number] }
  | { kind: 'pulley' }
  | { kind: 'liquid'; mode: LiquidMode };

/**
 * Liquids (Nikita, 2026-12-20): conserve — the same water in a tall glass and a wide bowl
 * (Piaget's conservation task, right for 6–7); vessels — water in a teapot spout stands
 * level with the pot; oil — oil goes up on water; holes — the lowest hole squirts farthest.
 */
export const WHEEL_MODES = ['distance','axle','turns','bridge'] as const;
export type WheelMode = typeof WHEEL_MODES[number];
export function wheelAnswer(mode: WheelMode,sizes: readonly number[],offsets: readonly number[]): number {
  return mode==='axle' ? offsets.indexOf(0) : mode==='distance' ? sizes.indexOf(Math.max(...sizes)) : sizes.indexOf(Math.min(...sizes));
}
export type LiquidMode = 'conserve' | 'vessels' | 'oil' | 'holes';
export const LIQUID_OPTS: Record<LiquidMode, readonly string[]> = {
  conserve: ['tall', 'same', 'wide'],
  vessels: ['low', 'same', 'high'],
  oil: ['top', 'mix', 'bottom'],
  holes: ['high', 'mid', 'low'],
};
export const LIQUID_ANSWER: Record<LiquidMode, string> = { conserve: 'same', vessels: 'same', oil: 'top', holes: 'low' };

/** What a card shows. */
export type Opt =
  | { t: 'turn'; dir: Turn }
  | { t: 'side'; side: Side }
  | { t: 'car'; lane: 0 | 1 }
  | { t: 'item'; item: Item; big?: boolean }
  | { t: 'wrench'; len: number }
  | { t: 'hand'; at: 'near' | 'end' }
  | { t: 'shape'; shape: 'circle' | 'square' | 'triangle' }
  | { t: 'wheel'; lane: 0 | 1; radius:number; offset:number }
  | { t: 'bucket'; dir: 'up' | 'down' }
  | { t: 'liq'; mode: LiquidMode; v: string };

export interface Puzzle {
  kind: MechKind;
  level: number;
  setup: Setup;
  options: Opt[];
  answer: number;
  /** Question line id. */
  q: string;
  /** Explanation line id (after the animation). */
  why: string;
  /** English word or short sentence said at the end. */
  en: string;
}

const P = `raccoon.race.mech.`;

/** Direction of gear `i` (0-based) when the first one turns `first`: neighbours turn opposite ways. */
export const gearTurn = (first: Turn, i: number): Turn => (i % 2 === 0 ? first : (-first as Turn));

/** Which way the seesaw goes: the side that presses more (weight × distance) goes down. */
export function seesawSide(left: Load, right: Load): Side {
  const l = left.w * left.d;
  const r = right.w * right.d;
  return l === r ? 'even' : l > r ? 'left' : 'right';
}

/** Puts the right option among the others in a random place. */
function withAnswer(rng: Rng, right: Opt, wrong: Opt[]): { options: Opt[]; answer: number } {
  const options = shuffle(rng, [right, ...wrong]);
  return { options, answer: options.indexOf(right) };
}

/** A fixed-order set of options (left/right/even, cw/ccw read better in order). */
function fixed(options: Opt[], ok: (o: Opt) => boolean) {
  return { options, answer: options.findIndex(ok) };
}

export function makePuzzle(kind: MechKind, level: number, rng: Rng, liquidMode?: LiquidMode, wheelMode?: WheelMode): Puzzle {
  const L = Math.max(1, Math.min(MAX_LEVEL, level));
  switch (kind) {
    case 'gears': {
      const n = L === 1 ? 2 : L === 2 ? 3 : int(rng, 4, 5);
      const first: Turn = rng() < 0.5 ? 1 : -1;
      const sizes = Array.from({ length: n }, (_, i) => (L === 3 ? pick(rng, [38, 48, 58]) : i % 2 ? 44 : 58));
      const last = gearTurn(first, n - 1);
      const setup: Setup = { kind, n, first, sizes };
      return { kind, level: L, setup, ...fixed([{ t: 'turn', dir: 1 }, { t: 'turn', dir: -1 }], (o) => o.t === 'turn' && o.dir === last), q: `${P}gears.q`, why: `${P}gears.why`, en: 'gear' };
    }
    case 'seesaw': {
      let left: Load;
      let right: Load;
      if (L === 1) {
        // same distance, different weight
        const d = int(rng, 2, 3);
        const [a, b] = shuffle(rng, [1, int(rng, 2, 3)]);
        left = { w: a!, d };
        right = { w: b!, d };
      } else if (L === 2) {
        // same weight, different distance
        const w = int(rng, 1, 2);
        const [a, b] = shuffle(rng, [1, 3]);
        left = { w, d: a! };
        right = { w, d: b! };
      } else {
        // weight against distance; a third of the time they balance
        const pairs: [Load, Load][] = rng() < 0.4
          ? [[{ w: 2, d: 1 }, { w: 1, d: 2 }], [{ w: 3, d: 1 }, { w: 1, d: 3 }]]
          : [[{ w: 2, d: 1 }, { w: 1, d: 3 }], [{ w: 3, d: 1 }, { w: 1, d: 2 }], [{ w: 2, d: 2 }, { w: 3, d: 1 }], [{ w: 1, d: 3 }, { w: 2, d: 2 }]];
        const [x, y] = pick(rng, pairs);
        [left, right] = rng() < 0.5 ? [x, y] : [y, x];
      }
      const side = seesawSide(left, right);
      const opts: Opt[] = [{ t: 'side', side: 'left' }, { t: 'side', side: 'right' }];
      if (L === 3) opts.splice(1, 0, { t: 'side', side: 'even' });
      const why = L === 1 ? 'seesaw.why1' : L === 2 ? 'seesaw.why2' : side === 'even' ? 'seesaw.even' : 'seesaw.why3';
      return { kind, level: L, setup: { kind, left, right }, ...fixed(opts, (o) => o.t === 'side' && o.side === side), q: `${P}${L === 3 ? 'seesaw.q3' : 'seesaw.q'}`, why: P + why, en: 'seesaw' };
    }
    case 'ramp': {
      const mode = L === 1 ? 'height' : L === 2 ? 'sand' : 'ice';
      const better: 0 | 1 = rng() < 0.5 ? 0 : 1;
      const right: Opt = { t: 'car', lane: better };
      const options: Opt[] = [{ t: 'car', lane: 0 }, { t: 'car', lane: 1 }];
      return { kind, level: L, setup: { kind, mode, better }, options, answer: options.findIndex((o) => o.t === 'car' && o.lane === right.lane), q: `${P}ramp.q.${mode}`, why: `${P}ramp.why.${mode}`, en: mode === 'height' ? 'ramp' : mode };
    }
    case 'float': {
      const floats = (['log', 'ball', 'duck', 'leaf'] as Item[]);
      const sinks = (['nail', 'stone', 'key', 'anchor'] as Item[]);
      if (L === 3) {
        // a big floating thing against a small sinking one: size does not decide
        const items = shuffle(rng, [pick(rng, ['log', 'ball'] as Item[]), pick(rng, ['nail', 'key'] as Item[]), pick(rng, ['leaf', 'duck'] as Item[])]);
        const big = items.map((it) => it === 'log' || it === 'ball');
        const answer = items.findIndex((it) => !FLOATS[it]);
        return { kind, level: L, setup: { kind, items, ask: 'sink', big }, options: items.map((item, i) => ({ t: 'item', item, big: big[i] })), answer, q: `${P}float.q.sink`, why: `${P}float.why3`, en: 'mech.sinks' };
      }
      const ask: 'float' | 'sink' = L === 1 ? 'float' : rng() < 0.5 ? 'float' : 'sink';
      const [mine, other] = ask === 'float' ? [floats, sinks] : [sinks, floats];
      const right = pick(rng, mine);
      const wrong = shuffle(rng, other).slice(0, L === 1 ? 1 : 2);
      const items = shuffle(rng, [right, ...wrong]);
      return { kind, level: L, setup: { kind, items, ask, big: items.map(() => false) }, options: items.map((item) => ({ t: 'item', item })), answer: items.indexOf(right), q: `${P}float.q.${ask}`, why: `${P}float.why`, en: ask === 'float' ? 'mech.floats' : 'mech.sinks' };
    }
    case 'magnet': {
      const iron = (['nail', 'nut', 'key', 'anchor'] as Item[]);
      const not = (['log', 'ball', 'duck', 'leaf'] as Item[]);
      const ask: 'pull' | 'not' = L === 3 ? 'not' : 'pull';
      const items = L === 1
        ? shuffle(rng, [pick(rng, iron), pick(rng, not)])
        : L === 2
          ? shuffle(rng, [pick(rng, iron), ...shuffle(rng, not).slice(0, 2)])
          : shuffle(rng, [...shuffle(rng, iron).slice(0, 2), pick(rng, not)]);
      const answer = items.findIndex((it) => IRON[it] === (ask === 'pull'));
      return { kind, level: L, setup: { kind, items, ask }, options: items.map((item) => ({ t: 'item', item })), answer, q: `${P}magnet.q.${ask}`, why: `${P}magnet.why`, en: 'magnet' };
    }
    case 'wrench': {
      if (L === 3) {
        const r = withAnswer(rng, { t: 'hand', at: 'end' }, [{ t: 'hand', at: 'near' }]);
        return { kind, level: L, setup: { kind, mode: 'hand', lengths: [3] }, ...r, q: `${P}wrench.q.hand`, why: `${P}wrench.why.hand`, en: 'wrench' };
      }
      const lengths = L === 1 ? [1, 3] : [1, 2, 3];
      const options: Opt[] = shuffle(rng, lengths).map((len) => ({ t: 'wrench', len }));
      return { kind, level: L, setup: { kind, mode: 'length', lengths }, options, answer: options.findIndex((o) => o.t === 'wrench' && o.len === 3), q: `${P}wrench.q`, why: `${P}wrench.why`, en: 'wrench' };
    }
    case 'wheels': {
      const mode=wheelMode ?? (L===1?pick(rng,['distance','axle'] as const):L===2?pick(rng,['distance','turns','bridge'] as const):pick(rng,WHEEL_MODES));
      const small=pick(rng,[22,25,28]), large=small+pick(rng,[12,15,18]);
      const swap=rng()<0.5;
      const sizes:[number,number]=mode==='axle'?[34,34]:swap?[large,small]:[small,large];
      const offsets:[number,number]=mode==='axle'?(swap?[15,0]:[0,15]):[0,0];
      const options:Opt[] = ([0,1] as const).map(lane=>({t:'wheel',lane,radius:sizes[lane],offset:offsets[lane]}));
      return { kind, level:L, setup:{kind,mode,sizes,offsets},options,answer:wheelAnswer(mode,sizes,offsets),q:P+'wheels.'+mode+'.q',why:P+'wheels.'+mode+'.why',en:'wheel' };
    }
    case 'liquid': {
      const mode: LiquidMode = liquidMode ?? (L === 1 ? 'conserve' : L === 2 ? pick(rng, ['conserve', 'vessels', 'oil'] as const) : pick(rng, ['vessels', 'oil', 'holes'] as const));
      const options: Opt[] = LIQUID_OPTS[mode].map((v) => ({ t: 'liq', mode, v }));
      return { kind, level: L, setup: { kind, mode }, ...fixed(options, (o) => o.t === 'liq' && o.v === LIQUID_ANSWER[mode]), q: `${P}liquid.q.${mode}`, why: `${P}liquid.why.${mode}`, en: mode === 'oil' ? 'oil' : 'water' };
    }
    case 'pulley': {
      const options: Opt[] = [{ t: 'bucket', dir: 'up' }, { t: 'bucket', dir: 'down' }];
      return { kind, level: L, setup: { kind }, options, answer: 0, q: `${P}pulley.q`, why: `${P}pulley.why`, en: 'race.up' };
    }
  }
}

// ---------- progress ----------

export interface MechProgress {
  level: number;
  /** How many times each kind was asked. */
  seen: Partial<Record<MechKind, number>>;
  /** Kinds of the last pit stop, not repeated right away. */
  last: MechKind[];
  right: number;
  total: number;
}

export const STORE_KEY = 'mechanic-progress';
/** Artemiy already knows a lot about cars; level 1 is for the very first look. */
export const START_LEVEL = 2;

export function parseMech(raw: unknown): MechProgress {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<MechProgress>;
  const level = typeof o.level === 'number' && o.level >= 1 && o.level <= MAX_LEVEL ? Math.round(o.level) : START_LEVEL;
  const seen: Partial<Record<MechKind, number>> = {};
  if (o.seen && typeof o.seen === 'object') for (const k of KINDS) if (typeof o.seen[k] === 'number') seen[k] = o.seen[k];
  const last = Array.isArray(o.last) ? o.last.filter((k): k is MechKind => KINDS.includes(k)) : [];
  return { level, seen, last, right: Number(o.right) || 0, total: Number(o.total) || 0 };
}

/** The kinds for this pit stop: never twice in one stop, not the last stop's, least seen first. */
export function chooseKinds(p: MechProgress, rng: Rng, count = PER_STOP): MechKind[] {
  const pool = [...KINDS_AT[p.level]!];
  const fresh = pool.filter((k) => !p.last.includes(k));
  const from = fresh.length >= count ? fresh : pool;
  // shuffle first so equally-seen kinds come in random order, then least seen first
  return shuffle(rng, from)
    .sort((a, b) => (p.seen[a] ?? 0) - (p.seen[b] ?? 0))
    .slice(0, count);
}

export function recordStop(p: MechProgress, kinds: MechKind[], oks: boolean[], level: number): MechProgress {
  const seen = { ...p.seen };
  kinds.forEach((k) => (seen[k] = (seen[k] ?? 0) + 1));
  return { level, seen, last: kinds, right: p.right + oks.filter(Boolean).length, total: p.total + oks.length };
}

/** Smart-level rules: two right in one stop → up; both wrong → down. */
export const MECH_RULES = { maxLevel: MAX_LEVEL, minLevel: 1, up: 0.9, down: 0.4, drop: 0, maxJump: 1, skipStreak: 99 };
