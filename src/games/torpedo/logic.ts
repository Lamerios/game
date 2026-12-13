import { int, pick, shuffle, type Rng } from '../common/rng';

/**
 * «Торпеды Пыхтелкина»: rules and geometry without Phaser, so they can be tested.
 *
 * Сорока Трещотка stole the crew's cargo and sails it away on decoy boats.
 * Pykhtelkin's submarine waits under the surface; the kettle names a boat in
 * English (colour, cargo, number of boxes) and the child launches a slow torpedo
 * so that it MEETS the moving boat.
 *
 * Developmental core (why this game exists):
 * - anticipation timing (coincidence-anticipation): the torpedo is slow, so the
 *   child has to fire before the boat is in front of the tube; far lanes and fast
 *   boats need more lead. Early/late feedback says which way to correct;
 * - inhibitory control and planning: wait for the right boat, let the wrong ones
 *   pass, and find a gap when a near boat would block the torpedo;
 * - English listening: colours, cargo words, numbers with counting boxes (1–5).
 * The aiming help (a ghost boat at the meeting point) fades with the levels and
 * comes back for one task after two misses.
 */

export const GAME_ID = 'torpedo';
export const MAX_LEVEL = 6;
export const TASKS_PER_ROUND = 6;
/** Torpedoes on top of one per task. */
export const SPARE_TORPEDOES = 6;
export const RELOAD_TORPEDOES = 6;
export const SAVE_KEY = 'torpedo-progress';

// ---------- geometry (pseudo-3D sea seen from the submarine) ----------

export const TUBE = { x: 640, y: 652 } as const;
export const HORIZON_Y = 262;
/** Lanes from near (0) to far (2): screen y of the waterline and the perspective scale. */
export const LANES: readonly { y: number; s: number }[] = [
  { y: 478, s: 1 },
  { y: 384, s: 0.74 },
  { y: 318, s: 0.56 },
];
/** Boats leave at one side and come back at the other. */
export const WRAP_X0 = -190;
export const WRAP_X1 = 1470;
export const SPAN = WRAP_X1 - WRAP_X0;
/** Half the hull length of a boat at scale 1, for the torpedo meeting it. */
export const HULL_HALF = 104;

/** Path of the torpedo: distance in lane units → screen y and scale. Lane k is at distance k + 1. */
const PATH: readonly [number, number, number][] = [
  [0, TUBE.y, 1.05],
  [1, LANES[0]!.y, 0.9],
  [2, LANES[1]!.y, 0.66],
  [3, LANES[2]!.y, 0.5],
  [4.4, HORIZON_Y, 0.22],
];
export const PATH_END = PATH[PATH.length - 1]![0];

export function torpedoAt(d: number): { y: number; s: number } {
  const dd = Math.max(0, Math.min(PATH_END, d));
  for (let i = 1; i < PATH.length; i++) {
    const [d1, y1, s1] = PATH[i]!;
    const [d0, y0, s0] = PATH[i - 1]!;
    if (dd <= d1) {
      const k = (dd - d0) / (d1 - d0);
      return { y: y0 + (y1 - y0) * k, s: s0 + (s1 - s0) * k };
    }
  }
  return { y: HORIZON_Y, s: 0.22 };
}

export const wrapX = (x: number) => WRAP_X0 + ((((x - WRAP_X0) % SPAN) + SPAN) % SPAN);

/** Where a boat is `ms` from now. */
export const boatX = (x: number, vx: number, ms: number) => wrapX(x + (vx * ms) / 1000);

/** Time for the torpedo to reach lane `lane`. */
export const arrivalMs = (lane: number, unitMs: number) => (lane + 1) * unitMs;

/**
 * Signed distance of a boat from the torpedo's line, along its own course:
 * negative = it has not reached the line yet, positive = it has passed it.
 * Takes the shorter way round the wrap.
 */
export function alongCourse(x: number, vx: number): number {
  const dir = vx >= 0 ? 1 : -1;
  let d = (x - TUBE.x) * dir;
  if (d > SPAN / 2) d -= SPAN;
  if (d < -SPAN / 2) d += SPAN;
  return d;
}

/** ms until firing now would be perfect for this boat (0…period). */
export function perfectInMs(x: number, vx: number, lane: number, unitMs: number): number {
  const speed = Math.abs(vx);
  if (speed < 1) return 0;
  const there = alongCourse(boatX(x, vx, arrivalMs(lane, unitMs)), vx);
  // Distance still to go until it would be at the line on arrival.
  const togo = ((-there % SPAN) + SPAN) % SPAN;
  return (togo / speed) * 1000;
}

