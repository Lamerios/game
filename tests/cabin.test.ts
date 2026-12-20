import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { analytics } from '../src/core/analytics';
import { CATALOG, loadShop, saveShop, freshShop, SHOP_KEY } from '../src/core/shop';
import { armBoost, collectBoost } from '../src/games/shop/boost';
import { SLOTS } from '../src/games/shop/cabinArt';

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
});

describe('captain cabin', () => {
  it('every cabin thing and dream has its own place', () => {
    for (const it of CATALOG.filter((i) => i.shelf === 'cabin' || i.shelf === 'dream')) expect(SLOTS[it.id], it.id).toBeDefined();
  });

  it('an improved thing gives bonus stars for finished games, up to three', () => {
    saveShop(freshShop());
    armBoost('snake', 'guitar', 3);
    analytics.startRun('race').end({ completed: true }); // another game: nothing
    analytics.startRun('snake').end({ completed: false }); // left in the middle: nothing
    for (let i = 0; i < 4; i++) analytics.startRun('snake').end({ completed: true, stars: 3 });
    expect(loadShop().bonus).toBe(6);
    expect(collectBoost()).toEqual({ item: 'guitar', got: 6 });
    expect(collectBoost()).toBeUndefined();
    expect(mem.has(SHOP_KEY)).toBe(true);
  });

  it('a level-1 thing gives no bonus', () => {
    saveShop(freshShop());
    armBoost('snake', 'guitar', 1);
    analytics.startRun('snake').end({ completed: true });
    expect(loadShop().bonus).toBe(0);
    expect(collectBoost()).toBeUndefined();
  });
});
