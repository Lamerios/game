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
 *  - dreams: big things (120–250) to save up for;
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
  /** Cabin things: the mini-game (registry id) the thing opens in the cabin. */
  game?: string;
}

const item = (shelf: Shelf, id: string, price: number, ru: string, game?: string): Item => ({ id, price, shelf, ru, ...(game ? { game } : {}) });

/**
 * How many stars a play day brings, for pricing. Artemiy's log 14.11–13.12.2026:
 * 459 stars in 11 active days (42 a day in ~40-minute sittings), 16 a calendar
 * day. Since PR #47 a day stops softly after 25 minutes, so a play day is
 * about 30 stars, three or four play days a week.
 */
export const STARS_PER_PLAY_DAY = 30;

/**
 * Prices, in play days (STARS_PER_PLAY_DAY):
 *  - a treat is a game or two (3–12 stars, under half a day);
 *  - a cabin thing is one to three days (25–100); there is one for every
 *    mini-game, and in the cabin it opens that game;
 *  - a dream is four to eight days (120–250) of saving up.
 * The whole cabin plus the dreams is about 67 play days; with both improvements
 * of every cabin thing about 185 (most of a year at three or four days a week).
 * Stars earned before the shop opened (≈ 460 by mid-December) buy the cheap
 * half of the cabin straight away; after that a new thing every two days.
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

  item('cabin', 'ruler', 25, 'линейка', 'anchor'),
  item('cabin', 'ball', 28, 'мяч', 'machine'),
  item('cabin', 'teapot', 30, 'чайник', 'galley'),
  item('cabin', 'key', 33, 'ключ', 'cabins'),
  item('cabin', 'notebook', 36, 'блокнот', 'logbook'),
  item('cabin', 'box', 39, 'коробка', 'parcel'),
  item('cabin', 'sailboat', 42, 'модель яхты', 'jam'),
  item('cabin', 'teddy', 45, 'мишка', 'feelings'),
  item('cabin', 'kite', 48, 'воздушный змей', 'flight'),
  item('cabin', 'drum', 50, 'барабан', 'race'),
  item('cabin', 'guitar', 55, 'гитара', 'snake'),
  item('cabin', 'radio', 60, 'радиоприёмник', 'radio'),
  item('cabin', 'flashlight', 65, 'фонарик', 'expedition'),
  item('cabin', 'camera', 60, 'фотоаппарат', 'crew'),
  item('cabin', 'compass', 65, 'компас', 'mappuzzle'),
  item('cabin', 'robot', 70, 'робот', 'shipyard'),
  item('cabin', 'telescope', 80, 'подзорная труба', 'torpedo'),
  item('cabin', 'swords', 90, 'сабли', 'range'),
  item('cabin', 'globe', 100, 'глобус', 'voyage'),

  item('dream', 'crown', 120, 'корона'),
  item('dream', 'trophy', 150, 'кубок'),
  item('dream', 'rocket', 180, 'ракета'),
  item('dream', 'castle', 200, 'замок'),
  item('dream', 'dragon', 220, 'дракон'),
  item('dream', 'diamond', 250, 'алмаз'),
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
  /** Cabin things improved past level 1, by id (2 or 3). */
  levels: Record<string, number>;
  /** Bonus stars from improved cabin things (games started from the cabin). */
  bonus: number;
  /** Stars got for race/flight coins in the exchange, in total (they are money too). */
  swapped: number;
  /** The day (dayKey) of the last exchange and the stars got that day: the daily limit. */
  swapDay?: string;
  swapToday: number;
}

export const freshShop = (): ShopSave => ({ purse: emptyPurse(), spent: 0, owned: [], treats: {}, fed: {}, claimed: [], levels: {}, bonus: 0, swapped: 0, swapToday: 0 });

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
    levels: Object.fromEntries(Object.entries(counts(s.levels)).map(([k, n]) => [k, Math.min(MAX_THING_LEVEL, n)]).filter(([, n]) => (n as number) >= 2)),
    bonus: nat(s.bonus),
    swapped: nat(s.swapped),
    ...(typeof s.swapDay === 'string' ? { swapDay: s.swapDay } : {}),
    swapToday: nat(s.swapToday),
  };
}

/** Stars the child can spend: everything earned (plus cabin bonuses and the coin exchange) minus what was spent. */
export const balanceOf = (earned: number, s: ShopSave) => Math.max(0, earned + s.bonus + s.swapped - s.spent);

// ---------- levels of cabin things ----------

