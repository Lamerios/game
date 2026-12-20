/**
 * «Опыты Болтика» physics (plan v1, P01–P07): pure functions, no Phaser.
 * Every experiment compares two choices; the model says which one does the
 * job — never the stored answer (tests check the stored answers against it).
 *
 * Ideal models, as in the plan: a cart without losses on a ramp, a weightless
 * lever, gears without slip, an ideal rope, an incompressible liquid.
 */
import type { Rng } from '../common/rng';

export const G = 9.8;
export type Side = 0 | 1;
export type Turn = 'cw' | 'ccw';

export type Lab =
  | { id: string; model: 'incline'; kind: 'finish'; length: number; angles: [number, number] }
  | { id: string; model: 'incline'; kind: 'height'; length: number; opponent: number; angles: [number, number] }
  | { id: string; model: 'lever'; kind: 'balance' | 'lift'; load: number; loadArm: number; effort: number; arms: [number, number] }
  | { id: string; model: 'gears'; kind: 'direction' | 'idler'; teeth: number[]; input: Turn; choices: [Turn, Turn] }
  | { id: string; model: 'gears'; kind: 'speed'; teeth: [number, number]; input: Turn }
  | { id: string; model: 'pulley'; kind: 'force'; weight: number; effort: number; strands: [number, number] }
  | { id: string; model: 'pulley'; kind: 'travel'; weight: number; effort: number; pull: number; strands: [number, number] }
  | { id: string; model: 'hydraulic'; kind: 'travel' | 'force' | 'design'; areaIn: number; areaOut: [number, number]; stroke: number; forceIn: number; weight: number; target?: number };

export type Kind = `${Lab['model']}.${Lab['kind']}`;
export const kindOf = (l: Lab) => `${l.model}.${l.kind}` as Kind;

/** Time to roll `length` down a ramp of `deg` degrees from rest. */
export const rampTime = (length: number, deg: number) => Math.sqrt((2 * length) / (G * Math.sin((deg * Math.PI) / 180)));
/** Distance rolled after `t` seconds (stops at the end). */
export const rampDist = (length: number, deg: number, t: number) => Math.min(length, 0.5 * G * Math.sin((deg * Math.PI) / 180) * t * t);

/** Turn of gear `i` when the first turns `input`: neighbours turn opposite ways. */
export const gearTurn = (input: Turn, i: number): Turn => (i % 2 === 0 ? input : input === 'cw' ? 'ccw' : 'cw');
/** Speed of gear `i` relative to the first (turns per turn of the first), sign = same way. */
export function gearSpeed(teeth: readonly number[], i: number): number {
  let w = 1;
  for (let k = 1; k <= i; k++) w = (-w * teeth[k - 1]!) / teeth[k]!;
  return w;
}

/** Hydraulic lift: does the output push harder than the weight, and how high it goes. Equal = no lift (from rest). */
export function hydraulic(areaIn: number, areaOut: number, stroke: number, forceIn: number, weight: number) {
  const force = (forceIn * areaOut) / areaIn;
  const lifts = force > weight;
  return { force, lifts, height: lifts ? (stroke * areaIn) / areaOut : 0, inTravel: lifts ? stroke : 0 };
}

/** Pulley: n carrying strands hold n × effort; the hook goes pull / n. */
export function pulley(strands: number, effort: number, weight: number, pull = 0) {
  const lifts = strands * effort > weight;
  return { lifts, height: lifts ? pull / strands : 0 };
}

/** Lever: moments on each side; > lifts, = balance. */
export const moment = (force: number, arm: number) => force * arm;

/** What happens on each side: `ok` = this choice does the job; `value` for the picture (time, height, speed…). */
export interface Outcome {
  ok: [boolean, boolean];
  value: [number, number];
}

