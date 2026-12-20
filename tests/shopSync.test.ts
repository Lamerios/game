import { describe, expect, it } from 'vitest';
import { balanceOf, buy, coinsFor, freshShop, ledgerFromEvents, mergeLedger, parseShop, reconcile, sameShop, CATALOG } from '../src/core/shop';
import { planMerge, SNAPSHOT_FORMAT, type Snapshot } from '../src/core/sync/merge';

const day = (ts: number) => new Date(ts).toISOString().slice(0, 10);
const ev = (ts: number, type: string, data: Record<string, string | number> = {}, game = 'shop') => ({ v: 1 as const, ts, app: 'a', game, type, data });
const item = (id: string) => CATALOG.find((i) => i.id === id)!;

describe('shop after sync', () => {
  it('the bug of 2026-12-20: a fresh phone save beats the laptop purchases, the log brings them back', () => {
    // Laptop: 100 stars earned, ruler bought twice (level 2), a cookie, a crown.
    let laptop = reconcile(freshShop(), 300).save;
    const log = [];
    let t = 1000;
    for (const id of ['ruler', 'ruler', 'cookie', 'crown']) {
      const it = id === 'ruler' && laptop.owned.includes('ruler') ? { ...item('ruler'), price: 40 } : item(id);
      laptop = buy(laptop, it, Array(Math.ceil(it.price / 10)).fill(10)).save;
      log.push(ev(t++, 'shop.buy', { item: id, price: it.price, change: 0 }));
    }
    log.push(ev(t++, 'swap.done', { stars: 4, rate: 3, coins: 12, misses: 0 }, 'race'));
    log.push(ev(t++, 'shop.bonus', { n: 2, item: 'ruler' }));
    log.push(ev(t++, 'feed', { item: 'cookie', who: 'pykhtelkin' }));

    // Phone opened the shop later with nothing bought: its save is newer and wins the key.
    const phone = reconcile(freshShop(), 300).save;
    const remote: Snapshot = {
      format: SNAPSHOT_FORMAT, version: 1, device: 'phone', savedAt: 9e12, attempts: [], events: [],
      local: { 'yunga-shop': { v: JSON.stringify(phone), t: 9e12 } },
    };
    const plan = planMerge({ local: { 'yunga-shop': { v: JSON.stringify(laptop), t: 5000 } }, attemptKeys: new Set(), eventPrints: new Set() }, [remote]);
    const overwritten = parseShop(JSON.parse(plan.local['yunga-shop']!.v!));
    expect(overwritten.owned).toEqual([]); // what Nikita saw: empty cabin, all stars back

    const fixed = mergeLedger(overwritten, ledgerFromEvents(log, day));
    expect(fixed.spent).toBe(laptop.spent);
    expect(fixed.spent).toBe(25 + 40 + 3 + 120);
    expect(fixed.owned.sort()).toEqual(['crown', 'ruler']);
    expect(fixed.levels).toEqual({ ruler: 2 });
    expect(fixed.treats).toEqual({ cookie: 1 });
    expect(fixed.fed).toEqual({ pykhtelkin: 1 });
    expect(fixed.swapped).toBe(4);
    expect(fixed.bonus).toBe(2);
    expect(balanceOf(300, fixed)).toBe(300 + 4 + 2 - 188);
    // Purse recounted to the balance.
    expect(reconcile(fixed, 300).save.purse).toEqual(coinsFor(118));
    // Second pass changes nothing (no endless rewrites between devices).
    expect(sameShop(fixed, mergeLedger(fixed, ledgerFromEvents(log, day)))).toBe(true);
  });

  it('purchases on two devices at once both count', () => {
    const a = buy(reconcile(freshShop(), 100).save, item('ball'), [10, 10, 10]).save; // laptop: ball 28
    const log = [ev(1, 'shop.buy', { item: 'ball', price: 28 }), ev(2, 'shop.buy', { item: 'teapot', price: 30 })]; // phone: teapot
    const m = mergeLedger(a, ledgerFromEvents(log, day));
    expect(m.owned.sort()).toEqual(['ball', 'teapot']);
    expect(m.spent).toBe(58);
  });

  it('keeps what the save knows beyond the log (trimmed or older events)', () => {
    const s = { ...freshShop(), spent: 500, owned: ['globe'], bonus: 9, swapped: 7 };
    const m = mergeLedger(s, ledgerFromEvents([ev(1, 'shop.buy', { item: 'ball', price: 28 })], day));
    expect(m.spent).toBe(500);
    expect(m.owned.sort()).toEqual(['ball', 'globe']);
    expect(m.bonus).toBe(9);
    expect(m.swapped).toBe(7);
  });

  it('parent prizes: bought on another device comes back, a hand-over with id clears it', () => {
    const bought = [ev(10, 'shop.buy', { item: 'p1', price: 50 })];
    expect(mergeLedger(freshShop(), ledgerFromEvents(bought, day)).claimed).toEqual(['p1']);
    const given = [...bought, ev(11, 'prize.given', { prize: 'p1' }, 'parent')];
    expect(mergeLedger({ ...freshShop(), claimed: ['p1'] }, ledgerFromEvents(given, day)).claimed).toEqual([]);
    // An old hand-over without the id: earlier buys are not trusted, the save decides.
    const old = [...bought, ev(12, 'prize.given', {}, 'parent')];
    expect(mergeLedger(freshShop(), ledgerFromEvents(old, day)).claimed).toEqual([]);
  });

  it('exchange limit of the day comes from the log too', () => {
    const today = day(Date.UTC(2026, 11, 20, 10));
    const log = [ev(Date.UTC(2026, 11, 20, 10), 'swap.done', { stars: 5 }, 'flight'), ev(Date.UTC(2026, 11, 20, 11), 'swap.done', { stars: 3 }, 'race')];
    const m = mergeLedger(freshShop(), ledgerFromEvents(log, day));
    expect(m.swapDay).toBe(today);
    expect(m.swapToday).toBe(8);
  });
});
