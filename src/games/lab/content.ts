/**
 * The 12 experiments of plan v1 (yunga-content-v1.json, labs P01–P12), in the
 * order they open. Russian lines: raccoon.lab.<kind>.q (the goal) and
 * raccoon.lab.<kind>.why (what we saw), the same for every task of a kind, so a
 * transfer task with new numbers is explained right too.
 */
import type { Kind, Lab } from './models';

export const LABS: readonly Lab[] = [
  { id: 'P01', model: 'incline', kind: 'finish', length: 10, angles: [15, 30] },
  { id: 'P03', model: 'lever', kind: 'balance', load: 4, loadArm: 1, effort: 2, arms: [1, 2] },
  { id: 'P05', model: 'gears', kind: 'direction', teeth: [12, 12], input: 'cw', choices: ['ccw', 'cw'] },
  { id: 'P04', model: 'lever', kind: 'lift', load: 3, loadArm: 2, effort: 2, arms: [4, 2] },
  { id: 'P08', model: 'pulley', kind: 'force', weight: 6, effort: 4, strands: [2, 1] },
  { id: 'P06', model: 'gears', kind: 'idler', teeth: [12, 18, 24], input: 'cw', choices: ['ccw', 'cw'] },
  // The plan's 35° vs 25° differ by 14 % in time, under its own 20 % rule (P07): 45° here.
  { id: 'P02', model: 'incline', kind: 'height', length: 10, opponent: 25, angles: [45, 15] },
  { id: 'P10', model: 'hydraulic', kind: 'travel', areaIn: 1, areaOut: [2, 1], stroke: 4, forceIn: 4, weight: 1 },
  { id: 'P07', model: 'gears', kind: 'speed', teeth: [24, 12], input: 'cw' },
  { id: 'P09', model: 'pulley', kind: 'travel', weight: 4, effort: 5, pull: 6, strands: [1, 2] },
  { id: 'P11', model: 'hydraulic', kind: 'force', areaIn: 1, areaOut: [3, 1], stroke: 6, forceIn: 2, weight: 5 },
  { id: 'P12', model: 'hydraulic', kind: 'design', areaIn: 1, areaOut: [4, 2], stroke: 6, forceIn: 3, weight: 5, target: 3 },
];

/** The answers as given in the plan's JSON (left = 0): the tests check the model against them. */
export const PLAN_ANSWERS: Record<string, 0 | 1> = {
  P01: 1, P02: 0, P03: 1, P04: 0, P05: 0, P06: 1, P07: 1, P08: 0, P09: 0, P10: 1, P11: 0, P12: 1,
};

/** The English word after each kind (all games teach English). */
export const LAB_WORD: Record<Lab['model'], string> = {
  incline: 'ramp', lever: 'lever', gears: 'gear', pulley: 'pulley', hydraulic: 'piston',
};

export const KINDS: readonly Kind[] = [...new Set(LABS.map((l) => `${l.model}.${l.kind}` as Kind))];
