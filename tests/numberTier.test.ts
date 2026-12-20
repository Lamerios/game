import { beforeEach, describe, expect, it } from 'vitest';
import { bigPair, decideTier, numberTier, recordNumber, stepTier, TIER_MAX, type SkillTier } from '../src/core/numberTier';
import { boosterTask, boostSteps, BOOST_AFTER, compareBest, LINE_MAX } from '../src/games/race/logic';
import { mulberry32 } from '../src/games/common/rng';

class MemStorage {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}
(globalThis as { localStorage?: unknown }).localStorage ??= new MemStorage();

const ok = (n: number, ms = 3000) => Array.from({ length: n }, () => ({ ok: true, ms }));

describe('number tier', () => {
  beforeEach(() => localStorage.clear());

  it('goes up after six quick first tries, not after slow ones', () => {
    expect(decideTier({ tier: 0, recent: ok(5) })).toBe(0);
    expect(decideTier({ tier: 0, recent: ok(6) })).toBe(1);
    expect(decideTier({ tier: 0, recent: ok(6, 9000) })).toBe(0);
    expect(decideTier({ tier: TIER_MAX, recent: ok(8) })).toBe(0);
    // 7 of the last 8 is enough
    expect(decideTier({ tier: 1, recent: [...ok(3), { ok: false }, ...ok(4)] })).toBe(1);
  });

  it('goes down after three misses of four, never below zero', () => {
    const bad: SkillTier['recent'] = [{ ok: false }, { ok: true }, { ok: false }, { ok: false }];
    expect(decideTier({ tier: 1, recent: bad })).toBe(-1);
    expect(decideTier({ tier: 0, recent: bad })).toBe(0);
  });

  it('a step starts a fresh window', () => {
    let s: SkillTier = { tier: 0, recent: [] };
    const changes: number[] = [];
    for (let i = 0; i < 12; i++) {
      const r = stepTier(s, { ok: true, ms: 2000 });
      s = r.state;
      changes.push(r.change);
    }
    expect(s.tier).toBe(2);
    expect(changes.filter((c) => c === 1)).toHaveLength(2);
  });

  it('is shared through localStorage and survives junk', () => {
    expect(numberTier('compare')).toBe(0);
    for (let i = 0; i < 6; i++) recordNumber('compare', true, 1500);
    expect(numberTier('compare')).toBe(1);
    localStorage.setItem('yunga-number-tier', '{"compare":{"tier":99}}');
    expect(numberTier('compare')).toBe(0);
    localStorage.setItem('yunga-number-tier', 'oops');
    expect(numberTier('compare')).toBe(0);
  });

  it('big pairs keep the order of their steps and have the right digits', () => {
    const rng = mulberry32(3);
    for (let i = 0; i < 500; i++) {
      for (const tier of [1, 2]) {
        const a = 2 + Math.floor(rng() * 8);
        const b = rng() < 0.3 ? a : 2 + Math.floor(rng() * 8);
        const [x, y] = bigPair(a, b, tier, rng);
        const lo = tier === 1 ? 10 : 100;
        for (const n of [x, y]) expect(n >= lo && n < lo * 10, `${n}`).toBe(true);
        expect(x).not.toBe(y);
        if (a > b) expect(x).toBeGreaterThan(y);
        if (a < b) expect(x).toBeLessThan(y);
      }
    }
  });
});

describe('boosters with big numbers', () => {
  it('compare and pairs show two- and three-digit numbers, steps stay small', () => {
    const rng = mulberry32(9);
    for (const tier of [1, 2]) {
      const seen = new Set<string>();
      for (let i = 0; i < 300; i++)
        for (const level of [0, 1, 3])
          for (const after of BOOST_AFTER) {
            const pos = Math.floor(rng() * 12);
            const t = boosterTask(level, after, pos, rng, tier);
            seen.add(t.kind);
            expect(t.right).toBe(Math.max(0, Math.min(LINE_MAX, pos + boostSteps(t))));
            const unit = tier === 1 ? 10 : 100;
            if (t.kind === 'compare') {
              expect(t.show).toBeDefined();
              const [x, y] = t.show!;
              expect(Math.floor(x / unit)).toBe(t.a);
              expect(Math.floor(y / unit)).toBe(t.b);
              expect(compareBest(t) === 'a' ? x : y).toBe(Math.max(x, y));
              expect(Math.max(t.a, t.b)).toBeLessThanOrEqual(9);
            }
            if (t.kind === 'pairs') expect(t.show![0][0]).toBe(t.a[0] * unit);
          }
      expect(seen.has('compare') && seen.has('pairs')).toBe(true);
    }
  });

  it('tier 0 is the old small game', () => {
    const t = boosterTask(0, BOOST_AFTER[0]!, 0, mulberry32(1), 0);
    expect(t.kind).toBe('compare');
    expect('show' in t).toBe(false);
  });
});
