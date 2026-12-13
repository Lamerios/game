import { describe, expect, it } from 'vitest';
import { BREAK_MS, minutesOf, restState, sittingStep, type Sitting } from '../src/core/playTime';
import { needsWarmup, warmupOptions, warmupWords, weekGame, weekOf, weekRuns, weekStart, WEEK_GAMES } from '../src/core/daily';
import { decideLevel, emptyMemory } from '../src/core/smartLevel';
import type { WordLog } from '../src/core/wordLog';
import type { GameEvent } from '../src/core/analytics';
import { mulberry32 } from '../src/games/common/rng';

const M = 60000;

describe('soft finish', () => {
  it('counts a sitting until a 15-minute break', () => {
    let s: Sitting | undefined;
    for (let t = 0; t <= 20 * M; t += M) s = sittingStep(s, t);
    expect(minutesOf(s, 20 * M)).toBe(20);
    s = sittingStep(s, 20 * M + BREAK_MS + 1);
    expect(minutesOf(s, 20 * M + BREAK_MS + 1)).toBe(0);
    expect(s.start).toBe(20 * M + BREAK_MS + 1);
  });

  it('offers a chest after the limit, allows one more game, then only rest', () => {
    const s: Sitting = { start: 0, last: 26 * M };
    expect(restState(s, 25, 26 * M)).toBe('offer');
    expect(restState(s, 30, 26 * M)).toBe('play');
    expect(restState(s, 0, 26 * M)).toBe('play');
    // one more chosen at 26 min: still playing it…
    const more = { ...s, oneMore: 26 * M };
    expect(restState(more, 25, 26 * M)).toBe('play');
    // …back in the menu after that game: only the rest
    expect(restState({ ...more, last: 30 * M }, 25, 30 * M)).toBe('final');
    expect(restState({ ...s, rested: 27 * M }, 25, 27 * M)).toBe('final');
    // a parent's bonus moves the limit; a break ends it all
    expect(restState({ ...s, bonus: 15 }, 25, 26 * M)).toBe('play');
    expect(restState(s, 25, 26 * M + BREAK_MS + 1)).toBe('play');
  });
});

describe('warm-up and task of the week', () => {
  const now = new Date(2026, 11, 13, 12).getTime();
  const entry = (due: number, box = 1) => ({ box, due, seen: 2, right: 1, wrong: 1, first: 0, last: 0, games: ['race'] });
  const log: WordLog = { cat: entry(now - 3000), dog: entry(now - 2000), apple: entry(now - 1000), sun: entry(now + 86400000, 2), car: entry(now - 500) };
  const pool = ['cat', 'dog', 'apple', 'sun', 'car', 'tree', 'fish'];

  it('picks due words, most overdue first, once a day', () => {
    expect(warmupWords(log, pool, now)).toEqual(['cat', 'dog', 'apple', 'car']);
    expect(needsWarmup(undefined, log, pool, now)).toBe(true);
    expect(needsWarmup('2026-12-13', log, pool, now)).toBe(false);
    expect(needsWarmup(undefined, { cat: entry(now - 1) }, pool, now)).toBe(false);
  });

  it('shows the word among known ones', () => {
    const opts = warmupOptions('cat', log, pool, mulberry32(3));
    expect(opts).toHaveLength(3);
    expect(opts).toContain('cat');
    expect(opts.every((o) => log[o])).toBe(true);
  });

  it('rotates the game of the week and counts finished games since Monday', () => {
    const w = weekOf(now);
    expect(weekOf(now + 86400000)).toBe(w + 1); // Sunday → Monday
    expect(new Date(weekStart(now)).getDay()).toBe(1);
    expect(weekGame(w, [...WEEK_GAMES])).not.toBe(weekGame(w + 1, [...WEEK_GAMES]));
    expect(weekGame(w, ['menu'])).toBeUndefined();
    const ev = (ts: number, completed: boolean): GameEvent => ({ v: 1, ts, app: 'a', game: 'flight', type: 'run.end', run: String(ts), data: { completed } });
    expect(weekRuns([ev(now - 1000, true), ev(now - 2000, false), ev(weekStart(now) - 1, true)], 'flight', now)).toBe(1);
  });
});

describe('smart level after three stars', () => {
  it('does not go down after a three-star game', () => {
    const d = decideLevel(3, { right: 5, total: 10, stars: 3 }, emptyMemory(), { maxLevel: 5 });
    expect(d.change).toBe(0);
    expect(decideLevel(3, { right: 5, total: 10 }, emptyMemory(), { maxLevel: 5 }).change).toBe(-1);
  });
});
