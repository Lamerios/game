/**
 * Ежедневная разминка и задание недели.
 *
 * Разминка. По статистике 2026-12 из 136 встреченных английских слов выучено 3:
 * ребёнок играет рывками, а слова, которым пришёл срок повторения, к нему не
 * возвращаются. Поэтому перед первой игрой дня, если ждут хотя бы MIN_DUE слов,
 * Румб устраивает разминку: до WARMUP_WORDS слов, услышал — нажми картинку.
 * Это и есть «интервальное повторение» в виде, который не надо искать в меню.
 *
 * Задание недели. Интерес держался на новизне: каждая новая игра давала всплеск
 * и пропадала. Вместо новых игр — новое внутри любимых: каждую неделю Румб
 * называет одну игру, три доигранных партии в ней за неделю дают кубок.
 */

import type { GameEvent } from './analytics';
import { dueWords, type WordLog } from './wordLog';

export const DAILY_KEY = 'yunga-daily';
export const WEEK_KEY = 'yunga-week';
export const MIN_DUE = 3;
export const WARMUP_WORDS = 5;
export const WARMUP_OPTIONS = 3;
export const WARMUP_COINS = 3;
export const WEEK_GOAL = 3;
export const WEEK_COINS = 10;
/** Игры, которые ребёнок любит и в которых есть английский: задание недели идёт по кругу. */
export const WEEK_GAMES = ['flight', 'torpedo', 'snake', 'race', 'range', 'anchor', 'parcel', 'feelings'] as const;

const DAY = 86400000;

export const dayKey = (ts: number) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ---------- warm-up ----------

/** Слова для разминки: самые просроченные из тех, что можно показать картинкой. */
export function warmupWords(log: WordLog, pool: readonly string[], now: number): string[] {
  return dueWords(now, pool, log).slice(0, WARMUP_WORDS);
}

export function needsWarmup(lastDone: string | undefined, log: WordLog, pool: readonly string[], now: number): boolean {
  return lastDone !== dayKey(now) && warmupWords(log, pool, now).length >= MIN_DUE;
}

/**
 * Картинки на выбор для слова: само слово и WARMUP_OPTIONS − 1 других, лучше уже
 * знакомых ребёнку (тогда выбор — про память, а не про угадывание).
 */
export function warmupOptions(target: string, log: WordLog, pool: readonly string[], rng: () => number): string[] {
  const met = pool.filter((id) => id !== target && log[id]);
  const rest = pool.filter((id) => id !== target && !log[id]);
  const pickFrom = (xs: string[]) => xs.splice(Math.floor(rng() * xs.length), 1)[0]!;
  const out = [target];
  while (out.length < WARMUP_OPTIONS && (met.length || rest.length)) out.push(pickFrom(met.length ? met : rest));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

// ---------- week ----------

/** Номер недели (с понедельника) с 1970 года, по местному времени. */
export function weekOf(ts: number): number {
  const d = new Date(ts);
  const local = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  // 1970-01-01 был четвергом: сдвиг на 3 дня делает понедельник началом недели.
  return Math.floor((local / DAY + 3) / 7);
}

/** Начало недели (понедельник 00:00 местного времени). */
export function weekStart(ts: number): number {
  const d = new Date(ts);
  const dow = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow).getTime();
}

/** Игра недели из тех, что есть в меню. */
export function weekGame(week: number, available: readonly string[]): string | undefined {
  const list = WEEK_GAMES.filter((g) => available.includes(g));
  return list.length ? list[week % list.length] : undefined;
}

/** Сколько партий игры недели доиграно с понедельника. */
export function weekRuns(events: readonly GameEvent[], game: string, now: number): number {
  const from = weekStart(now);
  return events.filter((e) => e.game === game && e.type === 'run.end' && e.data?.completed === true && e.ts >= from && e.ts <= now).length;
}

export interface WeekSave {
  /** Недели, за которые кубок уже выдан. */
  cups: number[];
  /** Неделя, когда Румб уже объявил задание. */
  told?: number;
}

export function parseWeek(raw: unknown): WeekSave {
  const v = (raw ?? {}) as Partial<WeekSave>;
  return { cups: Array.isArray(v.cups) ? v.cups.filter((x) => Number.isInteger(x)) : [], told: typeof v.told === 'number' ? v.told : undefined };
}

// ---------- browser side ----------

function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function writeJson(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* private mode */
  }
}

export const lastWarmup = (): string | undefined => {
  const v = readJson(DAILY_KEY) as { date?: string } | null;
  return v?.date;
};
export const markWarmup = (now = Date.now()) => writeJson(DAILY_KEY, { date: dayKey(now) });
export const readWeek = () => parseWeek(readJson(WEEK_KEY));
export const writeWeek = (w: WeekSave) => writeJson(WEEK_KEY, w);
