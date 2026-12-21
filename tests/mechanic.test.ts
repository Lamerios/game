import { describe, expect, it } from 'vitest';

import phrases from '../content/phrases.json';
import { mulberry32 } from '../src/games/common/rng';
import {
  chooseKinds,
  FLOATS,
  gearTurn,
  IRON,
  KINDS,
  KINDS_AT,
  LIQUID_ANSWER,
  WHEEL_MODES, wheelAnswer,
  makePuzzle,
  parseMech,
  recordStop,
  seesawSide,
  START_LEVEL,
  type Puzzle,
} from '../src/games/race/mechanic';

const all: Puzzle[] = [];
for (let seed = 1; seed <= 60; seed++) {
  const rng = mulberry32(seed);
  for (const level of [1, 2, 3]) for (const kind of KINDS_AT[level]!) all.push(makePuzzle(kind, level, rng));
}

describe('mechanic puzzles', () => {
  it('neighbouring gears turn opposite ways', () => {
    expect(gearTurn(1, 0)).toBe(1);
    expect(gearTurn(1, 1)).toBe(-1);
    expect(gearTurn(1, 2)).toBe(1);
    expect(gearTurn(-1, 3)).toBe(1);
  });

  it('seesaw: weight times distance decides', () => {
    expect(seesawSide({ w: 2, d: 2 }, { w: 1, d: 2 })).toBe('left');
    expect(seesawSide({ w: 1, d: 1 }, { w: 1, d: 3 })).toBe('right');
    expect(seesawSide({ w: 2, d: 1 }, { w: 1, d: 2 })).toBe('even');
  });

  it('every puzzle has exactly one right option and its answer is right', () => {
    for (const p of all) {
      expect(p.answer).toBeGreaterThanOrEqual(0);
      expect(p.answer).toBeLessThan(p.options.length);
      expect(p.options.length).toBeGreaterThanOrEqual(2);
      const s = p.setup;
      const o = p.options[p.answer]!;
      if (s.kind === 'gears' && o.t === 'turn') expect(o.dir).toBe(gearTurn(s.first, s.n - 1));
      if (s.kind === 'seesaw' && o.t === 'side') expect(o.side).toBe(seesawSide(s.left, s.right));
      if (s.kind === 'float') {
        const want = s.ask === 'float';
        expect(p.options.filter((x) => x.t === 'item' && FLOATS[x.item] === want)).toHaveLength(1);
      }
      if (s.kind === 'magnet') {
        const want = s.ask === 'pull';
        expect(p.options.filter((x) => x.t === 'item' && IRON[x.item] === want)).toHaveLength(1);
      }
      if (s.kind === 'wrench' && o.t === 'wrench') expect(o.len).toBe(3);
      if (s.kind === 'wrench' && o.t === 'hand') expect(o.at).toBe('end');
      if (s.kind === 'wheels' && o.t === 'wheel') expect(o.lane).toBe(wheelAnswer(s.mode,s.sizes,s.offsets));
      if (s.kind === 'ramp' && o.t === 'car') expect(o.lane).toBe(s.better);
      if (s.kind === 'liquid' && o.t === 'liq') expect(o.v).toBe(LIQUID_ANSWER[s.mode]);
    }
  });

  it('harder levels ask harder things', () => {
    const r = mulberry32(5);
    expect(makePuzzle('gears', 1, r).setup).toMatchObject({ n: 2 });
    const g3 = makePuzzle('gears', 3, r).setup;
    expect(g3.kind === 'gears' && g3.n >= 4).toBe(true);
    expect(makePuzzle('seesaw', 3, r).options).toHaveLength(3);
    expect(makePuzzle('magnet', 3, r).setup).toMatchObject({ ask: 'not' });
  });

  it('the right answer is not always in the same place', () => {
    const places = new Set(all.filter((p) => p.kind === 'float' || p.kind === 'magnet').map((p) => p.answer));
    expect(places.size).toBeGreaterThan(1);
  });

  it('every line and English word exists', () => {
    const en = (phrases as { english: { words: Record<string, string> } }).english.words;
    const PHRASE_IDS = new Set(Object.keys((phrases as { phrases: Record<string, string> }).phrases));
    for (const p of all) {
      expect(PHRASE_IDS.has(p.q), p.q).toBe(true);
      expect(PHRASE_IDS.has(p.why), p.why).toBe(true);
      expect(en[p.en], p.en).toBeTruthy();
    }
    const ids = new Set(Object.keys((phrases as { phrases: Record<string, string> }).phrases));
    for (const id of ['intro', 'next', 'right', 'check']) expect(ids.has(`raccoon.race.mech.${id}`)).toBe(true);
  });
});

describe('mechanic progress', () => {
  it('starts at the start level and survives junk', () => {
    expect(parseMech(null).level).toBe(START_LEVEL);
    expect(parseMech({ level: 9, seen: { gears: 'x' }, last: ['nope', 'gears'] })).toMatchObject({ level: START_LEVEL, seen: {}, last: ['gears'] });
  });

  it('two different kinds per stop, not the last ones, least seen first', () => {
    const p = { ...parseMech(null), level: 3, seen: { gears: 5, seesaw: 5, ramp: 0, float: 0, magnet: 5, wrench: 5, wheels:5 }, last: ['ramp' as const] };
    const k = chooseKinds(p, mulberry32(1));
    expect(k).toHaveLength(2);
    expect(new Set(k).size).toBe(2);
    expect(k).not.toContain('ramp');
    expect(k).toContain('float');
  });

  it('over many stops every kind comes up', () => {
    let p = { ...parseMech(null), level: 1 };
    const rng = mulberry32(3);
    const met = new Set<string>();
    for (let i = 0; i < 6; i++) {
      const k = chooseKinds(p, rng);
      k.forEach((x) => met.add(x));
      p = recordStop(p, k, [true, false], 1);
    }
    expect(met.size).toBe(KINDS.length);
    expect(p.total).toBe(12);
    expect(p.right).toBe(6);
  });
});

it('wheel topics require different physical reasoning and vary answer position',()=>{
  const answers=new Set<number>();
  for(const mode of WHEEL_MODES){
    for(let i=0;i<40;i++){
      const p=makePuzzle('wheels',3,mulberry32(i),undefined,mode);
      expect(p.setup.kind).toBe('wheels');
      if(p.setup.kind!=='wheels')throw Error('wrong setup');
      const s=p.setup;
      expect(s.mode).toBe(mode);
      expect(p.options.every(o=>o.t==='wheel')).toBe(true);
      const a=p.answer,b=1-a;
      if(mode==='axle')expect(s.offsets[a]).toBe(0);
      else if(mode==='distance')expect(s.sizes[a]!).toBeGreaterThan(s.sizes[b]!);
      else expect(s.sizes[a]!).toBeLessThan(s.sizes[b]!);
      answers.add(a);
    }
  }
  expect(answers.size).toBe(2);
});
