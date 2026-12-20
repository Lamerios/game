/**
 * Разрядность чисел: общий для всех игр «уровень счёта» по навыку.
 *
 * Разбор статистики Артемия (экспорт 13.12) показал: сравнивать числа ему
 * легко — «какой бустер больше?» в «Гонке» и «Полёте» 95–100 % с первой
 * попытки за 2–4 секунды, «какая пара больше?» в «Полёте» 100 %. А вот
 * сложение и вычитание на числовой прямой держатся на 35–65 %. Поэтому
 * усложняем не всё подряд, а только тот навык, который даётся легко, и
 * только пока он даётся легко:
 *
 *   0 — однозначные числа (как было), 1 — двузначные, 2 — трёхзначные.
 *
 * Ступень растёт после серии быстрых ответов с первой попытки и опускается
 * после нескольких ошибок подряд. Ответы из разных игр копятся вместе, поэтому
 * успехи в «Гонке» сразу видны в «Полёте» и наоборот. Хранится в localStorage
 * (синхронизация между устройствами подхватывает её сама).
 */

export type NumberSkill = 'compare';

export const TIER_MAX = 2;
export const TIER_NAMES = ['до 10', 'двузначные', 'трёхзначные'] as const;

/** Сколько ответов на ступени нужно, чтобы её оценить. */
export const UP_WINDOW = 6;
/** Медиана ответа, которую считаем «быстро». */
export const FAST_MS = 6000;

interface Result {
  ok: boolean;
  ms?: number;
}

export interface SkillTier {
  tier: number;
  /** Ответы на текущей ступени, последние сверху не больше 10. */
  recent: Result[];
}

export type TierChange = -1 | 0 | 1;

const KEY = 'yunga-number-tier';

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)]! : Infinity;
};

/**
 * Чистое правило. Вверх: последние 6 ответов на ступени — 6 из 6 с первой
 * попытки, или 7 из последних 8, и медиана не дольше FAST_MS (если время
 * известно). Вниз: из последних 4 ответов 3 ошибки.
 */
export function decideTier(s: SkillTier): TierChange {
  const r = s.recent;
  const last = (n: number) => r.slice(-n);
  const okCount = (xs: Result[]) => xs.filter((x) => x.ok).length;
  if (r.length >= 4 && okCount(last(4)) <= 1 && s.tier > 0) return -1;
  if (s.tier >= TIER_MAX || r.length < UP_WINDOW) return 0;
  const good = okCount(last(UP_WINDOW)) === UP_WINDOW || (r.length >= 8 && okCount(last(8)) >= 7);
  if (!good) return 0;
  const ms = last(8).map((x) => x.ms).filter((x): x is number => typeof x === 'number');
  return ms.length === 0 || median(ms) <= FAST_MS ? 1 : 0;
}

/** Ещё один ответ: новая запись и куда сдвинулась ступень. */
export function stepTier(s: SkillTier, res: Result): { state: SkillTier; change: TierChange } {
  const next: SkillTier = { tier: s.tier, recent: [...s.recent, res].slice(-10) };
  const change = decideTier(next);
  if (change === 0) return { state: next, change };
  return { state: { tier: Math.max(0, Math.min(TIER_MAX, s.tier + change)), recent: [] }, change };
}

type Saved = Partial<Record<NumberSkill, SkillTier>>;

function load(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Saved;
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function stateOf(saved: Saved, skill: NumberSkill): SkillTier {
  const s = saved[skill];
  const tier = Number(s?.tier);
  return {
    tier: tier >= 0 && tier <= TIER_MAX ? Math.floor(tier) : 0,
    recent: Array.isArray(s?.recent) ? s!.recent.filter((x) => x && typeof x.ok === 'boolean') : [],
  };
}

/** Текущая ступень навыка (0 — однозначные). */
export function numberTier(skill: NumberSkill): number {
  try {
    return stateOf(load(), skill).tier;
  } catch {
    return 0;
  }
}

/** Записать ответ (верно с первой попытки или нет) и, если пора, сменить ступень. */
export function recordNumber(skill: NumberSkill, ok: boolean, ms?: number): TierChange {
  try {
    const saved = load();
    const { state, change } = stepTier(stateOf(saved, skill), { ok, ms });
    saved[skill] = state;
    localStorage.setItem(KEY, JSON.stringify(saved));
    return change;
  } catch {
    return 0;
  }
}

/** Для панели родителя: ступени всех навыков. */
export function numberTiers(): Record<NumberSkill, number> {
  return { compare: numberTier('compare') };
}

// ---------- числа для заданий ----------

type Rng = () => number;
const int = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

/** 10 на ступени 1, 100 на ступени 2: «каждые десять (сто) — один шаг». */
export const tierUnit = (tier: number) => (tier >= 2 ? 100 : tier >= 1 ? 10 : 1);

/**
 * Два разных «больших» числа для сравнения, у которых старший разряд — `a` и `b`
 * (то, на сколько шагов они везут машину). Если `a === b`, числа отличаются
 * младшими разрядами (43 и 47, 352 и 325) — самое полезное и самое коварное
 * сравнение. Иногда это перевёрнутые цифры (38 и 83).
 */
export function bigPair(a: number, b: number, tier: number, rng: Rng): [number, number] {
  const unit = tierUnit(tier);
  if (unit === 1) return [a, b];
  const rest = () => int(rng, 0, unit - 1);
  if (unit === 10 && a !== b && a > 0 && b > 0 && rng() < 0.35) return [a * 10 + b, b * 10 + a];
  let x = a * unit + rest();
  let y = b * unit + rest();
  while (x === y) y = b * unit + rest();
  if (unit === 100 && a === b && rng() < 0.5) {
    // те же сотни, переставленные десятки и единицы: 352 и 325
    const t = int(rng, 1, 9);
    let u = int(rng, 0, 9);
    while (u === t) u = int(rng, 0, 9);
    x = a * 100 + t * 10 + u;
    y = a * 100 + u * 10 + t;
  }
  return [x, y];
}