export interface BoatState {
  x: number;
  vx: number;
  lane: number;
  scale: number;
}

export type ShotResult =
  | { kind: 'hit'; boat: number; lane: number; ms: number }
  | { kind: 'miss'; ms: number };

/**
 * Where a torpedo fired now ends: the first boat it meets, near lanes first.
 * Boats move at constant speed, so this is decided at launch and the scene only plays it.
 */
export function traceShot(boats: readonly BoatState[], unitMs: number, laneCount: number): ShotResult {
  for (let lane = 0; lane < laneCount; lane++) {
    const ms = arrivalMs(lane, unitMs);
    let best = -1;
    let bestD = Infinity;
    boats.forEach((b, i) => {
      if (b.lane !== lane) return;
      const d = Math.abs(boatX(b.x, b.vx, ms) - TUBE.x);
      if (d < HULL_HALF * b.scale && d < bestD) {
        best = i;
        bestD = d;
      }
    });
    if (best >= 0) return { kind: 'hit', boat: best, lane, ms };
  }
  return { kind: 'miss', ms: PATH_END * unitMs };
}

/** For a miss: was the shot early or late for the target boat? */
export function timing(target: BoatState, unitMs: number): 'early' | 'late' {
  const there = alongCourse(boatX(target.x, target.vx, arrivalMs(target.lane, unitMs)), target.vx);
  return there < 0 ? 'early' : 'late';
}

// ---------- levels ----------

export type TaskKind = 'color' | 'cargo' | 'count' | 'combo';

export interface LevelSpec {
  lanes: number;
  boats: number;
  /** Boat speed in the near lane, px/s; far lanes look slower by perspective. */
  speed: number;
  /** Spread of speeds between lanes (0 = all alike). */
  speedVar: number;
  /** Torpedo time per lane, ms. */
  unitMs: number;
  kinds: TaskKind[];
  /** A ghost boat shows the meeting point. */
  ghost: boolean;
  /** Colour ids the boats are painted in. */
  colors: readonly string[];
  maxBoxes: number;
}

const C4 = ['c-red', 'c-blue', 'c-green', 'c-yellow'] as const;
const C6 = [...C4, 'c-orange', 'c-purple'] as const;

export const LEVELS: Record<number, LevelSpec> = {
  1: { lanes: 1, boats: 3, speed: 105, speedVar: 0, unitMs: 620, kinds: ['color'], ghost: true, colors: C4, maxBoxes: 3 },
  2: { lanes: 1, boats: 3, speed: 125, speedVar: 0, unitMs: 620, kinds: ['color', 'cargo'], ghost: true, colors: C4, maxBoxes: 3 },
  3: { lanes: 2, boats: 4, speed: 125, speedVar: 0.15, unitMs: 640, kinds: ['color', 'cargo', 'cargo'], ghost: false, colors: C4, maxBoxes: 3 },
  4: { lanes: 2, boats: 4, speed: 140, speedVar: 0.2, unitMs: 640, kinds: ['cargo', 'count', 'color'], ghost: false, colors: C4, maxBoxes: 4 },
  5: { lanes: 3, boats: 5, speed: 145, speedVar: 0.25, unitMs: 640, kinds: ['cargo', 'count', 'combo'], ghost: false, colors: C6, maxBoxes: 5 },
  // Level 6 was the top and the child stayed on it at ~57 % first try (2026-12): a little slower now.
  6: { lanes: 3, boats: 6, speed: 155, speedVar: 0.3, unitMs: 620, kinds: ['cargo', 'count', 'combo'], ghost: false, colors: C6, maxBoxes: 5 },
};

/** From this level the ghost boat (meeting point) comes after the first miss, not the second. */
export const EARLY_GHOST_LEVEL = 5;
export const ghostAfter = (level: number) => (level >= EARLY_GHOST_LEVEL ? 1 : 2);

export const spec = (level: number) => LEVELS[Math.max(1, Math.min(MAX_LEVEL, Math.round(level)))]!;

// ---------- tasks ----------

export interface BoatFace {
  color: string;
  /** Picture on the sail (a dictionary word id). */
  cargo?: string;
  /** Boxes on deck. */
  boxes?: number;
}

export interface Task {
  kind: TaskKind;
  boats: BoatFace[];
  /** Lane of each boat. */
  lanes: number[];
  answer: number;
}

export const sameFace = (a: BoatFace, b: BoatFace) => a.color === b.color && a.cargo === b.cargo && a.boxes === b.boxes;

