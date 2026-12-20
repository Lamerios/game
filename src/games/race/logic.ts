import { COLORS, NUMBERS, PICTURES, type Word } from '../snake/logic';
import { int, pick, shuffle, type Rng } from '../common/rng';
import type { GameEvent } from '../../core/analytics';
import { kitEnglish, parseKit } from './kit';
import { bigPair, tierUnit } from '../../core/numberTier';

/**
 * «Гонка слов»: rules without Phaser, so they can be tested.
 * The voice says an English word, word boards stand across the lanes, one per
 * lane: drive into the right one. A wrong board stops the car for a short look
 * at both words (no crash); three cones send the car to the pit stop: ten squats, ten push-ups and a maze
 * while the mechanic repairs it. The plane tracks add a second height.
 */

/**
 * Words per race. Was 12 (about 3.5 minutes); the 2026-12 log showed races left
 * after half a minute and finished ones lasting 3.5 minutes, so a race is shorter now.
 */
export const ROWS_PER_RACE = 9;
export const CRASHES_TO_PIT = 3;
export const SQUATS = 10;

/** Correct words of nine → stars: 8 and more = 3, 6 = 2, 4 = 1. */
export function starsFor(correct: number): 0 | 1 | 2 | 3 {
  if (correct >= 8) return 3;
  if (correct >= 6) return 2;
  if (correct >= 4) return 1;
  return 0;
}

export type CarId = string;
export type CarShape = 'formula' | 'super' | 'rally' | 'buggy';
export type Deco = 'none' | 'siren' | 'checker' | 'flames' | 'stars';
export interface Car {
  id: CarId;
  name: string;
  shape: CarShape;
  body: string;
  dark: string;
  number: number;
  deco?: Deco;
  /** What the English voice calls it. */
  en: string;
}

/** The first four are in the garage from the start; the rest come one by one for races without a mistake. */
export const CARS: readonly Car[] = [
  { id: 'red', name: 'Молния', shape: 'formula', body: '#e63946', dark: '#9d0208', number: 7, en: 'The red car!' },
  { id: 'blue', name: 'Комета', shape: 'super', body: '#3a86ff', dark: '#1d3f8f', number: 3, en: 'The blue car!' },
  { id: 'yellow', name: 'Шмель', shape: 'rally', body: '#ffbe0b', dark: '#b07d00', number: 5, en: 'The yellow car!' },
  { id: 'green', name: 'Ящерка', shape: 'buggy', body: '#38b000', dark: '#1b5e20', number: 9, en: 'The green car!' },
  { id: 'police', name: 'Патруль', shape: 'super', body: '#f8f9fa', dark: '#1d3557', number: 1, deco: 'siren', en: 'The police car!' },
  { id: 'taxi', name: 'Такси', shape: 'rally', body: '#ffd60a', dark: '#3d3d3d', number: 8, deco: 'checker', en: 'The taxi!' },
  { id: 'orange', name: 'Апельсин', shape: 'formula', body: '#fb8500', dark: '#9c4a00', number: 4, deco: 'flames', en: 'The orange car!' },
  { id: 'purple', name: 'Монстр', shape: 'buggy', body: '#7b2cbf', dark: '#3c096c', number: 6, deco: 'flames', en: 'The purple car!' },
  { id: 'pink', name: 'Фламинго', shape: 'super', body: '#ff8fab', dark: '#c9184a', number: 2, deco: 'stars', en: 'The pink car!' },
  { id: 'black', name: 'Ночь', shape: 'rally', body: '#343a40', dark: '#111111', number: 13, deco: 'flames', en: 'The black car!' },
  { id: 'silver', name: 'Ракета', shape: 'super', body: '#ced4da', dark: '#6c757d', number: 10, deco: 'stars', en: 'The silver car!' },
  { id: 'gold', name: 'Золото', shape: 'formula', body: '#ffc300', dark: '#b8860b', number: 1, deco: 'stars', en: 'The gold car!' },
];
export const STARTER_CARS: readonly CarId[] = CARS.slice(0, 4).map((c) => c.id);
export const carById = (id: CarId) => CARS.find((c) => c.id === id) ?? CARS[0]!;

export const carLine = (id: CarId) => `car.${id}`;

