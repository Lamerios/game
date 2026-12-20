import { describe, expect, it } from 'vitest';
import content from '../content/phrases.json';
import { readFileSync } from 'node:fs';
import { advance, fresh, grant, NODES, onRunEnd, PRIZE_STARS, readSave, replay, startGame } from '../src/games/expedition/logic';

describe('expedition «Маяк погас»', () => {
  it('moves on node by node and keeps the checkpoint in the save', () => {
    let s = fresh(() => 0);
    expect(s.box).toBe('red');
    s = advance(s);
    expect(NODES[s.node]).toBe('road');
    expect(readSave(JSON.stringify(s))).toEqual(s);
  });

  it('a game started from the story moves it on only when a run of that game is finished after the start', () => {
    let s = advance(fresh());
    s = startGame(s, 'race', 1000);
    expect(onRunEnd(s, 'race', true, 900)).toBe(s);
    expect(onRunEnd(s, 'race', false, 2000)).toBe(s);
    expect(onRunEnd(s, 'snake', true, 2000)).toBe(s);
    const n = onRunEnd(s, 'race', true, 2000);
    expect(NODES[n.node]).toBe('gears');
    expect(n.pending).toBeUndefined();
    // a second finished race doesn't skip the gears
    expect(onRunEnd(n, 'race', true, 3000)).toBe(n);
  });

  it('gives the prize once, also when the story is played again', () => {
    const a = grant(fresh());
    expect(a.stars).toBe(PRIZE_STARS);
    expect(grant(a.save).stars).toBe(0);
    const again = replay(a.save, () => 0.9);
    expect(again.node).toBe(0);
    expect(grant(again).stars).toBe(0);
  });

  it('reads a broken save as a fresh story', () => {
    expect(readSave('nope').node).toBe(0);
    expect(readSave('{"node":99,"box":"pink","granted":[1,"x"]}')).toMatchObject({ node: NODES.length, granted: ['x'] });
  });

  it('has every line it says', () => {
    const ph = content.phrases as Record<string, string>;
    const src = readFileSync('src/games/expedition/ExpeditionScene.ts', 'utf8');
    const ids = [...src.matchAll(/this\.ru\('([a-z.]+)'\)/g)].map((m) => `rumb.light.${m[1]}`);
    ids.push('rumb.light.lab.again', 'rumb.light.road.again', 'rumb.light.go.race', 'rumb.light.go.flight');
    expect(ids.length).toBeGreaterThan(10);
    for (const id of ids) expect(ph[id], id).toBeDefined();
  });
});
