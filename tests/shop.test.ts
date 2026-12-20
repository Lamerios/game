import { describe, expect, it } from 'vitest';
import {
  buy, CATALOG, checkPay, coinsFor, englishNumber, extraCoin, feed, forSale, freshShop, goalOf, handOver, options, parsePrizes,
  parseShop, prizeItem, purseSum, reconcile, MAX_PRIZE_PRICE, STARS_PER_PLAY_DAY, type Coin,
  addBonus, balanceOf, boostOf, levelOf, offerOf, upgradePrice,
  swapLeft, swapMax, swapRate, swapStars, SWAP_DAILY, SWAP_MAX, SWAP_RATES,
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
    for (let n = 0; n <= 250; n++) if (englishNumber(n)) expect(words[`n${n}`], `n${n}`).toBeDefined();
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
    const { save, change } = buy(s, item('key'), tray);
    expect(change).toBe(7);
    expect(save.spent).toBe(33);
    expect(purseSum(save.purse)).toBe(40 - save.spent);
    expect(save.owned).toContain('key');
    expect(forSale(save, item('key'))).toBe(true); // can be improved now
    expect(levelOf(save, 'key')).toBe(1);
    expect(forSale(buy(reconcile(freshShop(), 300).save, item('crown'), Array<Coin>(12).fill(10)).save, item('crown'))).toBe(false);
    expect(() => buy(s, item('key'), [10, 10])).toThrow();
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
    const s = { ...reconcile(freshShop(), 50).save, goal: 'globe' };
    expect(goalOf(s, 50)).toMatchObject({ have: 50, missing: 50 });
    const rich = reconcile(s, 105).save;
    expect(goalOf(rich, 105)!.missing).toBe(0);
    const after = buy(rich, item('globe'), Array<Coin>(10).fill(10)).save;
    expect(after.goal).toBeUndefined();
    expect(goalOf(after, 105)).toBeUndefined();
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

  it('prices follow real earnings: treats under half a play day, cabin 0.8–3.5 days, dreams 4–8.5 days', () => {
    for (const it of CATALOG) {
      const days = it.price / STARS_PER_PLAY_DAY;
      if (it.shelf === 'treat') expect(days, it.id).toBeLessThan(0.5);
      if (it.shelf === 'cabin') expect(days >= 0.8 && days <= 3.5, it.id).toBe(true);
      if (it.shelf === 'dream') expect(days >= 4 && days <= 8.5, it.id).toBe(true);
      // Every price fits on the counter (27 coins).
      expect(it.price, it.id).toBeLessThanOrEqual(MAX_PRIZE_PRICE);
    }
  });

  it('every cabin thing opens its own mini-game, and every menu game has one', async () => {
    const { GAMES } = await import('../src/games/registry');
    const cabin = CATALOG.filter((i) => i.shelf === 'cabin');
    const games = cabin.map((i) => i.game);
    for (const g of games) expect(GAMES.some((x) => x.id === g), String(g)).toBe(true);
    expect(new Set(games).size).toBe(cabin.length);
    for (const g of GAMES.filter((x) => !x.hidden)) expect(games, g.id).toContain(g.id);
  });

  it('cabin things level up twice with rising prices and bonus stars', () => {
    const globe = item('globe');
    let s = reconcile(freshShop(), 1000).save;
    s = buy(s, globe, Array<Coin>(10).fill(10)).save;
    expect(levelOf(s, 'globe')).toBe(1);
    const up2 = offerOf(s, globe);
    expect(up2).toMatchObject({ level: 2, price: 150 });
    expect(forSale(s, globe)).toBe(true);
    s = buy(s, up2, Array<Coin>(15).fill(10)).save;
    expect(levelOf(s, 'globe')).toBe(2);
    const up3 = offerOf(s, globe);
    expect(up3).toMatchObject({ level: 3, price: 250 });
    s = buy(s, up3, Array<Coin>(25).fill(10)).save;
    expect(levelOf(s, 'globe')).toBe(3);
    expect(forSale(s, globe)).toBe(false);
    expect(s.spent).toBe(500);
    expect(boostOf(1)).toBe(0);
    expect(boostOf(2)).toBe(1);
    expect(boostOf(3)).toBe(2);
    // Bonus stars are money too.
    const b = addBonus(s, 2);
    expect(balanceOf(1000, b)).toBe(502);
    expect(purseSum(reconcile(b, 1000).save.purse)).toBe(502);
    expect(parseShop(JSON.parse(JSON.stringify(b)))).toEqual(b);
    // Every improvement price fits on the counter and is said in English.
    for (const it of CATALOG.filter((i) => i.shelf === 'cabin')) {
      for (const lv of [2, 3]) {
        const p = upgradePrice(it, lv);
        expect(p, `${it.id} ${lv}`).toBeLessThanOrEqual(MAX_PRIZE_PRICE);
        expect(englishNumber(p), `${it.id} ${lv} ${p}`).toBe(true);
      }
    }
  });

  it('old saves without levels still load', () => {
    const s = parseShop({ purse: { 10: 1 }, spent: 5, owned: ['ball'] });
    expect(s.levels).toEqual({});
    expect(s.bonus).toBe(0);
    expect(levelOf(s, 'ball')).toBe(1);
    expect(levelOf(s, 'kite')).toBe(0);
  });
});

describe('coin exchange', () => {
  it('rate is 2–5, stable for the day, can differ between garage and hangar', () => {
    const days = Array.from({ length: 60 }, (_, i) => `2026-12-${String((i % 28) + 1).padStart(2, '0')}`);
    for (const d of days) {
      expect(SWAP_RATES).toContain(swapRate(d, 'garage'));
      expect(swapRate(d, 'garage')).toBe(swapRate(d, 'garage'));
    }
    expect(days.some((d) => swapRate(d, 'garage') !== swapRate(d, 'hangar'))).toBe(true);
    expect(new Set(days.map((d) => swapRate(d, 'hangar'))).size).toBeGreaterThan(2);
  });

  it('stars from coins go into the balance and count toward the daily limit', () => {
    let s = freshShop();
    expect(swapLeft(s, '2026-12-20')).toBe(SWAP_DAILY);
    s = swapStars(s, 3, '2026-12-20');
    expect(balanceOf(5, s)).toBe(8);
    expect(swapLeft(s, '2026-12-20')).toBe(SWAP_DAILY - 3);
    s = swapStars(s, 2, '2026-12-20');
    expect(swapLeft(s, '2026-12-20')).toBe(SWAP_DAILY - 5);
    // a new day starts the limit again, the total stays
    expect(swapLeft(s, '2026-12-21')).toBe(SWAP_DAILY);
    s = swapStars(s, 4, '2026-12-21');
    expect(s.swapped).toBe(9);
    expect(s.swapToday).toBe(4);
    expect(parseShop(JSON.parse(JSON.stringify(s)))).toEqual(s);
    // the purse gets the new stars as coins
    expect(reconcile(freshShop(), 0).arrived).toBe(0);
    expect(reconcile(s, 1).arrived).toBe(10);
  });

  it('max stars: coins, limit and five bags', () => {
    expect(swapMax(0, 3, 10)).toBe(0);
    expect(swapMax(11, 3, 10)).toBe(3);
    expect(swapMax(100, 2, 10)).toBe(SWAP_MAX);
    expect(swapMax(100, 2, 2)).toBe(2);
  });

  it('old saves without the exchange parse to zero', () => {
    const s = parseShop({ spent: 4 });
    expect(s.swapped).toBe(0);
    expect(s.swapToday).toBe(0);
    expect(balanceOf(10, s)).toBe(6);
  });
});