export type Pool = 'easy' | 'all' | 'mix' | 'sky';
export type Vehicle = 'car' | 'plane';
export interface Track {
  name: string;
  vehicle: Vehicle;
  /** Sky and light: day, sunset, night. */
  time: 'day' | 'sunset' | 'night';
  lanes: 3 | 4;
  /** Plane only: how many heights the cards hang at. */
  heights: 1 | 2;
  pool: Pool;
  /** Distractors from the same group (fruit among fruit): harder to tell apart. */
  sameGroup: boolean;
  /** Traffic cones (storm clouds for the plane) between the word rows. */
  cones: boolean;
  /** Speed limits, road units per second; the car starts at min. */
  minSpeed: number;
  maxSpeed: number;
  /** How hard the booster sums are, 0–3. */
  boost: 0 | 1 | 2 | 3;
}

/** The race: car tracks only. The planes have their own game (src/games/flight). */
export const CAR_TRACKS: readonly Track[] = [
  { name: 'Утренний город', vehicle: 'car', time: 'day', lanes: 3, heights: 1, pool: 'easy', sameGroup: false, cones: false, minSpeed: 6, maxSpeed: 16, boost: 0 },
  { name: 'Шоссе на закате', vehicle: 'car', time: 'sunset', lanes: 3, heights: 1, pool: 'all', sameGroup: true, cones: true, minSpeed: 8, maxSpeed: 19, boost: 1 },
  { name: 'Ночные огни', vehicle: 'car', time: 'night', lanes: 4, heights: 1, pool: 'mix', sameGroup: true, cones: true, minSpeed: 9, maxSpeed: 22, boost: 2 },
];
/** Kept as the race's track list (old code and tests use this name). */
export const TRACKS = CAR_TRACKS;

const EASY_IDS = [
  'apple', 'banana', 'orange', 'pear', 'strawberry', 'watermelon', 'cat', 'dog', 'fish', 'bird', 'cow', 'pig', 'horse', 'duck', 'frog', 'rabbit',
  'bear', 'lion', 'monkey', 'elephant', 'panda', 'dinosaur', 'unicorn', 'sun', 'moon', 'star', 'ball', 'car', 'bus', 'train', 'plane', 'boat',
  'house', 'tree', 'flower', 'cake', 'egg', 'icecream', 'pizza', 'burger', 'donut', 'robot', 'teddy', 'balloon', 'gift', 'taxi', 'tractor', 'book',
];
/** Over the sea: things of the sky, the sea and travel, then everything else. */
const SKY_CATS = new Set(['transport', 'nature', 'animal', 'toy', 'fruit']);
const SMALL_NUMBERS = NUMBERS.filter((w) => Number(w.id.slice(1)) <= 20);

export function poolOf(pool: Pool): readonly Word[] {
  if (pool === 'easy') return PICTURES.filter((w) => EASY_IDS.includes(w.id));
  if (pool === 'all') return PICTURES;
  if (pool === 'sky') return [...PICTURES.filter((w) => SKY_CATS.has(w.cat)), ...COLORS];
  return [...PICTURES, ...COLORS, ...SMALL_NUMBERS];
}

/** A card in the air or a board on the road: lane left to right, height from the bottom (always 0 on the road). */
export interface Card {
  lane: number;
  h: number;
  word: string;
}
export interface Spot {
  lane: number;
  h: number;
}

export interface Row {
  target: string;
  /** One card per lane on the road; for the plane as many cards as lanes, spread over the heights. */
  cards: Card[];
  /** Cones (storm clouds) in the gap before this row; never on every spot. */
  cones: Spot[];
}

/** New words brought into one race at most (never seen before in the race). */
export const NEW_PER_RACE = 2;
/** Words due for their spaced check (core/wordLog) taken into one race at most. */
export const DUE_PER_RACE = 3;
/** Words missed in earlier races taken into one race at most. */
export const WEAK_PER_RACE = 2;
/** Wrong words that can be fixed once more in one race ("ремонт"). */
export const REPAIRS_PER_RACE = 2;
/** Rows between a wrong word and its repair row. */
export const REPAIR_GAP = 3;

/**
 * The words of one race: ROWS_PER_RACE targets. Words due for their spaced
 * check (`due`, from core/wordLog, most overdue first) and words missed before
 * come back, a few never-seen words come in, the rest from words met before;
 * never the same word twice in a row.
 */
