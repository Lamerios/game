import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import content from '../content/phrases.json';
import { ENGLISH } from '../src/core/phrases';
import { mulberry32 } from '../src/games/common/rng';
import { KINDS, LAB_WORD, LABS, PLAN_ANSWERS } from '../src/games/lab/content';
import { planRound, readSave, record } from '../src/games/lab/logic';
import { answerOf, gearSpeed, gearTurn, hydraulic, isFair, kindOf, mirror, moment, pulley, rampTime, variant } from '../src/games/lab/models';

describe('Bolt\'s experiments', () => {
  it('has the 12 cards of the plan, and the model gives the plan\'s answers', () => {
    expect(LABS).toHaveLength(12);
    for (const l of LABS) {
      expect(answerOf(l), l.id).toBe(PLAN_ANSWERS[l.id]);
      expect(isFair(l), l.id).toBe(true);
    }
    expect(KINDS).toHaveLength(12);
  });

  it('keeps the physics right (plan P07 invariants)', () => {
    // equal ramps, equal times; steeper is faster
    expect(rampTime(10, 30)).toBeCloseTo(rampTime(10, 30));
    expect(rampTime(10, 30)).toBeLessThan(rampTime(10, 15));
    // doubling both arms keeps a lever balanced
    expect(moment(4, 1) === moment(2, 2)).toBe(true);
    expect(moment(4, 2) === moment(2, 4)).toBe(true);
    // two meshes keep the direction; a small gear turns faster
    expect(gearTurn('cw', 2)).toBe('cw');
    expect(gearTurn('cw', 1)).toBe('ccw');
    expect(gearSpeed([24, 12], 1)).toBe(-2);
    expect(gearSpeed([12, 18, 24], 2)).toBeCloseTo(0.5);
    // a movable pulley: half the travel
    expect(pulley(2, 5, 4, 6).height).toBe(3);
    expect(pulley(1, 5, 4, 6).height).toBe(6);
    expect(pulley(2, 3, 6).lifts).toBe(false);
    // hydraulics: A1 h1 = A2 h2, work out never more than work in, equal forces don't lift
    for (const [a1, a2, s, f, w] of [[1, 2, 4, 4, 1], [1, 3, 6, 2, 5], [1, 4, 6, 3, 5], [2, 3, 6, 5, 4]] as const) {
      const r = hydraulic(a1, a2, s, f, w);
      if (!r.lifts) continue;
      expect(a1 * r.inTravel).toBeCloseTo(a2 * r.height);
      expect(w * r.height).toBeLessThanOrEqual(f * r.inTravel + 1e-9);
    }
    expect(hydraulic(1, 2, 4, 2, 4).lifts).toBe(false);
  });

  it('makes fair transfer tasks with new numbers, the answer on both sides', () => {
    const rng = mulberry32(11);
    for (const base of LABS) {
      const sides = new Set<number>();
      for (let k = 0; k < 60; k++) {
        const v = variant(base, rng);
        expect(isFair(v), `${base.id} ${JSON.stringify(v)}`).toBe(true);
        expect(kindOf(v)).toBe(kindOf(base));
        sides.add(answerOf(v)!);
      }
      expect(sides.size, base.id).toBe(2);
      // the mirror moves the answer
      expect(answerOf(mirror(base))).toBe(1 - answerOf(base)!);
    }
  });

  it('opens the next experiment only when the idea carries over to new numbers', () => {
    let s = readSave(null);
    expect(s.open).toBe(1);
    s = record(s, KINDS[0]!, false, true).save;
    expect(s.open).toBe(1);
    s = record(s, KINDS[0]!, true, false).save;
    expect(s.open).toBe(1);
    const r = record(s, KINDS[0]!, true, true);
    expect(r.opened).toBe(true);
    expect(r.save.open).toBe(2);
    expect(readSave(JSON.stringify(r.save))).toEqual(r.save);
    expect(readSave('{"open":99}').open).toBe(KINDS.length);
    expect(readSave('x')).toEqual({ open: 1, stats: {} });
  });

  it('plans a round: the newest kind first, then another; transfer differs from the first task', () => {
    const rng = mulberry32(2);
    const one = planRound(readSave(null), rng);
    expect(one).toHaveLength(1);
    expect(one[0]!.kind).toBe(KINDS[0]);
    const s = { open: 5, stats: {} };
    for (let k = 0; k < 20; k++) {
      const p = planRound(s, rng);
      expect(p).toHaveLength(2);
      expect(p[0]!.kind).toBe(KINDS[4]);
      for (const e of p) {
        expect(isFair(e.first) && isFair(e.transfer)).toBe(true);
        expect(JSON.stringify({ ...e.first, id: '' })).not.toBe(JSON.stringify({ ...e.transfer, id: '' }));
      }
    }
  });

  it('has every line it says, and an English word for every machine', () => {
    const ph = content.phrases as Record<string, string>;
    for (const k of KINDS) for (const s of ['q', 'why']) expect(ph[`raccoon.lab.${k}.${s}`], `${k}.${s}`).toBeDefined();
    const src = readFileSync('src/games/lab/LabScene.ts', 'utf8');
    for (const m of src.matchAll(/'(raccoon\.lab\.[a-z.]+)'/g)) expect(ph[m[1]!], m[1]).toBeDefined();
    for (const w of Object.values(LAB_WORD)) expect(ENGLISH[w], w).toBeDefined();
  });
});