/**
 * A cabin thing can be improved twice after buying (level 1 → 2 → 3). An
 * improved thing shines in the cabin, and a game started from it gives bonus
 * stars on finishing: +1 at level 2, +2 at level 3 (BOOST_RUNS games per visit).
 * Improving costs 1.5× and 2.5× the price, so it pays back only after many
 * games: a long goal for a child who already bought the whole cabin.
 */
export const MAX_THING_LEVEL = 3;
export const BOOST_RUNS = 3;

export const levelOf = (s: ShopSave, id: string) => (s.owned.includes(id) ? (s.levels[id] ?? 1) : 0);

/** Bonus stars for one finished game started from a thing at this level. */
export const boostOf = (level: number) => Math.max(0, Math.min(MAX_THING_LEVEL, level) - 1);

const roundPrice = (n: number) => Math.min(MAX_PRIZE_PRICE, n <= 100 ? Math.round(n / 5) * 5 : Math.round(n / 10) * 10);

/** What it costs to bring a cabin thing to `level` (2 or 3). */
export const upgradePrice = (it: Item, level: number) => roundPrice(it.price * (level >= 3 ? 2.5 : 1.5));

/**
 * The item as the shop offers it now: a cabin thing already bought comes back
 * as its next level, with the improvement price.
 */
export function offerOf(s: ShopSave, it: Item): Item & { level?: number } {
  if (it.shelf !== 'cabin' || !s.owned.includes(it.id)) return it;
  const next = levelOf(s, it.id) + 1;
  if (next > MAX_THING_LEVEL) return { ...it, level: MAX_THING_LEVEL };
  return { ...it, price: upgradePrice(it, next), level: next };
}

/** Adds bonus stars (a game started from an improved thing was finished). */
export const addBonus = (s: ShopSave, n: number): ShopSave => ({ ...s, bonus: s.bonus + Math.max(0, Math.floor(n)) });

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
  else if (it.shelf === 'cabin' && s.owned.includes(it.id)) next.levels = { ...s.levels, [it.id]: Math.min(MAX_THING_LEVEL, levelOf(s, it.id) + 1) };
  else next.owned = [...new Set([...s.owned, it.id])];
  if (s.goal === it.id) delete next.goal;
  return { save: next, change: check.change };
}

/** A bought treat given to a crew member. */
export const feed = (s: ShopSave, who: string): ShopSave => ({ ...s, fed: { ...s.fed, [who]: (s.fed[who] ?? 0) + 1 } });

/** The parent handed a prize over: it can be bought again. */
export const handOver = (s: ShopSave, prizeId: string): ShopSave => ({ ...s, claimed: s.claimed.filter((id) => id !== prizeId) });

/**
 * Whether an item can still be bought: treats always, a cabin thing until
 * level 3, a dream once, a prize until handed over.
 */
export const forSale = (s: ShopSave, it: Item) =>
  it.shelf === 'treat' ||
  (it.shelf === 'prize' ? !s.claimed.includes(it.id) : it.shelf === 'cabin' ? levelOf(s, it.id) < MAX_THING_LEVEL : !s.owned.includes(it.id));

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
  const found = findItem(s.goal, prizes);
  if (!found || !forSale(s, found)) return undefined;
  const it = offerOf(s, found);
  return { item: it, have: Math.min(balance, it.price), missing: Math.max(0, it.price - balance) };
}

/** Whether a number has an English clip (en.n<price>): 0–49, fives up to 100, tens up to 250. */
export const englishNumber = (n: number) =>
  Number.isInteger(n) && n >= 0 && (n <= 49 || (n <= 100 && n % 5 === 0) || (n <= MAX_PRIZE_PRICE && n % 10 === 0));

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

// ---------- the shop rebuilt from the event log (sync between devices) ----------

/**
 * The shop save is one localStorage key, and sync keeps the newest write of a
 * key. So a phone that opened the shop with an old or empty save could replace
 * the purchases made on the laptop, while the stars earned on both devices
 * (counted from the event log, which sync joins) were all there: lots of stars
 * and an empty cabin (2026-12-20).
 *
 * Every purchase, exchange, bonus and treat given is also an event, and the
 * event logs of all devices are joined by sync. So the save is brought up to
 * what the log says: never less spent, owned, improved, exchanged than the log
 * shows. The save can still hold more (events trimmed, made before the event
 * existed), so each number is the bigger of the two.
 */