export function planRace(track: Track, rng: Rng, misses: Record<string, number> = {}, seen: Record<string, number> = {}, due: readonly string[] = []): Row[] {
  const pool = poolOf(track.pool);
  const byId = new Map(pool.map((w) => [w.id, w]));
  const dueW = due.map((id) => byId.get(id)).filter((w): w is Word => !!w).slice(0, DUE_PER_RACE);
  const ranked = shuffle(rng, pool).sort((a, b) => (misses[b.id] ?? 0) - (misses[a.id] ?? 0));
  const weak = ranked.filter((w) => (misses[w.id] ?? 0) > 0 && !dueW.includes(w)).slice(0, WEAK_PER_RACE);
  const fresh = shuffle(rng, pool.filter((w) => !seen[w.id])).slice(0, NEW_PER_RACE);
  const targets: Word[] = [];
  for (const w of [...dueW, ...weak, ...fresh]) if (!targets.includes(w)) targets.push(w);
  // the rest from words met before, unless too few are known yet
  const known = pool.filter((w) => seen[w.id]);
  const base = known.length + fresh.length >= ROWS_PER_RACE ? known : pool;
  for (let tries = 0; targets.length < ROWS_PER_RACE && tries < 1000; tries++) {
    const w = pick(rng, base);
    if (targets.includes(w) && base.length > ROWS_PER_RACE && tries < 500) continue;
    targets.push(w);
  }
  const order = shuffle(rng, targets.slice(0, ROWS_PER_RACE));
  // no word twice in a row
  for (let i = 1; i < order.length; i++) {
    if (order[i]!.id !== order[i - 1]!.id) continue;
    const j = order.findIndex((w, k) => k > i && w.id !== order[i]!.id && order[k - 1]!.id !== w.id);
    if (j > 0) [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order.map((t, i) => layRow(t, pool, track, rng, track.cones && i > 0));
}

function layRow(t: Word, pool: readonly Word[], track: Track, rng: Rng, cones: boolean): Row {
  const spots: Spot[] = [];
  for (let h = 0; h < track.heights; h++) for (let l = 0; l < track.lanes; l++) spots.push({ lane: l, h });
  const words = rowWords(t, pool, track, rng);
  // On the road every lane has a board; in the air the cards take some of the spots.
  const places = track.heights === 1 ? spots : shuffle(rng, spots).slice(0, words.length);
  const cards = words.map((word, k) => ({ word, lane: places[k]!.lane, h: places[k]!.h }));
  let out: Spot[] = [];
  if (cones && rng() < 0.6) {
    const n = int(rng, 1, Math.max(1, spots.length - (track.heights === 1 ? 2 : 3)));
    out = shuffle(rng, spots).slice(0, Math.min(n, spots.length - 1));
  }
  return { target: t.id, cards, cones: out };
}

/**
 * A repair row: the word missed a few rows ago once more, among new neighbours
 * (other boards than the first time, where the pool allows), no cones.
 */
export function repairRow(track: Track, target: string, rng: Rng, before: readonly string[] = []): Row {
  const pool = poolOf(track.pool);
  const t = pool.find((w) => w.id === target) ?? pool[0]!;
  const fresher = pool.filter((w) => !before.includes(w.id) || w.id === target);
  const use = fresher.length > track.lanes * 2 ? fresher : pool;
  return layRow(t, use, track, rng, false);
}

/** The row after which a word missed on row `i` comes back for its repair (the last row at most). */
export const repairAt = (i: number, rows: number) => Math.min(i + REPAIR_GAP, rows - 1);

function rowWords(target: Word, pool: readonly Word[], track: Track, rng: Rng): string[] {
  const n = track.lanes;
  const others = pool.filter((w) => w.id !== target.id);
  const same = others.filter((w) => w.cat === target.cat);
  const near = track.sameGroup && same.length >= n - 1 ? same : others.filter((w) => w.cat !== target.cat);
  const wrong = shuffle(rng, near.length >= n - 1 ? near : others).slice(0, n - 1);
  return shuffle(rng, [target, ...wrong]).map((w) => w.id);
}

/** Saved between visits. */
export interface Progress {
  car: CarId;
  /** Cars in the garage. */
  cars: CarId[];
  /**
   * The chosen plane and the planes in the hangar. The race keeps them only so
   * an old save can be moved into the flight game; the flight game uses them.
   */
  plane: CarId;
  planes: CarId[];
  /** Races (flights) finished, and right words in all of them: plane goals count these. */
  runs: number;
  words: number;
  /** Best stars per track. */
  stars: number[];
  /** Times each word was missed (crashed into the wrong board instead). */
  misses: Record<string, number>;
  /** Times each word was asked in a race: never-seen words come in a few at a time. */
  seen: Record<string, number>;
  /** One coin per right word, five more for a race without a mistake. */
  coins: number;
  /** Nitro bottles bought in the garage (at most MAX_NITRO). */
  nitro: number;
  /** Races without a single mistake. */
  flawless: number;
  /**
   * The child's own track (0-based), raised and lowered by the smart level
   * after each race. New cars and full coins come only here and above;
   * easier tracks are practice.
   */
  level: number;
  /** Parts on each car (plane), "kind:colour[:size]", see kit.ts. */
  kit: Record<CarId, string[]>;
  /** Parts won for each car (plane); more than on it = a part waiting in the garage. */
  kitWon: Record<CarId, number>;
  /**
   * Finished races (with a star at least) on the own track or harder since the
   * last car: CAR_FINISHES of them bring the next car too, so a race with a
   * mistake is still worth finishing. A race without mistakes brings it at once.
   */
  toCar: number;
}

/** Finished races that bring the next car without a flawless one. */
export const CAR_FINISHES = 3;

export const MAX_NITRO = 3;
export const FLAWLESS_BONUS = 5;

export const freshProgress = (tracks: readonly Track[] = CAR_TRACKS, starterPlanes: readonly CarId[] = ['p-red']): Progress => ({
  car: 'red', cars: [...STARTER_CARS], plane: starterPlanes[0] ?? 'p-red', planes: [...starterPlanes], stars: tracks.map(() => 0), misses: {}, seen: {}, coins: 0, nitro: 0, flawless: 0, level: 0, runs: 0, words: 0, kit: {}, kitWon: {}, toCar: 0,
});

/** For saves made before the level existed: the track after the last one with three stars. */
function guessLevel(stars: number[], n: number): number {
  let lvl = 0;
  stars.forEach((s, i) => {
    if (s >= 3) lvl = Math.max(lvl, Math.min(i + 1, n - 1));
  });
  return lvl;
}

const nat = (v: unknown, max = 1e6) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? Math.min(v, max) : 0);
function counts(v: unknown, max: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (v && typeof v === 'object') for (const [k, n] of Object.entries(v)) if (Number.isInteger(n) && (n as number) > 0) out[k] = Math.min(n as number, max);
  return out;
}

/**
 * Reads a save. `tracks` is the game's track list; `planeIds` and `starterPlanes`
 * are the flight game's planes (the race keeps whatever plane ids it finds).
 */
export function parseProgress(raw: unknown, tracks: readonly Track[] = CAR_TRACKS, planeIds?: readonly CarId[], starterPlanes: readonly CarId[] = ['p-red']): Progress {
  const p = (raw ?? {}) as Partial<Progress>;
  const known = new Set(CARS.map((c) => c.id));
  const cars = [...STARTER_CARS, ...(Array.isArray(p.cars) ? p.cars.filter((c) => known.has(c) && !STARTER_CARS.includes(c)) : [])];
  const car = typeof p.car === 'string' && cars.includes(p.car) ? p.car : 'red';
  const knownP = planeIds ? new Set(planeIds) : undefined;
  const planes = [...new Set([...starterPlanes, ...(Array.isArray(p.planes) ? p.planes.filter((c) => typeof c === 'string' && (!knownP || knownP.has(c))) : [])])];
  const plane = typeof p.plane === 'string' && planes.includes(p.plane) ? p.plane : planes[0] ?? 'p-red';
  const stars = tracks.map((_, i) => {
    const s: unknown = Array.isArray(p.stars) ? p.stars[i] : 0;
    return typeof s === 'number' && Number.isInteger(s) && s >= 0 && s <= 3 ? s : 0;
  });
  return {
    car, cars: [...new Set(cars)], plane, planes, stars, misses: counts(p.misses, 20), seen: counts(p.seen, 999),
    coins: nat(p.coins), nitro: nat(p.nitro, MAX_NITRO), flawless: nat(p.flawless), runs: nat(p.runs), words: nat(p.words),
    level: typeof p.level === 'number' ? Math.min(nat(p.level), tracks.length - 1) : guessLevel(stars, tracks.length),
    ...parseKit(p.kit, p.kitWon),
    toCar: nat(p.toCar, CAR_FINISHES - 1),
  };
}

/** A track opens once the one before it has at least one star, or once the child's level reaches it. */
export const unlocked = (p: Progress, track: number) => track === 0 || track <= p.level || (p.stars[track - 1] ?? 0) > 0;

/** A track below the child's level: practice, half the coins and no new car. */
export const isPractice = (p: Progress, track: number) => track < p.level;

/** Half the coins on a practice track. */
export const practiceCoins = (correct: number) => Math.ceil(correct / 2);

/** The next car a race without mistakes brings, if any are left. */
export const nextCar = (p: Progress): Car | undefined => CARS.find((c) => !p.cars.includes(c.id));
/** What a race without mistakes brings: a new car. */
export interface Prize {
  kind: 'car';
  item: Car;
}

export interface RaceOutcome {
  correct: number;
  hits: string[];
  missed: string[];
  asked: string[];
  /** Cones and storm clouds hit. */
  bumps: number;
  /** Wrong booster answers (a bigger booster missed, a wrong landing place). */
  boostMisses?: number;
  rows: number;
}

export const isFlawless = (o: RaceOutcome) => o.correct === o.rows && o.missed.length === 0 && o.bumps === 0 && !o.boostMisses;

/**
 * After a race: best stars, coins, a new car for a race without mistakes, word
 * counts. On a practice track (below the child's level) the coins are halved
 * and a race without mistakes brings no car: cars are won on the child's own
 * track and above, so an easy track can't be farmed. A plane track brings no
 * car: the flight game gives planes for its own goals (flight/logic.ts).
 */
export function recordRace(p: Progress, track: number, o: RaceOutcome, tracks: readonly Track[] = CAR_TRACKS): { progress: Progress; prize?: Prize; coins: number; practice: boolean } {
  const stars = [...p.stars];
  stars[track] = Math.max(stars[track] ?? 0, starsFor(o.correct));
  const misses = { ...p.misses };
  for (const id of o.missed) misses[id] = Math.min((misses[id] ?? 0) + 1, 20);
  for (const id of o.hits) {
    if (misses[id] === undefined) continue;
    if (misses[id]! <= 1) delete misses[id];
    else misses[id]!--;
  }
  const seen = { ...p.seen };
  for (const id of o.asked) seen[id] = Math.min((seen[id] ?? 0) + 1, 999);
  const flawless = isFlawless(o);
  const practice = isPractice(p, track);
  const coins = practice ? practiceCoins(o.correct) : o.correct + (flawless ? FLAWLESS_BONUS : 0);
  const air = tracks[track]?.vehicle === 'plane';
  const next = !practice && !air ? nextCar(p) : undefined;
  const finished = next && starsFor(o.correct) > 0 ? p.toCar + 1 : p.toCar;
  // one car a race at most: flawless, or the third finish since the last car
  const won = next && (flawless || finished >= CAR_FINISHES) ? next : undefined;
  const toCar = won ? 0 : Math.min(finished, CAR_FINISHES - 1);
  const prize: Prize | undefined = won ? { kind: 'car', item: won } : undefined;
  const cars = won ? [...p.cars, won.id] : p.cars;
  // in the air only flights on the own route or harder count as "without mistakes" (plane goals use it)
  const clean = flawless && !(air && practice);
  return {
    progress: { ...p, stars, misses, seen, cars, toCar, coins: p.coins + coins, flawless: p.flawless + (clean ? 1 : 0), runs: p.runs + 1, words: Math.min(p.words + o.correct, 1e6) },
    prize,
    coins,
    practice,
  };
}

// ---------- the smart level ----------

/** Smart-level rules: levels 1..n are the tracks of the game. */
export const levelRules = (tracks: readonly Track[]) => ({ maxLevel: tracks.length, minLevel: 1, up: 0.9, down: 0.6 }) as const;
export const LEVEL_RULES = levelRules(CAR_TRACKS);

/**
 * What the race tells the smart level: words, booster answers, and every cone
 * or storm cloud hit counts as a wrong answer. Only races on the child's own
 * track or above move the level (practice below changes nothing).
 */
export function levelStats(o: RaceOutcome, boostRight: number, boostTotal: number): { right: number; total: number } {
  return { right: o.correct + boostRight, total: o.rows + boostTotal + o.bumps };
}

/** Puts the smart level's decision (1-based) into the progress. */
export const withLevel = (p: Progress, level1: number, tracks: readonly Track[] = CAR_TRACKS): Progress => ({ ...p, level: Math.max(0, Math.min(tracks.length - 1, level1 - 1)) });

/** A nitro costs 3 to 9 coins; the price changes so counting stays a task. */
export const nitroPrice = (rng: Rng) => int(rng, 3, 9);

/** English lines of this game (besides the words and numbers Snake already has). */
export function englishLines(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of CARS) out[carLine(c.id)] = c.en;
  Object.assign(out, kitEnglish());
  out['race.go'] = 'Go!';
  out['race.great'] = 'Great!';
  out['race.yes'] = 'Yes!';
  out['race.welldone'] = 'Well done!';
  out['race.finish'] = 'Finish!';
  out['race.squat'] = 'Squat!';
  out['race.nitro'] = 'Nitro!';
  for (const [d, t] of Object.entries(DIR_WORDS)) out[`race.${d}`] = t;
  for (let n = 21; n < LINE_MAX; n++) out[`n${n}`] = numberWords(n);
  return out;
}

