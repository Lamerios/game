import { describe, expect, it } from 'vitest';
import {
  buy, CATALOG, checkPay, coinsFor, englishNumber, extraCoin, feed, forSale, freshShop, goalOf, handOver, options, parsePrizes,
  parseShop, prizeItem, purseSum, reconcile, type Coin,
} from '../src/core/shop';
import { mulberry32 } from '../src/games/common/rng';
import { progressFromEvents, totalStars } from '../src/core/menuProgress';
import type { GameEvent } from '../src/core/analytics';
import content from '../content/phrases.json';
import { existsSync } from 'node:fs';

const item = (id: string) => CATALOG.find((i) => i.id === id)!;

describe('shop', () => {
  it('sells dictionary words with pictures and English prices', () => {
    const words = content.english.words as Record<string, string>;
    for (const it of CATALOG) {
      expect(words[it.id], it.id).toBeDefined();
      expect(existsSync(`public/snake/${it.id}.webp`), it.id).toBe(true);
      expect(englishNumber(it.price), `${it.id} ${it.price}`).toBe(true);
      expect(words[`n${it.price}`], `n${it.price}`).toBeDefined();
    }
    expect(new Set(CATALOG.map((i) => i.id)).size).toBe(CATALOG.length);
  });

  it('every number that can be said in English has a clip', () => {
    const words = content.english.words as Record<string, string>;
    for (let n = 0; n <= 100; n++) if (englishNumber(n)) expect(words[`n${n}`], `n${n}`).toBeDefined();
  });

  it('counts coins and change', () => {
    expect(coinsFor(37)).toEqual({ 10: 3, 5: 1, 1: 2 });
    expect(purseSum(coinsFor(37))).toBe(37);
    expect(checkPay([10, 10], 23)).toEqual({ ok: false, reason: 'short', missing: 3 });
    expect(checkPay([10, 10, 10], 23)).toEqual({ ok: true, change: 7 });
    expect(checkPay([10, 5, 1, 1, 1], 18)).toEqual({ ok: true, change: 0 });
    // 10 + 10 + 5 for 18: the five is not needed.
    expect(extraCoin([10, 10, 5], 18)).toBe(5);
    expect(checkPay([10, 10, 5], 18)).toEqual({ ok: false, reason: 'extra', coin: 5 });
    // 10 + 5 + 5 for 12: one five can go (15 ≥ 12), the ten cannot (10 < 12).
    expect(extraCoin([10, 5, 5], 12)).toBe(5);
    expect(extraCoin([10, 5], 12)).toBeUndefined();
  });

  it('new stars arrive as coins; spending elsewhere recounts the purse', () => {
    const s0 = freshShop();
    const a = reconcile(s0, 27);
    expect(a.arrived).toBe(27);
    expect(a.save.purse).toEqual({ 10: 2, 5: 1, 1: 2 });
    const b = reconcile(a.save, 30);
    expect(b.arrived).toBe(3);
    expect(purseSum(b.save.purse)).toBe(30);
    expect(reconcile(b.save, 30).arrived).toBe(0);
    // Another device spent 20: the purse holds more than the balance.
    const c = reconcile({ ...b.save, spent: 20 }, 30);
    expect(purseSum(c.save.purse)).toBe(10);
  });

  it('buys with change and keeps purse = earned − spent', () => {
    const { save: s } = reconcile(freshShop(), 40);
    const tray: Coin[] = [10, 10, 10, 10];
    const { save, change } = buy(s, item('telescope'), tray);
    expect(change).toBe(40 - item('telescope').price);
    expect(save.spent).toBe(item('telescope').price);
    expect(purseSum(save.purse)).toBe(40 - save.spent);
    expect(save.owned).toContain('telescope');
    expect(forSale(save, item('telescope'))).toBe(false);
    expect(() => buy(s, item('telescope'), [10, 10])).toThrow();
    expect(() => buy(s, item('cookie'), [1, 1, 1, 1, 1, 10].slice(0, 4) as Coin[])).toThrow(); // 4 ones for 3: one extra
  });

  it('treats can be bought again and given to the crew', () => {
    const { save: s } = reconcile(freshShop(), 26);
    const a = buy(s, item('cookie'), [5]).save;
    const b = buy(a, item('cookie'), [1, 1, 1]).save;
    expect(b.treats.cookie).toBe(2);
    expect(forSale(b, item('cookie'))).toBe(true);
    expect(feed(feed(b, 'walrus'), 'walrus').fed.walrus).toBe(2);
  });

  it('piggy bank: goal, missing, cleared after buying', () => {
    const s = { ...reconcile(freshShop(), 50).save, goal: 'rocket' };
    expect(goalOf(s, 50)).toMatchObject({ have: 50, missing: 20 });
    const rich = reconcile(s, 75).save;
    expect(goalOf(rich, 75)!.missing).toBe(0);
    const after = buy(rich, item('rocket'), [10, 10, 10, 10, 10, 10, 10]).save;
    expect(after.goal).toBeUndefined();
    expect(goalOf(after, 75)).toBeUndefined();
  });

  it('parent prizes: bought until handed over', () => {
    const prizes = parsePrizes([{ id: 'p1', name: ' Кино ', price: 150 }, { id: 'p2', name: '', price: 3 }, 'junk']);
    expect(prizes).toEqual([{ id: 'p1', name: 'Кино', price: 150 }]);
    const it = prizeItem(prizes[0]!);
    const s = reconcile(freshShop(), 150).save;
    const bought = buy(s, it, Array(15).fill(10) as Coin[]).save;
    expect(bought.claimed).toEqual(['p1']);
    expect(forSale(bought, it)).toBe(false);
    expect(forSale(handOver(bought, 'p1'), it)).toBe(true);
  });

  it('answer options: the right one plus two near misses, none negative', () => {
    const rng = mulberry32(7);
    for (const right of [0, 1, 3, 7, 12, 25, 50]) {
      for (let k = 0; k < 20; k++) {
        const o = options(right, rng);
        expect(o).toHaveLength(3);
        expect(new Set(o).size).toBe(3);
        expect(o).toContain(right);
        expect(Math.min(...o)).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('cleans broken saves', () => {
    expect(parseShop('x')).toEqual(freshShop());
    expect(parseShop({ purse: { 10: -2, 5: 'a', 1: 3.7 }, spent: 9, owned: ['ball', 3], goal: 4 })).toEqual({
      ...freshShop(), purse: { 10: 0, 5: 0, 1: 3 }, spent: 9, owned: ['ball'],
    });
  });

  it('the shop never earns stars on the menu', () => {
    const ev = (game: string, data: GameEvent['data']): GameEvent => ({ v: 1, ts: 1, app: 'a', game, type: 'run.end', data });
    expect(totalStars(progressFromEvents([ev('jam', { completed: true, stars: 3 }), ev('shop', { completed: true })]))).toBe(3);
  });
});