export interface ShopLedger {
  spent: number;
  owned: string[];
  treats: Record<string, number>;
  levels: Record<string, number>;
  fed: Record<string, number>;
  bonus: number;
  swapped: number;
  /** Stars got in the exchange, by day. */
  swapDays: Record<string, number>;
  /** Parent prizes the log is sure about: id → still claimed (bought and not handed over). */
  prizes: Record<string, boolean>;
}

interface LedgerEvent {
  ts: number;
  game: string;
  type: string;
  data?: Record<string, unknown>;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

export function ledgerFromEvents(events: readonly LedgerEvent[], day: (ts: number) => string): ShopLedger {
  const out: ShopLedger = { spent: 0, owned: [], treats: {}, levels: {}, fed: {}, bonus: 0, swapped: 0, swapDays: {}, prizes: {} };
  const sorted = [...events].sort((a, b) => a.ts - b.ts);
  const cabin: Record<string, number> = {};
  const owned = new Set<string>();
  // Hand-overs logged before they carried the prize id: prize buys before the last of them are not known for sure.
  let blind = 0;
  for (const e of sorted) if (e.type === 'prize.given' && typeof e.data?.prize !== 'string') blind = e.ts;
  const prizeCount: Record<string, number> = {};
  for (const e of sorted) {
    const d = e.data ?? {};
    if (e.type === 'shop.buy' && typeof d.item === 'string') {
      out.spent += Math.floor(num(d.price));
      const it = CATALOG.find((i) => i.id === d.item);
      if (it?.shelf === 'treat') out.treats[it.id] = (out.treats[it.id] ?? 0) + 1;
      else if (it?.shelf === 'cabin') {
        cabin[it.id] = (cabin[it.id] ?? 0) + 1;
        owned.add(it.id);
      } else if (it) owned.add(it.id);
      else if (e.ts > blind) prizeCount[d.item] = (prizeCount[d.item] ?? 0) + 1;
    } else if (e.type === 'prize.given' && typeof d.prize === 'string' && e.ts > blind) {
      prizeCount[d.prize] = (prizeCount[d.prize] ?? 0) - 1;
    } else if (e.type === 'swap.done') {
      const n = Math.floor(num(d.stars));
      out.swapped += n;
      const k = day(e.ts);
      out.swapDays[k] = (out.swapDays[k] ?? 0) + n;
    } else if (e.type === 'shop.bonus') {
      out.bonus += Math.floor(num(d.n));
    } else if (e.game === 'shop' && e.type === 'feed' && typeof d.who === 'string') {
      out.fed[d.who] = (out.fed[d.who] ?? 0) + 1;
    }
  }
  out.owned = [...owned];
  for (const [id, n] of Object.entries(cabin)) if (n >= 2) out.levels[id] = Math.min(MAX_THING_LEVEL, n);
  for (const [id, n] of Object.entries(prizeCount)) out.prizes[id] = n > 0;
  return out;
}

const maxCounts = (a: Record<string, number>, b: Record<string, number>) => {
  const out = { ...a };
  for (const [k, n] of Object.entries(b)) out[k] = Math.max(out[k] ?? 0, n);
  return out;
};

/** The save brought up to the log (see ShopLedger). The purse is recounted later by reconcile. */
export function mergeLedger(s: ShopSave, l: ShopLedger): ShopSave {
  const owned = [...new Set([...s.owned, ...l.owned])];
  const claimed = [...new Set([...s.claimed.filter((id) => l.prizes[id] !== false), ...Object.keys(l.prizes).filter((id) => l.prizes[id])])];
  const days = Object.keys(l.swapDays).sort();
  const lastDay = days[days.length - 1];
  let swapDay = s.swapDay;
  let swapToday = s.swapToday;
  if (lastDay && (!swapDay || lastDay > swapDay)) {
    swapDay = lastDay;
    swapToday = l.swapDays[lastDay]!;
  } else if (swapDay && l.swapDays[swapDay] !== undefined) swapToday = Math.max(swapToday, l.swapDays[swapDay]!);
  const next: ShopSave = {
    ...s,
    spent: Math.max(s.spent, l.spent),
    owned,
    treats: maxCounts(s.treats, l.treats),
    fed: maxCounts(s.fed, l.fed),
    claimed,
    levels: maxCounts(s.levels, l.levels),
    bonus: Math.max(s.bonus, l.bonus),
    swapped: Math.max(s.swapped, l.swapped),
    swapToday,
    ...(swapDay ? { swapDay } : {}),
  };
  return next;
}

/** Whether two saves differ in anything that matters (the purse is recounted anyway). */
export const sameShop = (a: ShopSave, b: ShopSave) => JSON.stringify(a) === JSON.stringify(b);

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