export const DIR_WORDS: Record<'left' | 'right' | 'up' | 'down', string> = { left: 'Left!', right: 'Right!', up: 'Up!', down: 'Down!' };

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const TENS_W = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];
/** 21–49 in words, "twenty-one"; the round tens are Snake's numbers. */
export function numberWords(n: number): string {
  const t = Math.floor(n / 10);
  return n % 10 ? `${TENS_W[t]}-${ONES[n % 10]}` : TENS_W[t]!;
}

export const PRAISE_LINES = ['race.great', 'race.yes', 'race.welldone', 'goodjob'];

// ---------- number line ----------

/**
 * The race is also a straight number line 0–50 (Siegler & Ramani: linear board
 * games build the mental number line). Every right word moves the car one
 * step; after rows 3, 6 and 8 a booster with a sum that gets harder from
 * track to track: pick the bigger booster, add two boosters, compare two
 * pairs, or roll back after an oil puddle (headwind for the plane).
 */
export const LINE_MAX = 50;
export const BOOST_AFTER: readonly number[] = [2, 5, 7];

export type BoostTask =
  /**
   * Two boosters, take the bigger; then where do we land. With `show` the
   * boosters carry two- or three-digit "power" numbers (see core/numberTier):
   * every ten (hundred) of power is one step, so 74 drives 7 steps.
   */
  | { kind: 'compare'; a: number; b: number; right: number; show?: [number, number] }
  /** Both boosters one after another: pos + a + b. */
  | { kind: 'sum'; a: number; b: number; right: number }
  /** Which pair gives more: a1+a2 or b1+b2; then land. */
  | { kind: 'pairs'; a: [number, number]; b: [number, number]; right: number; show?: [[number, number], [number, number]] }
  /** An oil puddle (headwind): pos − a. */
  | { kind: 'minus'; a: number; right: number };

