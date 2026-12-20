/**
 * Expeditions (plan v1, W01–W02): a story as a chain of nodes that uses the
 * games the child already has. The first one is «Маяк погас». Pure state here;
 * the scene draws it and starts the games.
 */
import { BOX_COLORS, type BoxColor } from '../radio/content';

export const GAME_ID = 'expedition';
export const SAVE_KEY = 'yunga-expedition';
/** Stars for the lit lighthouse, given once (grant id below). */
export const PRIZE_STARS = 15;
export const GRANT_ID = 'lighthouse.lit';

/** The nodes of «Маяк погас» in order. */
export const NODES = ['call', 'road', 'gears', 'lit'] as const;
export type NodeId = (typeof NODES)[number];
export type Road = 'race' | 'flight';

export interface ExpeditionSave {
  /** Index into NODES: the node to do next (NODES.length = the story is done). */
  node: number;
  /** The box the keeper asks for: kept so a story resumed later asks for the same one. */
  box: BoxColor;
  road?: Road;
  /** A game started from the story and not finished yet: which, since when. */
  pending?: { game: string; since: number };
  /** Grants already given (never twice, plan W01). */
  granted: string[];
  /** Times the whole story was finished. */
  done: number;
}

export function fresh(rng: () => number = Math.random): ExpeditionSave {
  return { node: 0, box: BOX_COLORS[Math.floor(rng() * BOX_COLORS.length)]!, granted: [], done: 0 };
}

export function readSave(raw: string | null): ExpeditionSave {
  if (!raw) return fresh();
  try {
    const p = JSON.parse(raw) as Partial<ExpeditionSave>;
    const base = fresh();
    return {
      node: Number.isInteger(p.node) ? Math.max(0, Math.min(NODES.length, p.node as number)) : 0,
      box: BOX_COLORS.includes(p.box as BoxColor) ? (p.box as BoxColor) : base.box,
      ...(p.road === 'race' || p.road === 'flight' ? { road: p.road } : {}),
      ...(p.pending && typeof p.pending.game === 'string' && Number.isFinite(p.pending.since) ? { pending: { game: p.pending.game, since: p.pending.since } } : {}),
      granted: Array.isArray(p.granted) ? p.granted.filter((g): g is string => typeof g === 'string') : [],
      done: Number.isInteger(p.done) ? Math.max(0, p.done as number) : 0,
    };
  } catch {
    return fresh();
  }
}

export const nodeOf = (s: ExpeditionSave): NodeId | undefined => NODES[s.node];

/** The checkpoint moves on by one (each node is saved as soon as it is done). */
export const advance = (s: ExpeditionSave): ExpeditionSave => ({ ...s, node: Math.min(NODES.length, s.node + 1), pending: undefined });

/** A game of the story was started: remember it, so the return knows what to look for. */
export const startGame = (s: ExpeditionSave, game: string, now: number): ExpeditionSave => ({ ...s, pending: { game, since: now } });

/** A finished run of the pending game (run.end with completed) moves the story on. */
export function onRunEnd(s: ExpeditionSave, game: string, completed: boolean, ts: number): ExpeditionSave {
  if (!s.pending || s.pending.game !== game || !completed || ts < s.pending.since) return s;
  return advance(s);
}

/** The prize at the end: once per grant id, whatever happens later. */
export function grant(s: ExpeditionSave): { save: ExpeditionSave; stars: number } {
  if (s.granted.includes(GRANT_ID)) return { save: s, stars: 0 };
  return { save: { ...s, granted: [...s.granted, GRANT_ID] }, stars: PRIZE_STARS };
}

/** Play the story again: from the start, a new box, the prize stays given. */
export const replay = (s: ExpeditionSave, rng: () => number = Math.random): ExpeditionSave => ({ ...fresh(rng), granted: s.granted, done: s.done });
