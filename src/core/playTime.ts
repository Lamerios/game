/**
 * Мягкий финиш: сколько ребёнок играет без перерыва и когда Румб предлагает отдохнуть.
 *
 * Статистика 2026-12 показала обычный подход 35–40 минут и дни по 3–4 часа.
 * Для 6 лет лучше 15–25 минут подряд. Жёсткий замок злит и учит «выпрашивать»,
 * поэтому финиш мягкий: Румб дарит сундук за то, что капитан вовремя причалил
 * (награда за остановку, а не за продолжение), и разрешает доиграть одну игру.
 *
 * Подход: игровые события без паузы дольше BREAK_MS. Перерыв 15 минут начинает
 * новый подход, сам по себе. Родитель меняет лимит и даёт ещё 15 минут в панели.
 * Чистая часть (sittingStep, restState) тестируется без браузера.
 */

export const SITTING_KEY = 'yunga-sitting';
export const LIMIT_KEY = 'yunga-play-limit';
/** Пауза, после которой начинается новый подход. */
export const BREAK_MS = 15 * 60 * 1000;
export const DEFAULT_LIMIT = 25;
/** Варианты в панели родителя; 0 — выключено. */
export const PLAY_LIMITS = [20, 25, 30, 40, 0] as const;
/** Сколько добавляет кнопка родителя «ещё 15 минут». */
export const BONUS_MIN = 15;
export const REST_COINS = 5;

export interface Sitting {
  /** Начало подхода и последнее игровое событие, мс. */
  start: number;
  last: number;
  /** Когда ребёнок выбрал «ещё одну игру». */
  oneMore?: number;
  /** Минуты, которые добавил родитель. */
  bonus?: number;
  /** Когда взят сундук за отдых. */
  rested?: number;
}

/** Игровое событие в момент `now`: продолжает подход или начинает новый после перерыва. */
export function sittingStep(s: Sitting | undefined, now: number): Sitting {
  if (!s || now - s.last > BREAK_MS || now < s.start) return { start: now, last: now };
  return { ...s, last: Math.max(s.last, now) };
}

export const minutesOf = (s: Sitting | undefined, now: number) => (!s || now - s.last > BREAK_MS ? 0 : Math.floor((s.last - s.start) / 60000));

/**
 * Что показать в меню:
 *  - 'play'  — играем;
 *  - 'offer' — время вышло: сундук за отдых или ещё одна игра;
 *  - 'final' — ещё одна игра уже сыграна (или сундук взят): только отдых.
 */
export function restState(s: Sitting | undefined, limitMin: number, now: number): 'play' | 'offer' | 'final' {
  if (!s || !limitMin || now - s.last > BREAK_MS) return 'play';
  if (s.rested && s.rested >= s.start) return 'final';
  if (minutesOf(s, now) < limitMin + (s.bonus ?? 0)) return 'play';
  // «Ещё одна» выбрана: пока ребёнок в ней (последнее событие раньше выбора) — играем.
  if (s.oneMore && s.oneMore >= s.start) return s.last > s.oneMore + 20000 ? 'final' : 'play';
  return 'offer';
}

// ---------- browser side ----------

function read(): Sitting | undefined {
  try {
    const v = JSON.parse(localStorage.getItem(SITTING_KEY) ?? 'null') as Sitting | null;
    return v && typeof v.start === 'number' && typeof v.last === 'number' ? v : undefined;
  } catch {
    return undefined;
  }
}

function write(s: Sitting) {
  try {
    localStorage.setItem(SITTING_KEY, JSON.stringify(s));
  } catch {
    /* private mode */
  }
}

let lastWrite = 0;
/** Каждое игровое событие (подписка в main.ts). Пишет не чаще раза в 15 секунд. */
export function touchSitting(now = Date.now()) {
  const before = read();
  const next = sittingStep(before, now);
  if (before && next.start === before.start && now - lastWrite < 15000) return;
  lastWrite = now;
  write(next);
}

export function playLimit(): number {
  const raw = localStorage.getItem(LIMIT_KEY);
  const n = raw === null ? DEFAULT_LIMIT : Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_LIMIT;
}

export function setPlayLimit(min: number) {
  try {
    localStorage.setItem(LIMIT_KEY, String(min));
  } catch {
    /* private mode */
  }
}

export const sittingMinutes = (now = Date.now()) => minutesOf(read(), now);
export const currentRest = (now = Date.now()) => restState(read(), playLimit(), now);
/** Время после последнего игрового события, мс (для экрана отдыха). */
export const sinceLastPlay = (now = Date.now()) => now - (read()?.last ?? 0);

export function chooseOneMore(now = Date.now()) {
  const s = read();
  if (s) write({ ...s, oneMore: now });
}

export function takeRest(now = Date.now()) {
  const s = read();
  if (s) write({ ...s, rested: now });
}

/** Кнопка родителя: ещё 15 минут к текущему подходу. */
export function grantMoreTime(now = Date.now()) {
  const s = sittingStep(read(), now);
  write({ ...s, bonus: Math.max(s.bonus ?? 0, minutesOf(s, now) - playLimit()) + BONUS_MIN, oneMore: undefined, rested: undefined });
}