const two = (rng: Rng, lo: number, hi: number): [number, number] => {
  const a = int(rng, lo, hi);
  let b = int(rng, lo, hi);
  while (b === a) b = int(rng, lo, hi);
  return [a, b];
};

/**
 * The booster task after row `after` on a track of difficulty `level`, starting
 * from `pos`. `tier` (core/numberTier) makes the comparisons two- or
 * three-digit once comparing small numbers is easy; the steps stay small.
 */
export function boosterTask(level: number, after: number, pos: number, rng: Rng, tier = 0): BoostTask {
  const k = BOOST_AFTER.indexOf(after);
  const land = (v: number) => Math.max(0, Math.min(LINE_MAX, pos + v));
  const compare = (lo: number, hi: number): BoostTask => {
    const [a, c] = two(rng, lo, hi);
    // same tens (43 vs 47) are the tricky comparisons worth practising
    const b = tier > 0 && rng() < 0.3 ? a : c;
    return { kind: 'compare', a, b, right: land(Math.max(a, b)), ...(tier > 0 ? { show: bigPair(a, b, tier, rng) } : {}) };
  };
  if (level === 0) return compare(2, k === 0 ? 4 : 6);
  if (level === 1) {
    if (k < 2) return compare(3, 9);
    const a = int(rng, 2, 4);
    const b = int(rng, 2, 4);
    return { kind: 'sum', a, b, right: land(a + b) };
  }
  if (level === 2) {
    if (k === 1 && pos >= 6) {
      const a = int(rng, 2, 4);
      return { kind: 'minus', a, right: land(-a) };
    }
    const a = int(rng, 2, 6);
    const b = int(rng, 2, 6);
    return { kind: 'sum', a, b, right: land(a + b) };
  }
  // level 3: compare two sums, or a bigger roll-back
  if (k === 1 && pos >= 8) {
    const a = int(rng, 3, 6);
    return { kind: 'minus', a, right: land(-a) };
  }
  let x: [number, number];
  let y: [number, number];
  do {
    x = [int(rng, 1, 6), int(rng, 1, 6)];
    y = [int(rng, 1, 6), int(rng, 1, 6)];
  } while (x[0] + x[1] === y[0] + y[1]);
  const u = tierUnit(tier);
  return {
    kind: 'pairs', a: x, b: y, right: land(Math.max(x[0] + x[1], y[0] + y[1])),
    ...(u > 1 ? { show: [[x[0] * u, x[1] * u], [y[0] * u, y[1] * u]] as [[number, number], [number, number]] } : {}),
  };
}

