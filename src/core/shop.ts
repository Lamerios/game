/**
 * «Лавка Пломбира»: what the stars are for.
 *
 * Every star the child earns in the games (core/menuProgress: finished runs) is
 * money. The child spends it in the shop and pays with coins: big gold ten,
 * silver five, small one. When the coins on the counter are more than the
 * price, Plombir asks how much change he owes; the change comes back as coins.
 * A thing that costs more than the child has can be the goal of the piggy bank:
 * the menu and the shop show how much is still missing.
 *
 * What is sold (CATALOG):
 *  - treats: cheap, can be bought again and again, given to a crew member;
 *  - cabin things: bought once, stand in the captain's cabin;
 *  - dreams: big things (60–100) to save up for;
 *  - prizes from the parents: real-life rewards the parent adds in the parent
 *    panel (a trip to the cinema…); after buying, the child shows the parent.
 *
 * Every item is a word of the shared English dictionary (picture
 * public/snake/<id>.webp, clip en.<id>), and every price up to 49 and every ten
 * up to 100 has an English clip (en.n<price>), so shopping is English too.
 *
 * Pure logic plus a thin localStorage wrapper (SHOP_KEY, PRIZES_KEY).
 */

export const SHOP_KEY = 'yunga-shop';
export const PRIZES_KEY = 'yunga-shop-prizes';

export type Shelf = 'treat' | 'cabin' | 'dream' | 'prize';

export interface Item {
  /** Dictionary word id (picture + English clip); a parent prize has its own id. */
  id: string;
  price: number;
  shelf: Shelf;
  /** Russian name, for the bubble and the parent panel. */
  ru: string;
}

const item = (shelf: Shelf, id: string, price: number, ru: string): Item => ({ id, price, shelf, ru });

/**
 * Prices: a treat is a game or two (3–12), a cabin thing a good day (15–48),
 * a dream several days (60–100). Artemiy earned about 25 stars a day in
 * November–December 2026 (stats export 2026-12-13).
 */
export const CATALOG: readonly Item[] = [
  item('treat', 'cookie', 3, 'печенье'),
  item('treat', 'candy', 4, 'конфета'),
  item('treat', 'juice', 5, 'сок'),
  item('treat', 'donut', 6, 'пончик'),
  item('treat', 'icecream', 7, 'мороженое'),
  item('treat', 'cupcake', 8, 'кекс'),
  item('treat', 'pizza', 9, 'пицца'),
  item('treat', 'cake', 12, 'торт'),

  item('cabin', 'ball', 15, 'мяч'),
  item('cabin', 'kite', 17, 'воздушный змей'),
  item('cabin', 'drum', 19, 'барабан'),
  item('cabin', 'teddy', 21, 'мишка'),
  item('cabin', 'guitar', 24, 'гитара'),
  item('cabin', 'compass', 27, 'компас'),
  item('cabin', 'globe', 29, 'глобус'),
  item('cabin', 'telescope', 33, 'подзорная труба'),
  item('cabin', 'camera', 36, 'фотоаппарат'),
  item('cabin', 'robot', 39, 'робот'),
  item('cabin', 'swords', 43, 'сабли'),
  item('cabin', 'crown', 48, 'корона'),

  item('dream', 'trophy', 60, 'кубок'),
  item('dream', 'rocket', 70, 'ракета'),
  item('dream', 'castle', 80, 'замок'),
  item('dream', 'dragon', 90, 'дракон'),
  item('dream', 'diamond', 100, 'алмаз'),
];

/** Coins, biggest first. */
export const COINS = [10, 5, 1] as const;
export type Coin = (typeof COINS)[number];
export type Purse = Record<Coin, number>;

export const emptyPurse = (): Purse => ({ 10: 0, 5: 0, 1: 0 });
export const purseSum = (p: Purse) => COINS.reduce((a, c) => a + c * p[c], 0);

/** Fewest coins for an amount (how Plombir counts change, how new stars arrive). */
export function coinsFor(amount: number): Purse {
  const out = emptyPurse();
  let left = Math.max(0, Math.floor(amount));
  for (const c of COINS) {
    out[c] = Math.floor(left / c);
    left -= out[c] * c;
  }
  return out;
}

export const addPurse = (a: Purse, b: Purse): Purse => ({ 10: a[10] + b[10], 5: a[5] + b[5], 1: a[1] + b[1] });

export interface ShopSave {
  /** Coins the child holds. Their sum is always earned − spent (see reconcile). */
  purse: Purse;
  /** Stars spent in total. */
  spent: number;
  /** Cabin things and dreams bought (each once). */
  owned: string[];
  /** Treats bought, by id. */
  treats: Record<string, number>;
  /** Treats given, by crew member. */
  fed: Record<string, number>;
  /** Piggy-bank goal: an item id. */
  goal?: string;
  /** Parent prizes bought and not yet handed over, by prize id. */
  claimed: string[];
  /** Stars got for race/flight coins in the exchange, in total (they are money too). */
  swapped: number;
  /** The day (dayKey) of the last exchange and the stars got that day: the daily limit. */
  swapDay?: string;
  swapToday: number;
}