export function simulate(l: Lab): Outcome {
  switch (l.model) {
    case 'incline': {
      const t = l.angles.map((a) => rampTime(l.length, a)) as [number, number];
      if (l.kind === 'finish') return { ok: [t[0] < t[1], t[1] < t[0]], value: t };
      const t0 = rampTime(l.length, l.opponent);
      return { ok: [t[0] < t0, t[1] < t0], value: t };
    }
    case 'lever': {
      const need = moment(l.load, l.loadArm);
      const m = l.arms.map((r) => moment(l.effort, r)) as [number, number];
      return { ok: l.kind === 'balance' ? [m[0] === need, m[1] === need] : [m[0] > need, m[1] > need], value: m };
    }
    case 'gears': {
      if (l.kind === 'speed') {
        const s = [1, Math.abs(gearSpeed(l.teeth, 1))] as [number, number];
        return { ok: [s[0] > s[1], s[1] > s[0]], value: s };
      }
      const last = gearTurn(l.input, l.teeth.length - 1);
      return { ok: [l.choices[0] === last, l.choices[1] === last], value: [0, 0] };
    }
    case 'pulley': {
      const r = l.strands.map((n) => pulley(n, l.effort, l.weight, l.kind === 'travel' ? l.pull : 0));
      if (l.kind === 'force') return { ok: [r[0]!.lifts, r[1]!.lifts], value: [l.strands[0] * l.effort, l.strands[1] * l.effort] };
      const h = [r[0]!.height, r[1]!.height] as [number, number];
      return { ok: [h[0] > h[1], h[1] > h[0]], value: h };
    }
    case 'hydraulic': {
      const r = l.areaOut.map((a) => hydraulic(l.areaIn, a, l.stroke, l.forceIn, l.weight));
      const h = [r[0]!.height, r[1]!.height] as [number, number];
      if (l.kind === 'force') return { ok: [r[0]!.lifts, r[1]!.lifts], value: h };
      if (l.kind === 'design') return { ok: [h[0] >= (l.target ?? 0), h[1] >= (l.target ?? 0)], value: h };
      return { ok: [h[0] > h[1], h[1] > h[0]], value: h };
    }
  }
}

/** The right choice, or undefined when both or neither do the job (not a fair task). */
export function answerOf(l: Lab): Side | undefined {
  const o = simulate(l).ok;
  return o[0] === o[1] ? undefined : o[0] ? 0 : 1;
}

/**
 * A fair task for a 6-year-old: exactly one right choice, and where two
 * results are compared they differ by 20 % at least (plan P07), no nonsense
 * numbers (zero areas, arms off the beam).
 */
export function isFair(l: Lab): boolean {
  if (answerOf(l) === undefined) return false;
  const pos = (...v: number[]) => v.every((x) => Number.isFinite(x) && x > 0);
  const apart = (a: number, b: number) => Math.abs(a - b) / Math.max(a, b) >= 0.2;
  switch (l.model) {
    case 'incline': {
      if (!pos(l.length, ...l.angles) || l.angles.some((a) => a >= 60)) return false;
      if (l.kind === 'finish') return apart(...simulate(l).value);
      const t0 = rampTime(l.length, l.opponent);
      return l.angles.every((a) => apart(rampTime(l.length, a), t0));
    }
    case 'lever':
      return pos(l.load, l.loadArm, l.effort, ...l.arms) && [l.loadArm, ...l.arms].every((a) => a <= 4) && l.arms[0] !== l.arms[1];
    case 'gears':
      return l.teeth.every((z) => z >= 8 && z <= 36) && (l.kind !== 'speed' || apart(l.teeth[0]!, l.teeth[1]!));
    case 'pulley':
      return pos(l.weight, l.effort) && l.strands.every((n) => n === 1 || n === 2) && l.strands[0] !== l.strands[1];
    case 'hydraulic': {
      if (!pos(l.areaIn, l.stroke, l.forceIn, l.weight, ...l.areaOut) || l.areaOut[0] === l.areaOut[1]) return false;
      const v = simulate(l).value;
      return l.kind === 'force' || apart(v[0], v[1]);
    }
  }
}

