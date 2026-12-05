import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/games/common/rng';
import { ENGLISH } from '../src/core/phrases';
import { wordById } from '../src/core/dictionary';
import {
  alongCourse, arrivalMs, boatX, fits, HULL_HALF, isClean, itemOf, LANES, MAX_LEVEL, NOT_CARGO, perfectInMs, placeBoats, planRound,
  promptClips, promptText, readSave, spec, starsFor, TASKS_PER_ROUND, timing, traceShot, TUBE, wrapX, type BoatState,
} from '../src/games/torpedo/logic';
import { COLLECTIONS, LEVELS } from '../src/games/common/collections';

const POOL = ['apple', 'banana', 'ball', 'cake', 'key', 'book', 'chair', 'cup', 'hat', 'pizza'];

const advance = (boats: BoatState[], ms: number) => boats.map((b) => ({ ...b, x: boatX(b.x, b.vx, ms) }));

describe('torpedo: tasks', () => {
  it('has exactly one boat that fits the words, on every level', () => {
    for (let level = 1; level <= MAX_LEVEL; level++) {
      for (let seed = 1; seed <= 60; seed++) {
        const rng = mulberry32(seed);
        const tasks = planRound(level, rng, POOL.slice(0, 6), POOL);
        expect(tasks).toHaveLength(TASKS_PER_ROUND);
        for (const t of tasks) {
          expect(t.boats).toHaveLength(spec(level).boats);
          expect(spec(level).kinds).toContain(t.kind);
          expect(t.boats.filter((f) => fits(t, f))).toHaveLength(1);
          expect(fits(t, t.boats[t.answer]!)).toBe(true);
          for (const l of t.lanes) expect(l).toBeLessThan(spec(level).lanes);
          // every lane of the level is in use (blocking boats exist from level 3)
          expect(new Set(t.lanes).size).toBe(Math.min(spec(level).lanes, t.boats.length));
        }
        expect(tasks[0]!.lanes[tasks[0]!.answer]).toBe(0);
      }
    }
  });

  it('says every prompt with existing English clips', () => {
    for (let level = 1; level <= MAX_LEVEL; level++) {
      const tasks = planRound(level, mulberry32(level * 7), POOL, POOL);
      for (const t of tasks) {
        for (const id of promptClips(t)) expect(ENGLISH[id], id).toBeDefined();
        expect(promptText(t, (id) => ENGLISH[id]!)).toMatch(/^Find the .+!$/);
        const item = itemOf(t);
        for (const part of item.split('+')) expect(wordById(part), part).toBeDefined();
      }
    }
  });

  it('keeps boats and boxes off the sails', () => {
    for (const id of ['boat', 'ship', 'box']) expect(NOT_CARGO.has(id)).toBe(true);
  });
});

describe('torpedo: aiming', () => {
  it('wraps and measures along the course', () => {
    expect(wrapX(wrapX(5000))).toBeCloseTo(wrapX(5000));
    expect(alongCourse(TUBE.x - 100, 50)).toBe(-100);
    expect(alongCourse(TUBE.x - 100, -50)).toBe(100);
  });

  it('puts the right moment a few seconds away, and a shot then meets the target or a near blocker', () => {
    for (let level = 1; level <= MAX_LEVEL; level++) {
      const s = spec(level);
      for (let seed = 1; seed <= 40; seed++) {
        const rng = mulberry32(seed * 31 + level);
        for (const t of planRound(level, rng, POOL, POOL)) {
          const boats = placeBoats(t, s, rng);
          const tg = boats[t.answer]!;
          const wait = perfectInMs(tg.x, tg.vx, tg.lane, s.unitMs);
          expect(wait).toBeGreaterThanOrEqual(2600 - 1);
          // Boats of one lane never overlap.
          for (let lane = 0; lane < s.lanes; lane++) {
            const xs = boats.filter((b) => b.lane === lane).map((b) => b.x).sort((a, b) => a - b);
            for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeGreaterThan(2 * HULL_HALF * LANES[lane]!.s);
          }
          const res = traceShot(advance(boats, wait), s.unitMs, s.lanes);
          expect(res.kind).toBe('hit');
          if (res.kind === 'hit' && res.boat !== t.answer) expect(res.lane).toBeLessThan(tg.lane);
        }
      }
    }
  });

  it('tells early from late', () => {
    const unit = 600;
    const b: BoatState = { x: 0, vx: 100, lane: 0, scale: 1 };
    const perfect = perfectInMs(b.x, b.vx, b.lane, unit);
    expect(timing(advance([b], perfect - 1500)[0]!, unit)).toBe('early');
    expect(timing(advance([b], perfect + 1500)[0]!, unit)).toBe('late');
    expect(traceShot(advance([b], perfect - 1500), unit, 1).kind).toBe('miss');
    expect(arrivalMs(2, unit)).toBe(1800);
  });

  it('lets a near boat block a far shot', () => {
    const unit = 600;
    const far: BoatState = { x: 0, vx: 80, lane: 1, scale: LANES[1]!.s };
    const wait = perfectInMs(far.x, far.vx, far.lane, unit);
    const atFire = boatX(far.x, far.vx, wait);
    // A near boat that is right in front of the tube when the torpedo passes lane 0.
    const near: BoatState = { x: TUBE.x - (100 * arrivalMs(0, unit)) / 1000, vx: 100, lane: 0, scale: 1 };
    const res = traceShot([{ ...far, x: atFire }, near], unit, 2);
    expect(res).toMatchObject({ kind: 'hit', boat: 1, lane: 0 });
  });
});

describe('torpedo: scoring and saves', () => {
  it('counts clean tasks and gives stars', () => {
    expect(isClean(0, 1)).toBe(true);
    expect(isClean(0, 2)).toBe(false);
    expect(isClean(1, 0)).toBe(false);
    expect(starsFor(5, 6, false)).toBe(3);
    expect(starsFor(5, 6, true)).toBe(2);
    expect(starsFor(3, 6, false)).toBe(2);
    expect(starsFor(1, 6, false)).toBe(1);
  });

  it('reads broken saves as level 1', () => {
    expect(readSave(null).level).toBe(1);
    expect(readSave('{"level":4}').level).toBe(4);
    expect(readSave('{"level":99}').level).toBe(1);
    expect(readSave('nope').level).toBe(1);
  });

  it('has a collection and a level ladder', () => {
    expect(LEVELS.torpedo).toBe(MAX_LEVEL);
    for (const id of COLLECTIONS.torpedo!.items) expect(wordById(id), id).toBeDefined();
  });
});