export const freshShop = (): ShopSave => ({ purse: emptyPurse(), spent: 0, owned: [], treats: {}, fed: {}, claimed: [], swapped: 0, swapToday: 0 });

const nat = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const counts = (v: unknown): Record<string, number> =>
  v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, n]) => [k, nat(n)]).filter(([, n]) => n)) : {};
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export function parseShop(raw: unknown): ShopSave {
  const s = (raw ?? {}) as Omit<Partial<ShopSave>, 'purse'> & { purse?: Record<string, unknown> };
  const p: Record<string, unknown> = s.purse ?? {};
  return {
    purse: { 10: nat(p[10]), 5: nat(p[5]), 1: nat(p[1]) },
    spent: nat(s.spent),
    owned: [...new Set(strings(s.owned))],
    treats: counts(s.treats),
    fed: counts(s.fed),
    ...(typeof s.goal === 'string' ? { goal: s.goal } : {}),
    claimed: strings(s.claimed),
    swapped: nat(s.swapped),
    ...(typeof s.swapDay === 'string' ? { swapDay: s.swapDay } : {}),
    swapToday: nat(s.swapToday),
  };
}

/** Stars the child can spend: everything earned (games and the coin exchange) minus what was spent. */
export const balanceOf = (earned: number, s: ShopSave) => Math.max(0, earned + s.swapped - s.spent);

/**
 * Makes the purse match the balance. New stars come in as the fewest coins;
 * if the purse holds more than the balance (another device spent stars), it is
 * counted again from scratch. Returns the stars that arrived.
 */
export function reconcile(s: ShopSave, earned: number): { save: ShopSave; arrived: number } {
  const want = balanceOf(earned, s);
  const have = purseSum(s.purse);
  if (have === want) return { save: s, arrived: 0 };
  if (have < want) return { save: { ...s, purse: addPurse(s.purse, coinsFor(want - have)) }, arrived: want - have };
  return { save: { ...s, purse: coinsFor(want) }, arrived: 0 };
}

/** Sum of coins put on the counter. */
export const traySum = (tray: readonly Coin[]) => tray.reduce((a, c) => a + c, 0);

/**
 * A coin on the counter that is not needed: without it the rest still pays.
 * Plombir points at it (paying 10 + 10 + 5 for 18 — the five is extra).
 * Returns the biggest such coin, or undefined.
 */
export function extraCoin(tray: readonly Coin[], price: number): Coin | undefined {
  const sum = traySum(tray);
  return [...tray].sort((a, b) => b - a).find((c) => sum - c >= price);
}

export type PayCheck = { ok: false; reason: 'short'; missing: number } | { ok: false; reason: 'extra'; coin: Coin } | { ok: true; change: number };

/** What happens when the child says «Плачу!». */
export function checkPay(tray: readonly Coin[], price: number): PayCheck {
  const sum = traySum(tray);
  if (sum < price) return { ok: false, reason: 'short', missing: price - sum };
  const coin = extraCoin(tray, price);
  if (coin !== undefined) return { ok: false, reason: 'extra', coin };
  return { ok: true, change: sum - price };
}

/** Takes the tray coins out of the purse (they must be there). */
export function takeFromPurse(purse: Purse, tray: readonly Coin[]): Purse {
  const out = { ...purse };
  for (const c of tray) {
    if (out[c] <= 0) throw new Error(`no coin ${c}`);
    out[c]--;
  }
  return out;
}

/**
 * Buys an item: the tray goes to Plombir, the change comes back as the fewest
 * coins. Throws if the tray does not pay or holds an extra coin.
 */
export function buy(s: ShopSave, it: Item, tray: readonly Coin[]): { save: ShopSave; change: number } {
  const check = checkPay(tray, it.price);
  if (!check.ok) throw new Error(`cannot pay: ${check.reason}`);
  const purse = addPurse(takeFromPurse(s.purse, tray), coinsFor(check.change));
  const next: ShopSave = { ...s, purse, spent: s.spent + it.price };
  if (it.shelf === 'treat') next.treats = { ...s.treats, [it.id]: (s.treats[it.id] ?? 0) + 1 };
  else if (it.shelf === 'prize') next.claimed = [...s.claimed, it.id];
  else next.owned = [...new Set([...s.owned, it.id])];
  if (s.goal === it.id) delete next.goal;
  return { save: next, change: check.change };
}

/** A bought treat given to a crew member. */
export const feed = (s: ShopSave, who: string): ShopSave => ({ ...s, fed: { ...s.fed, [who]: (s.fed[who] ?? 0) + 1 } });

/** The parent handed a prize over: it can be bought again. */
export const handOver = (s: ShopSave, prizeId: string): ShopSave => ({ ...s, claimed: s.claimed.filter((id) => id !== prizeId) });

/** Whether an item can still be bought (cabin things and dreams once, a prize until handed over). */
export const forSale = (s: ShopSave, it: Item) => it.shelf === 'treat' || (it.shelf === 'prize' ? !s.claimed.includes(it.id) : !s.owned.includes(it.id));

