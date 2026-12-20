/**
 * «Радиорубка» rules, no Phaser: what the child has met, which call comes next,
 * when the next kind of talk opens, and how an answer counts.
 */
import { DIALOGS, type Dialog } from './content';
import type { Rng } from '../common/rng';

export const GAME_ID = 'radio';
export const SAVE_KEY = 'yunga-radio';
/** Calls in one sitting before «Ещё один вызов?». */
export const CALLS_PER_ROUND = 3;
export const MAX_LEVEL = 4;
/** Independent answers on different talks of the newest level that open the next one. */
export const TO_OPEN = 3;

/**
 * How one call went (plan L02): shown = the answer was shown; assisted = right
 * after the hint; repaired = right on a later try; replayed = right on the
 * first try after hearing the talk again; independent = right at once.
 */
export type Outcome = 'independent' | 'replayed' | 'repaired' | 'assisted' | 'shown';

export function outcomeOf(o: { wrong: number; replays: number; hinted: boolean; shown: boolean }): Outcome {
  if (o.shown) return 'shown';
  if (o.hinted) return 'assisted';
  if (o.wrong > 0) return 'repaired';
  if (o.replays > 0) return 'replayed';
  return 'independent';
}
/** Counts as understanding: right on the first try, with or without hearing it again. */
export const isOwn = (o: Outcome) => o === 'independent' || o === 'replayed';

export interface DialogStat {
  /** Calls with this talk. */
  n: number;
  /** Right on the first try (independent or replayed). */
  own: number;
  /** Day (YYYY-MM-DD) of the last own answer. */
  day?: string;
}

export interface RadioSave {
  level: number;
  /** The guests were introduced (before the first name calls). */
  met: boolean;
  stats: Record<string, DialogStat>;
}

export function readSave(raw: string | null): RadioSave {
  const fresh: RadioSave = { level: 1, met: false, stats: {} };
  if (!raw) return fresh;
  try {
    const p = JSON.parse(raw) as Partial<RadioSave>;
    const stats: Record<string, DialogStat> = {};
    if (p.stats && typeof p.stats === 'object') {
      for (const [id, s] of Object.entries(p.stats)) {
        if (!DIALOGS.some((d) => d.id === id) || !s || typeof s !== 'object') continue;
        const n = Number(s.n) || 0;
        stats[id] = { n: Math.max(0, n), own: Math.max(0, Math.min(n, Number(s.own) || 0)), ...(typeof s.day === 'string' ? { day: s.day } : {}) };
      }
    }
    const level = Number.isInteger(p.level) ? Math.max(1, Math.min(MAX_LEVEL, p.level as number)) : 1;
    return { level, met: p.met === true, stats };
  } catch {
    return fresh;
  }
}

/** Records one call; opens the next level once TO_OPEN talks of the current one were understood. */
export function record(save: RadioSave, id: string, outcome: Outcome, day: string): { save: RadioSave; opened: boolean } {
  const s = save.stats[id] ?? { n: 0, own: 0 };
  const own = isOwn(outcome);
  const stats = { ...save.stats, [id]: { n: s.n + 1, own: s.own + (own ? 1 : 0), ...(own ? { day } : s.day ? { day: s.day } : {}) } };
  const top = DIALOGS.filter((d) => d.level === save.level);
  const got = top.filter((d) => (stats[d.id]?.own ?? 0) > 0).length;
  const opened = save.level < MAX_LEVEL && got >= Math.min(TO_OPEN, top.length);
  return { save: { ...save, stats, level: opened ? save.level + 1 : save.level }, opened };
}

/**
 * The calls of one round: one from the newest level the child has, the rest
 * from open levels, least understood first; never the same talk twice in a
 * round, and not the talks of the last round when there are others.
 */
export function planCalls(save: RadioSave, rng: Rng, n = CALLS_PER_ROUND, avoid: readonly string[] = []): Dialog[] {
  const open = DIALOGS.filter((d) => d.level <= save.level);
  const score = (d: Dialog) => {
    const s = save.stats[d.id];
    return (s ? s.own / (s.n + 1) + s.n * 0.05 : -1) + rng() * 0.3;
  };
  const rank = (list: Dialog[]) => list.map((d) => ({ d, s: score(d) })).sort((a, b) => a.s - b.s).map((x) => x.d);
  const fresh = open.filter((d) => !avoid.includes(d.id));
  const base = fresh.length >= n ? fresh : open;
  const out: Dialog[] = [];
  const newest = rank(base.filter((d) => d.level === save.level));
  if (newest[0]) out.push(newest[0]);
  for (const d of rank(base)) if (out.length < n && !out.includes(d)) out.push(d);
  // the newest one not always first
  if (out.length > 1 && rng() < 0.5) out.push(out.shift()!);
  return out;
}

/** Whether a picked option is the answer (numbers come as numbers). */
export const isRight = (d: Dialog, picked: string | number) => String(picked) === String(d.answer);

/** Picture word for a fruit or drink option ("apples" → "apple"). */
export function pictureOf(word: string): string {
  const map: Record<string, string> = { apples: 'apple', pears: 'pear', bananas: 'banana', grapes: 'grapes' };
  return map[word] ?? word;
}