/** Which of the compare boosters is right: the bigger power when shown, else the bigger step. */
export function compareBest(t: Extract<BoostTask, { kind: 'compare' }>): 'a' | 'b' {
  const [x, y] = t.show ?? [t.a, t.b];
  return x > y ? 'a' : 'b';
}

/** The steps a booster really moves the car (what the child chose may differ for compare). */
export function boostSteps(t: BoostTask, chosen?: number): number {
  if (t.kind === 'compare') return chosen ?? Math.max(t.a, t.b);
  if (t.kind === 'sum') return t.a + t.b;
  if (t.kind === 'pairs') return chosen ?? Math.max(t.a[0] + t.a[1], t.b[0] + t.b[1]);
  return -t.a;
}

/** Three landing places: the right one and two neighbours on the line. */
export function landingOptions(pos: number, v: number, rng: Rng): number[] {
  const right = Math.max(0, Math.min(LINE_MAX, pos + v));
  const lo = v < 0 ? 0 : pos + 1;
  const hi = v < 0 ? pos - 1 : LINE_MAX;
  const near = shuffle(rng, [right - 2, right - 1, right + 1, right + 2].filter((x) => x >= lo && x <= hi && x !== right)).slice(0, 2);
  return shuffle(rng, [right, ...near]);
}