/**
 * Three answers for "how much?" (change, or how much is missing): the right one
 * and two near misses, never below 0, in a stable shuffled order.
 */
export function options(right: number, rnd: () => number): number[] {
  const near = [right - 1, right + 1, right - 2, right + 2, right + 10, right - 10, right + 5, right - 5].filter((n) => n >= 0 && n !== right);
  // The near misses a child really makes: off by one when counting on, off by ten when the tens slip.
  const pool = right >= 10 ? [right - 10, right + 10, right - 1, right + 1].filter((n) => n >= 0) : near;
  const picks: number[] = [];
  while (picks.length < 2 && pool.length) picks.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]!);
  for (const n of near) if (picks.length < 2 && !picks.includes(n)) picks.push(n);
  const all = [right, ...picks];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  return all;
}

// ---------- parent prizes ----------

export interface Prize {
  id: string;
  /** What the parent promises ("Поход в кино"). */
  name: string;
  price: number;
}

/** A prize can be paid with the coins that fit on the counter (27 tens). */
export const MAX_PRIZE_PRICE = 250;

export function parsePrizes(raw: unknown): Prize[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p): p is Prize => !!p && typeof p === 'object' && typeof p.id === 'string' && typeof p.name === 'string')
    .map((p) => ({ id: p.id, name: p.name.trim().slice(0, 40), price: Math.min(MAX_PRIZE_PRICE, Math.max(1, nat(p.price))) }))
    .filter((p) => p.name);
}

export const prizeItem = (p: Prize): Item => ({ id: p.id, price: p.price, shelf: 'prize', ru: p.name });

/** Catalog plus the parent's prizes. */
export const allItems = (prizes: readonly Prize[]): Item[] => [...CATALOG, ...prizes.map(prizeItem)];

export const findItem = (id: string | undefined, prizes: readonly Prize[] = []) => (id ? allItems(prizes).find((i) => i.id === id) : undefined);

/** Piggy bank: the goal, how much is there and how much is missing. */
export function goalOf(s: ShopSave, balance: number, prizes: readonly Prize[] = []) {
  const it = findItem(s.goal, prizes);
  if (!it || !forSale(s, it)) return undefined;
  return { item: it, have: Math.min(balance, it.price), missing: Math.max(0, it.price - balance) };
}

/** Whether a number has an English clip (en.n<price>): 0–49 and the tens up to 100. */
export const englishNumber = (n: number) => Number.isInteger(n) && n >= 0 && (n <= 49 || (n <= 100 && n % 5 === 0));

// ---------- the coin exchange (garage and hangar) ----------

/**
 * Race coins (garage) and flight coins (hangar) can be changed into stars.
 * One star costs RATE coins, and the rate is different every day and in each
 * place: the child counts groups — 3 stars at 4 coins is 4 + 4 + 4 = 3 × 4 —
 * which is how multiplication starts. At most SWAP_DAILY stars a day so the
 * shop prices (made for stars from games) still hold.
 */
export type SwapPlace = 'garage' | 'hangar';
export const SWAP_RATES = [2, 3, 4, 5] as const;
export const SWAP_DAILY = 10;
/** Stars in one exchange: up to five groups fit on the screen. */
export const SWAP_MAX = 5;

/** Coins for one star today in this place (stable for the day, differs between places). */
export function swapRate(day: string, place: SwapPlace): number {
  let h = place === 'garage' ? 7 : 13;
  for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return SWAP_RATES[h % SWAP_RATES.length]!;
}

/** Stars that can still be got for coins today. */
export const swapLeft = (s: ShopSave, day: string) => Math.max(0, SWAP_DAILY - (s.swapDay === day ? s.swapToday : 0));

/** The most stars the child can take now: coins, today's limit, the screen. */
export const swapMax = (coins: number, rate: number, left: number) => Math.max(0, Math.min(SWAP_MAX, Math.floor(coins / rate), left));

/** Records an exchange: `stars` more stars in the wallet (the coins are taken from the race/flight save by the caller). */
export function swapStars(s: ShopSave, stars: number, day: string): ShopSave {
  const n = nat(stars);
  const today = s.swapDay === day ? s.swapToday : 0;
  return { ...s, swapped: s.swapped + n, swapDay: day, swapToday: today + n };
}

// ---------- localStorage ----------

function store(): globalThis.Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

export function loadShop(): ShopSave {
  try {
    return parseShop(JSON.parse(store()?.getItem(SHOP_KEY) ?? '{}'));
  } catch {
    return freshShop();
  }
}

export function saveShop(s: ShopSave) {
  try {
    store()?.setItem(SHOP_KEY, JSON.stringify(s));
  } catch {
    /* private mode */
  }
}

export function loadPrizes(): Prize[] {
  try {
    return parsePrizes(JSON.parse(store()?.getItem(PRIZES_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

export function savePrizes(p: readonly Prize[]) {
  try {
    store()?.setItem(PRIZES_KEY, JSON.stringify(p));
  } catch {
    /* private mode */
  }
}
