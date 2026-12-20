/** «Опыты Болтика»: what is open, what comes next. No Phaser. */
import type { Rng } from '../common/rng';
import { KINDS, LABS } from './content';
import { kindOf, mirror, variant, type Kind, type Lab } from './models';

export const GAME_ID = 'lab';
export const SAVE_KEY = 'yunga-lab';
/** Experiments in one sitting (each = the task, then the same idea with new numbers). */
export const PER_ROUND = 2;

export interface KindStat {
  /** Predictions made. */
  n: number;
  /** Right predictions on transfer tasks (new numbers, after seeing the idea). */
  transfer: number;
}
export interface LabSave {
  /** Kinds open, in LABS order (1 = only the first). */
  open: number;
  stats: Partial<Record<Kind, KindStat>>;
}

export function readSave(raw: string | null): LabSave {
  const fresh: LabSave = { open: 1, stats: {} };
  if (!raw) return fresh;
  try {
    const p = JSON.parse(raw) as Partial<LabSave>;
    const stats: Partial<Record<Kind, KindStat>> = {};
    for (const k of KINDS) {
      const s = p.stats?.[k];
      if (s) stats[k] = { n: Math.max(0, Number(s.n) || 0), transfer: Math.max(0, Number(s.transfer) || 0) };
    }
    const open = Number.isInteger(p.open) ? Math.max(1, Math.min(KINDS.length, p.open as number)) : 1;
    return { open, stats };
  } catch {
    return fresh;
  }
}

/**
 * Records one prediction. A right prediction on a transfer task of the newest
 * kind opens the next kind: the idea carried over to new numbers.
 */
export function record(s: LabSave, kind: Kind, transfer: boolean, right: boolean): { save: LabSave; opened: boolean } {
  const st = s.stats[kind] ?? { n: 0, transfer: 0 };
  const stats = { ...s.stats, [kind]: { n: st.n + 1, transfer: st.transfer + (transfer && right ? 1 : 0) } };
  const newest = KINDS[s.open - 1];
  const opened = transfer && right && kind === newest && s.open < KINDS.length;
  return { save: { open: opened ? s.open + 1 : s.open, stats }, opened };
}

/** One experiment: the first task (the plan's card, or new numbers once it's known) and the transfer task. */
export interface Experiment {
  kind: Kind;
  first: Lab;
  transfer: Lab;
}

/** The round: the newest open kind until it is carried over, plus the least practised one of the others. */
export function planRound(s: LabSave, rng: Rng, n = PER_ROUND): Experiment[] {
  const open = KINDS.slice(0, s.open);
  const newest = open[open.length - 1]!;
  const rest = open.slice(0, -1).sort((a, b) => (s.stats[a]?.transfer ?? 0) - (s.stats[b]?.transfer ?? 0) + (rng() - 0.5) * 0.5);
  const kinds = [newest, ...rest].slice(0, n);
  return kinds.map((kind) => {
    const card = LABS.find((l) => kindOf(l) === kind)!;
    const seen = (s.stats[kind]?.n ?? 0) > 0;
    const first = seen ? variant(card, rng, `${card.id}a`) : rng() < 0.5 ? card : mirror(card);
    let transfer = variant(card, rng, `${card.id}t`);
    if (JSON.stringify({ ...transfer, id: '' }) === JSON.stringify({ ...first, id: '' })) transfer = mirror(transfer);
    return { kind, first, transfer };
  });
}