// ---------- the maze in the garage ----------

export interface Maze {
  cols: number;
  rows: number;
  /** walls[y][x] = [up, right, down, left] */
  walls: boolean[][][];
  start: { x: number; y: number };
  part: { x: number; y: number };
  exit: { x: number; y: number };
}

/**
 * A perfect maze (one way between any two cells) by depth-first search. The car
 * starts bottom left, the garage is top right, and the spare part waits in the
 * dead end farthest from the straight way: the child has to plan a detour.
 */
export function makeMaze(cols: number, rows: number, rng: Rng): Maze {
  const walls = Array.from({ length: rows }, () => Array.from({ length: cols }, () => [true, true, true, true]));
  const seen = Array.from({ length: rows }, () => Array.from({ length: cols }, () => false));
  const D = [[0, -1, 0, 2], [1, 0, 1, 3], [0, 1, 2, 0], [-1, 0, 3, 1]] as const;
  const stack = [{ x: 0, y: rows - 1 }];
  seen[rows - 1]![0] = true;
  while (stack.length) {
    const c = stack.at(-1)!;
    const next = shuffle(rng, D.filter(([dx, dy]) => {
      const nx = c.x + dx;
      const ny = c.y + dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[ny]![nx];
    }));
    if (!next.length) {
      stack.pop();
      continue;
    }
    const [dx, dy, w, back] = next[0]!;
    const n = { x: c.x + dx, y: c.y + dy };
    walls[c.y]![c.x]![w] = false;
    walls[n.y]![n.x]![back] = false;
    seen[n.y]![n.x] = true;
    stack.push(n);
  }
  const start = { x: 0, y: rows - 1 };
  const exit = { x: cols - 1, y: 0 };
  const fromStart = mazeDistances({ cols, rows, walls, start, part: start, exit }, start);
  const fromExit = mazeDistances({ cols, rows, walls, start, part: start, exit }, exit);
  // the part: the dead end that makes the longest detour off the start–exit way
  let part = exit;
  let best = -1;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const open = walls[y]![x]!.filter((b) => !b).length;
    const detour = fromStart[y]![x]! + fromExit[y]![x]! - fromStart[exit.y]![exit.x]!;
    if (open === 1 && (x !== start.x || y !== start.y) && (x !== exit.x || y !== exit.y) && detour > best) {
      best = detour;
      part = { x, y };
    }
  }
  return { cols, rows, walls, start, part, exit };
}