/** Does a boat fit the task's description? */
export function fits(t: Pick<Task, 'kind' | 'boats' | 'answer'>, f: BoatFace): boolean {
  const want = t.boats[t.answer]!;
  switch (t.kind) {
    case 'color':
      return f.color === want.color;
    case 'cargo':
      return f.cargo === want.cargo;
    case 'count':
      return f.boxes === want.boxes;
    case 'combo':
      return f.color === want.color && f.boxes === want.boxes;
  }
}

/** Lanes for n boats: every lane used, the target's lane chosen by the caller. */
function laneList(n: number, lanes: number, targetLane: number, rng: Rng): number[] {
  const out: number[] = [targetLane];
  for (let i = 1; i < n; i++) out.push(i < lanes ? (targetLane + i) % lanes : int(rng, 0, lanes - 1));
  return out;
}

function makeTask(kind: TaskKind, s: LevelSpec, rng: Rng, cargo: string, pool: readonly string[], targetLane: number): Task {
  const n = s.boats;
  const colors = shuffle(rng, s.colors);
  let faces: BoatFace[];
  switch (kind) {
    case 'color':
      faces = colors.slice(0, n).map((color) => ({ color }));
      // Fewer colours than boats (not in the level table, but safe): repeat non-target colours.
      while (faces.length < n) faces.push({ color: pick(rng, colors.slice(1)) });
      break;
    case 'cargo': {
      const others = shuffle(rng, pool.filter((w) => w !== cargo)).slice(0, n - 1);
      faces = [cargo, ...others].map((c, i) => ({ color: colors[i % colors.length]!, cargo: c }));
      break;
    }
    case 'count': {
      const counts = shuffle(rng, Array.from({ length: s.maxBoxes }, (_, i) => i + 1));
      faces = Array.from({ length: n }, (_, i) => ({ color: colors[i % colors.length]!, boxes: counts[i % counts.length]! }));
      // With more boats than counts, the extra ones must not repeat the target's count.
      for (let i = s.maxBoxes; i < n; i++) if (faces[i]!.boxes === faces[0]!.boxes) faces[i]!.boxes = counts[1]!;
      break;
    }
    case 'combo': {
      const color = colors[0]!;
      const boxes = int(rng, 1, s.maxBoxes);
      const other = (k: number) => 1 + ((boxes - 1 + k) % s.maxBoxes);
      faces = [{ color, boxes }];
      // The confusions: same colour other count, same count other colour.
      faces.push({ color, boxes: other(1) });
      faces.push({ color: colors[1]!, boxes });
      for (let i = 3; i < n; i++) faces.push({ color: colors[i % colors.length]!, boxes: other(i) });
      break;
    }
  }
  const lanes = laneList(n, s.lanes, targetLane, rng);
  const order = shuffle(rng, faces.map((_, i) => i));
  const task: Task = { kind, boats: order.map((i) => faces[i]!), lanes: order.map((i) => lanes[i]!), answer: order.indexOf(0) };
  return task;
}

/**
 * One round. `cargo` are the cargo words planned for the round (spaced
 * repetition order), `pool` the words that may ride on the other boats.
 */
export function planRound(level: number, rng: Rng, cargo: readonly string[], pool: readonly string[]): Task[] {
  const s = spec(level);
  const kinds: TaskKind[] = [];
  while (kinds.length < TASKS_PER_ROUND) kinds.push(...shuffle(rng, s.kinds));
  kinds.length = TASKS_PER_ROUND;
  let ci = 0;
  return kinds.map((k, i) => {
    // The first task is always in the near lane: the easiest way in.
    const lane = i === 0 ? 0 : i % s.lanes === 0 ? 0 : int(rng, 0, s.lanes - 1);
    const word = cargo[ci % Math.max(1, cargo.length)] ?? pool[0]!;
    if (k === 'cargo') ci++;
    return makeTask(k, s, rng, word, pool, lane);
  });
}

/** Item id for the event log and word statistics. */
export function itemOf(t: Task): string {
  const f = t.boats[t.answer]!;
  switch (t.kind) {
    case 'color':
      return f.color;
    case 'cargo':
      return f.cargo!;
    case 'count':
      return `n${f.boxes}`;
    case 'combo':
      return `${f.color}+n${f.boxes}`;
  }
}

export const faceId = (f: BoatFace) => [f.color, f.cargo, f.boxes === undefined ? undefined : `n${f.boxes}`].filter(Boolean).join('+');