const pick = <T>(rng: Rng, a: readonly T[]): T => a[Math.floor(rng() * a.length)]!;
const swap = <T>(p: [T, T]): [T, T] => [p[1], p[0]];

/**
 * A new task of the same kind for transfer (plan P01 step 6): new numbers,
 * sides mixed. Tries until it is fair; falls back to the mirrored original.
 */
export function variant(base: Lab, rng: Rng, id = `${base.id}v`): Lab {
  for (let k = 0; k < 200; k++) {
    const l = draft(base, rng, id);
    if (l && isFair(l) && JSON.stringify(l) !== JSON.stringify({ ...base, id })) return l;
  }
  return mirror(base, id);
}

/** The same task with the sides swapped (the answer moves with them). */
export function mirror(l: Lab, id = l.id): Lab {
  switch (l.model) {
    case 'incline': return { ...l, id, angles: swap(l.angles) };
    case 'lever': return { ...l, id, arms: swap(l.arms) };
    case 'gears': return l.kind === 'speed' ? { ...l, id, teeth: swap(l.teeth) } : { ...l, id, choices: swap(l.choices) };
    case 'pulley': return { ...l, id, strands: swap(l.strands) } as Lab;
    case 'hydraulic': return { ...l, id, areaOut: swap(l.areaOut) };
  }
}

function draft(b: Lab, rng: Rng, id: string): Lab | undefined {
  const side = rng() < 0.5;
  const two = <T>(a: T, c: T): [T, T] => (side ? [a, c] : [c, a]);
  switch (b.model) {
    case 'incline':
      if (b.kind === 'finish') return { ...b, id, angles: two(pick(rng, [10, 15, 20]), pick(rng, [30, 35, 40, 45])) };
      return { ...b, id, opponent: pick(rng, [20, 25, 30]), angles: two(pick(rng, [35, 40, 45]), pick(rng, [10, 15])) };
    case 'lever': {
      const load = pick(rng, [2, 3, 4, 6]);
      const loadArm = pick(rng, [1, 2]);
      const effort = pick(rng, [1, 2, 3]);
      return { ...b, id, load, loadArm, effort, arms: two(pick(rng, [1, 2, 3, 4]), pick(rng, [1, 2, 3, 4])) };
    }
    case 'gears': {
      const z = () => pick(rng, [10, 12, 16, 18, 20, 24]);
      const input: Turn = rng() < 0.5 ? 'cw' : 'ccw';
      if (b.kind === 'speed') return { ...b, id, input, teeth: two(pick(rng, [20, 24, 30]), pick(rng, [10, 12])) };
      const n = b.kind === 'idler' ? pick(rng, [3, 3, 4]) : 2;
      return { ...b, id, input, teeth: Array.from({ length: n }, z), choices: two('ccw', 'cw') };
    }
    case 'pulley': {
      const effort = pick(rng, [2, 3, 4, 5]);
      const weight = b.kind === 'force' ? effort + pick(rng, [1, 2]) : effort - 1;
      if (b.kind === 'force') return { ...b, id, effort, weight, strands: two(2, 1) };
      return { ...b, id, effort, weight, pull: pick(rng, [4, 6, 8]), strands: two(1, 2) };
    }
    case 'hydraulic': {
      const areaIn = 1;
      const stroke = pick(rng, [4, 6, 8]);
      const a = pick(rng, [1, 2]);
      const c = pick(rng, [3, 4]);
      if (b.kind === 'travel') return { ...b, id, areaIn, stroke, forceIn: 4, weight: 1, areaOut: two(a, c) };
      if (b.kind === 'force') {
        const forceIn = pick(rng, [2, 3]);
        return { ...b, id, areaIn, stroke, forceIn, weight: forceIn * a + 1, areaOut: two(c, a) };
      }
      const forceIn = pick(rng, [2, 3]);
      const target = stroke / a;
      return { ...b, id, areaIn, stroke, forceIn, weight: forceIn, areaOut: two(a, c), target };
    }
  }
}