/** Steps from `from` to every cell. */
export function mazeDistances(m: Maze, from: { x: number; y: number }): number[][] {
  const d = Array.from({ length: m.rows }, () => Array.from({ length: m.cols }, () => -1));
  d[from.y]![from.x] = 0;
  const q = [from];
  const D = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
  while (q.length) {
    const c = q.shift()!;
    D.forEach(([dx, dy], i) => {
      if (m.walls[c.y]![c.x]![i]) return;
      const nx = c.x + dx;
      const ny = c.y + dy;
      if (d[ny]![nx]! >= 0) return;
      d[ny]![nx] = d[c.y]![c.x]! + 1;
      q.push({ x: nx, y: ny });
    });
  }
  return d;
}

/** Maze size grows with the track. */
export const mazeSize = (track: number): [number, number] => (track === 0 ? [5, 4] : track <= 2 ? [6, 5] : [7, 5]);

export const PUSHUPS = 10;

// ---------- repair from the event log ----------

/** What the event log knows about the race (game id 'race'): best stars per track, races, cars won, level. */
export interface RaceHistory {
  stars: number[];
  runs: number;
  words: number;
  cars: CarId[];
  /** The child's track (0-based) after the last race, or −1 when no race logged one. */
  level: number;
}

/**
 * Rebuilds the race history from the event log (run.start has the track,
 * run.end the stars, score, prize and level). The log is merged across devices
 * without losses, so it is the safety net when a save was lost or replaced.
 */
export function historyFromEvents(events: readonly GameEvent[], tracks: readonly Track[] = CAR_TRACKS, game = 'race'): RaceHistory {
  const trackOf = new Map<string, number>();
  const h: RaceHistory = { stars: tracks.map(() => 0), runs: 0, words: 0, cars: [], level: -1 };
  const known = new Set(CARS.map((c) => c.id));
  let lastAt = 0;
  for (const e of events) {
    if (e.game !== game || !e.run) continue;
    const d = e.data ?? {};
    if (e.type === 'run.start' && typeof d.track === 'number') trackOf.set(e.run, d.track);
    if (e.type !== 'run.end' || d.completed !== true) continue;
    h.runs++;
    if (typeof d.score === 'number') h.words += d.score;
    const t = trackOf.get(e.run);
    if (t !== undefined && t >= 0 && t < tracks.length && typeof d.stars === 'number') h.stars[t] = Math.max(h.stars[t]!, Math.min(3, d.stars));
    if (typeof d.prize === 'string' && known.has(d.prize as CarId) && !h.cars.includes(d.prize as CarId)) h.cars.push(d.prize as CarId);
    if (typeof d.level === 'number' && e.ts >= lastAt) {
      lastAt = e.ts;
      h.level = Math.max(0, Math.min(tracks.length - 1, Math.round(d.level)));
    }
  }
  return h;
}

/**
 * A save that knows less than the log (fewer races, fewer stars or cars) gets
 * the log's best values; nothing the save already has is taken away.
 * Returns undefined when the save is already complete.
 */
export function repairProgress(p: Progress, h: RaceHistory): Progress | undefined {
  const stars = p.stars.map((s, i) => Math.max(s, h.stars[i] ?? 0));
  const cars = [...new Set([...p.cars, ...h.cars])];
  const behind = h.runs > p.runs || stars.some((s, i) => s !== p.stars[i]) || cars.length !== p.cars.length;
  if (!behind) return undefined;
  return {
    ...p,
    stars,
    cars,
    runs: Math.max(p.runs, h.runs),
    words: Math.max(p.words, h.words),
    level: p.runs === 0 && h.level >= 0 ? h.level : p.level,
  };
}
