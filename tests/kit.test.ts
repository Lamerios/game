import { describe, expect, it } from 'vitest';
import { ENGLISH } from '../src/core/phrases';
import { ruLabel } from '../src/core/wordLog';
import { mulberry32 } from '../src/games/common/rng';
import { PLANES, parseFlight } from '../src/games/flight/logic';
import { CARS, freshProgress, parseProgress } from '../src/games/race/logic';
import {
  earnPart, install, installed, kitEnglish, kitPlan, parsePart, partLine, partText, PART_KINDS, pending, planTask, SLOTS, slotNeed, tier, wordId, type Part,
} from '../src/games/race/kit';
import { carKitSvg, kitKey, partIconSvg, planeKitSvg, vehicleKey } from '../src/games/race/kitArt';

const won = (p: ReturnType<typeof freshProgress>, id: string, n: number) => ({ ...p, kitWon: { ...p.kitWon, [id]: n } });

describe('kit (обвес)', () => {
  it('gives every car and plane five different parts, easy words first', () => {
    for (const [i, c] of CARS.entries()) {
      const plan = kitPlan('car', c.shape, i);
      expect(plan.length, c.id).toBe(SLOTS);
      expect(new Set(plan.map((k) => k.id)).size).toBe(SLOTS);
      expect(plan.map((k) => k.level)).toEqual([...plan.map((k) => k.level)].sort());
      expect(plan.every((k) => k.for.includes('car'))).toBe(true);
    }
    for (const [i, p] of PLANES.entries()) {
      const plan = kitPlan('plane', p.shape, i);
      expect(plan.length, p.id).toBe(SLOTS);
      expect(plan.every((k) => k.for.includes('plane') && (!k.shapes || k.shapes.includes(p.shape)))).toBe(true);
    }
  });

  it('teaches different words on neighbouring cars and uses every part word', () => {
    const sets = CARS.map((c, i) => kitPlan('car', c.shape, i).map((k) => k.id).join());
    expect(sets[0]).not.toBe(sets[1]);
    const used = new Set([...CARS.flatMap((c, i) => kitPlan('car', c.shape, i)), ...PLANES.flatMap((p, i) => kitPlan('plane', p.shape, i))].map((k) => k.id));
    expect([...used].sort()).toEqual(PART_KINDS.map((k) => k.id).sort());
  });

  it('wins slots for 2 stars, then 3, the last one only without a mistake', () => {
    expect([0, 1, 2, 3, 4].map(slotNeed)).toEqual([{ stars: 2 }, { stars: 2 }, { stars: 3 }, { stars: 3 }, { flawless: true }]);
    let p = freshProgress();
    expect(earnPart(p, 'red', { stars: 1, flawless: false, practice: false }).won).toBe(false);
    expect(earnPart(p, 'red', { stars: 3, flawless: true, practice: true }).won).toBe(false);
    const r = earnPart(p, 'red', { stars: 2, flawless: false, practice: false });
    expect(r.won).toBe(true);
    p = r.progress;
    expect(pending(p, 'red')).toBe(1);
    // one part waits at a time
    expect(earnPart(p, 'red', { stars: 3, flawless: true, practice: false }).won).toBe(false);
    p = install(p, 'red', { kind: 'wheels', color: 'gold' });
    p = won(p, 'red', 2);
    p = install(p, 'red', { kind: 'wheels', color: 'gold' });
    expect(earnPart(p, 'red', { stars: 2, flawless: false, practice: false }).won).toBe(false);
    expect(earnPart(p, 'red', { stars: 3, flawless: false, practice: false }).won).toBe(true);
    p = { ...p, kit: { red: ['wheels:gold', 'lights:blue', 'stripes:red', 'mirrors:red'] }, kitWon: { red: 4 } };
    expect(earnPart(p, 'red', { stars: 3, flawless: false, practice: false }).won).toBe(false);
    expect(earnPart(p, 'red', { stars: 3, flawless: true, practice: false }).won).toBe(true);
  });

  it('asks harder as more parts go on', () => {
    const rng = mulberry32(5);
    let p = won(freshProgress(), 'red', 1);
    const t0 = planTask(p, 'car', 'formula', 0, 'red', rng)!;
    expect(t0.kinds).toContain(t0.kind);
    expect(t0.kinds.length).toBe(3);
    expect(t0.target).toBeUndefined();
    p = { ...p, kit: { blue: ['wheels:red', 'lights:blue', 'flag:red:big'], yellow: [] } };
    expect(tier(p)).toBe(1);
    const t1 = planTask(p, 'car', 'formula', 0, 'red', rng)!;
    expect(t1.target).toBeDefined();
    expect(t1.variants.length).toBe(3);
    p = { ...p, kit: { ...p.kit, yellow: ['wheels:red', 'lights:blue', 'flag:red:big', 'stars:gold', 'stripes:red'], green: ['wheels:red', 'lights:blue'] } };
    expect(tier(p)).toBe(2);
    // a sized part at the top tier: big and small of two colours
    const flagCar = CARS.findIndex((c, i) => !p.kit[c.id] && kitPlan('car', c.shape, i)[0]!.id === 'flag');
    const car = CARS[flagCar]!;
    const t2 = planTask(won(p, car.id, 1), 'car', car.shape, flagCar, car.id, rng)!;
    expect(t2.kind.id).toBe('flag');
    expect(t2.kinds.length).toBe(4);
    expect(new Set(t2.variants.map((v) => v.size))).toEqual(new Set(['big', 'small']));
  });

  it('puts the least heard parts on the cards', () => {
    const p = won(freshProgress(), 'red', 1);
    const heard = Object.fromEntries(PART_KINDS.map((k) => [wordId(k.id), 50]));
    heard[wordId('bumper')] = 0;
    heard[wordId('mirrors')] = 0;
    const t = planTask(p, 'car', 'formula', 0, 'red', mulberry32(1), heard)!;
    expect(t.kind.id).toBe('wheels');
    expect(t.kinds.filter((k) => k !== t.kind).map((k) => k.id).sort()).toEqual(['bumper', 'mirrors']);
  });

  it('keeps parts in the save and drops broken ones', () => {
    const p = parseProgress({ kit: { red: ['wheels:gold', 'bogus:red', 'flag:red:huge', 'flag:red:small'], '../x': ['wheels:gold'] }, kitWon: { red: 1 } });
    expect(p.kit).toEqual({ red: ['wheels:gold', 'flag:red:small'] });
    expect(p.kitWon.red).toBe(2);
    expect(installed(p, 'red')).toEqual([{ kind: 'wheels', color: 'gold' }, { kind: 'flag', color: 'red', size: 'small' }]);
    expect(parseFlight({ kit: { 'p-red': ['smoke:red:big'] } }).kit).toEqual({ 'p-red': ['smoke:red:big'] });
    expect(parsePart('wheels:purple')).toBeUndefined();
  });

  it('says every part in English, with a clip, and labels it for the parents', () => {
    for (const [id, text] of Object.entries(kitEnglish())) expect(ENGLISH[id], id).toBe(text);
    expect(partText({ kind: 'wheels', color: 'gold' })).toBe('Gold wheels!');
    expect(partText({ kind: 'flag', color: 'red', size: 'big' })).toBe('A big red flag!');
    expect(partLine({ kind: 'flag', color: 'red', size: 'big' })).toBe('kit.flag.red.big');
    for (const k of PART_KINDS) expect(ruLabel(wordId(k.id)), k.id).toBe(k.ru);
  });

  it('draws every part on every vehicle and alone', () => {
    for (const k of PART_KINDS) {
      const part: Part = { kind: k.id, color: k.colors[0]!, ...(k.sized ? { size: 'small' as const } : {}) };
      expect(partIconSvg(part)).toMatch(/^<svg[\s\S]+<\/svg>$/);
      expect(partIconSvg(part).length).toBeGreaterThan(200);
      for (const c of CARS) if (k.for.includes('car')) expect(carKitSvg(c, [part]).length, `${c.id} ${k.id}`).toBeGreaterThan(carKitSvg(c, []).length);
      for (const pl of PLANES) if (k.for.includes('plane') && (!k.shapes || k.shapes.includes(pl.shape))) expect(planeKitSvg(pl, [part]).length, `${pl.id} ${k.id}`).toBeGreaterThan(planeKitSvg(pl, []).length);
    }
    const p = install(freshProgress(), 'red', { kind: 'wheels', color: 'gold' });
    expect(vehicleKey(false, 'red', p)).toBe(kitKey('race-car-red', [{ kind: 'wheels', color: 'gold' }]));
    expect(vehicleKey(false, 'blue', p)).toBe('race-car-blue');
  });
});