/** English on screen for the task. */
export function promptText(t: Task, en: (id: string) => string): string {
  const f = t.boats[t.answer]!;
  const boxes = (n: number) => `${en(`n${n}`)} ${n === 1 ? 'box' : 'boxes'}`;
  switch (t.kind) {
    case 'color':
      return `Find the ${en(f.color)} ship!`;
    case 'cargo':
      return `Find the ${en(f.cargo!)}!`;
    case 'count':
      return `Find the ship with ${boxes(f.boxes!)}!`;
    case 'combo':
      return `Find the ${en(f.color)} ship with ${boxes(f.boxes!)}!`;
  }
}

/** Clip ids (en.<id>) that say the prompt. */
export function promptClips(t: Task): string[] {
  const f = t.boats[t.answer]!;
  const box = (n: number) => (n === 1 ? 'torp.box' : 'torp.boxes');
  switch (t.kind) {
    case 'color':
      return ['torp.find', f.color, 'ship'];
    case 'cargo':
      return ['torp.find', f.cargo!];
    case 'count':
      return ['torp.findwith', `n${f.boxes}`, box(f.boxes!)];
    case 'combo':
      return ['torp.find', f.color, 'torp.shipwith', `n${f.boxes}`, box(f.boxes!)];
  }
}

// ---------- placing boats ----------

/**
 * Start positions and speeds. Boats in one lane share a speed and are spread
 * evenly, so they never overlap; lanes alternate direction. The target is put
 * so that the perfect moment is at least `minWaitMs` away (no lucky first tap)
 * and not more than one lap.
 */
export function placeBoats(t: Task, s: LevelSpec, rng: Rng, minWaitMs = 2600): BoatState[] {
  const speeds = Array.from({ length: s.lanes }, (_, lane) => {
    const dir = lane % 2 === 0 ? 1 : -1;
    const v = s.speed * (1 + (rng() * 2 - 1) * s.speedVar);
    return dir * v * LANES[lane]!.s;
  });
  const boats: BoatState[] = t.boats.map((_, i) => ({ x: 0, vx: speeds[t.lanes[i]!]!, lane: t.lanes[i]!, scale: LANES[t.lanes[i]!]!.s }));
  for (let lane = 0; lane < s.lanes; lane++) {
    const idx = boats.map((b, i) => (b.lane === lane ? i : -1)).filter((i) => i >= 0);
    const phase = rng() * SPAN;
    idx.forEach((i, k) => (boats[i]!.x = wrapX(WRAP_X0 + phase + (k * SPAN) / idx.length)));
  }
  // Shift the target's whole lane so its perfect moment is far enough away.
  const tg = boats[t.answer]!;
  const wait = perfectInMs(tg.x, tg.vx, tg.lane, s.unitMs);
  if (wait < minWaitMs) {
    const shift = -((minWaitMs - wait + rng() * 1500) / 1000) * tg.vx;
    for (const b of boats) if (b.lane === tg.lane) b.x = wrapX(b.x + shift);
  }
  return boats;
}

// ---------- scoring ----------

/** A task is clean when no wrong boat was hit and at most one torpedo missed. */
export const isClean = (wrongBoats: number, misses: number) => wrongBoats === 0 && misses <= 1;

export function starsFor(clean: number, total: number, reloaded: boolean): 1 | 2 | 3 {
  const acc = total ? clean / total : 0;
  const s = acc >= 0.83 ? 3 : acc >= 0.5 ? 2 : 1;
  return (reloaded ? Math.min(2, s) : s) as 1 | 2 | 3;
}

export interface TorpedoSave {
  level: number;
}

export function readSave(raw: string | null): TorpedoSave {
  try {
    const v = JSON.parse(raw ?? '{}') as Partial<TorpedoSave>;
    const level = Number(v.level);
    return { level: level >= 1 && level <= MAX_LEVEL ? Math.round(level) : 1 };
  } catch {
    return { level: 1 };
  }
}

/** Cargo words: things that can ride in a box (no animals, no body parts). */
export const CARGO_CATS = ['fruit', 'vegetable', 'food', 'toy', 'thing', 'sea', 'sport', 'craft', 'home', 'clothes'] as const;

/** Words that would confuse on a boat's sail (a boat on a boat, a box when boxes are counted). */
export const NOT_CARGO: ReadonlySet<string> = new Set([
  'boat', 'ship', 'sailboat', 'speedboat', 'ferry', 'canoe', 'box', 'water', 'island', 'beach', 'house', 'sun', 'star', 'tree', 'wave',
  // "Find the orange!" next to an orange boat would be a riddle with two answers.
  'orange',
]);
