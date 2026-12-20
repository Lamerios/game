import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import content from '../content/phrases.json';
import { allClips, DIALOG_EN, englishVoiceOf } from '../src/core/phrases';
import { mulberry32 } from '../src/games/common/rng';
import { clipId, DIALOGS, GUESTS, guest, radioClips } from '../src/games/radio/content';
import { CALLS_PER_ROUND, isOwn, isRight, outcomeOf, planCalls, readSave, record, TO_OPEN } from '../src/games/radio/logic';

const NUM: Record<string, number> = { four: 4, five: 5, six: 6, seven: 7 };

describe('radio room', () => {
  it('has 24 talks with unique ids, 18 to listen and 6 to answer', () => {
    expect(DIALOGS).toHaveLength(24);
    expect(new Set(DIALOGS.map((d) => d.id)).size).toBe(24);
    expect(DIALOGS.filter((d) => d.mode === 'listen')).toHaveLength(18);
    expect(DIALOGS.filter((d) => d.mode === 'reply')).toHaveLength(6);
  });

  it('has one right answer among the options of every talk, said in the talk', () => {
    for (const d of DIALOGS) {
      expect(d.options.filter((o) => isRight(d, o)), d.id).toHaveLength(1);
      expect(new Set(d.options.map(String)).size, d.id).toBe(d.options.length);
      expect(d.lines.length >= 3 && d.lines.length <= 4, d.id).toBe(true);
      if (d.mode === 'reply') expect(d.lines[d.slot!]!.text, d.id).toBe(d.answer);
      const [a, b] = d.key;
      expect(a < b && b < d.lines.length, d.id).toBe(true);
    }
  });

  it('keeps every guest at one age in every talk', () => {
    for (const d of DIALOGS) {
      for (const l of d.lines) {
        if (l.who === 'host') continue;
        const m = /I'm (four|five|six|seven)/.exec(l.text);
        if (m) expect(NUM[m[1]!], `${d.id}: ${l.text}`).toBe(guest(l.who).age);
      }
      if (d.skill === 'age' && d.mode === 'listen') expect(d.answer, d.id).toBe(guest(d.guest).age);
      if (d.role?.candles) expect(d.role.candles, d.id).toBe(guest(d.guest).age);
    }
    expect(new Set(GUESTS.map((g) => g.age)).size).toBe(GUESTS.length);
  });

  it('puts the right card on each side equally often in every group of four', () => {
    for (const skill of ['name', 'age', 'likes', 'request'] as const) {
      const group = DIALOGS.filter((d) => d.skill === skill && d.mode === 'listen');
      expect(group).toHaveLength(4);
      expect(group.filter((d) => isRight(d, d.options[0]!)).length, skill).toBe(2);
    }
  });

  it('has a clip with the right voice for every line, option and intro', () => {
    const need = radioClips();
    const clips = allClips([]);
    for (const [id, text] of Object.entries(need)) {
      expect(DIALOG_EN[id], id).toBe(text);
      expect(clips.get(`en.${id}`), id).toBe(text);
      expect(englishVoiceOf(id), id).toBeDefined();
    }
    expect(Object.keys(DIALOG_EN).sort()).toEqual(Object.keys(need).sort());
    // girls and boys sound different; the radio is a third voice
    expect(englishVoiceOf(clipId('lily', 'Hi!'))).not.toBe(englishVoiceOf(clipId('max', 'Hi!')));
    expect(englishVoiceOf(clipId('host', 'Hi!'))).not.toBe(englishVoiceOf(clipId('max', 'Hi!')));
    // no digits for the voice
    for (const t of Object.values(need)) expect(/\d/.test(t), t).toBe(false);
  });

  it('has every Russian line the scene asks for', () => {
    const ph = content.phrases as Record<string, string>;
    const src = readFileSync('src/games/radio/RadioScene.ts', 'utf8');
    const ids = new Set([...src.matchAll(/'(strelka\.radio\.[a-z.]+)'/g)].map((m) => m[1]!));
    for (const s of ['name', 'age', 'likes', 'request']) ids.add(`strelka.radio.q.${s}`);
    for (let i = 0; i < 3; i++) ids.add(`strelka.radio.good.${i}`);
    expect(ids.size).toBeGreaterThan(12);
    for (const id of ids) expect(ph[id], id).toBeDefined();
  });

  it('counts an answer as own only without a mistake or a hint', () => {
    expect(outcomeOf({ wrong: 0, replays: 0, hinted: false, shown: false })).toBe('independent');
    expect(outcomeOf({ wrong: 0, replays: 2, hinted: false, shown: false })).toBe('replayed');
    expect(outcomeOf({ wrong: 1, replays: 0, hinted: false, shown: false })).toBe('repaired');
    expect(outcomeOf({ wrong: 2, replays: 0, hinted: true, shown: false })).toBe('assisted');
    expect(outcomeOf({ wrong: 3, replays: 1, hinted: true, shown: true })).toBe('shown');
    expect(['independent', 'replayed'].every((o) => isOwn(o as never))).toBe(true);
    expect(isOwn('repaired')).toBe(false);
  });

  it('opens the next kind of talk after three different talks understood, not before', () => {
    let s = readSave(null);
    expect(s.level).toBe(1);
    s = record(s, 'D01', 'independent', '2026-12-20').save;
    s = record(s, 'D01', 'independent', '2026-12-20').save;
    s = record(s, 'D02', 'shown', '2026-12-20').save;
    expect(s.level).toBe(1);
    s = record(s, 'D05', 'replayed', '2026-12-20').save;
    const r = record(s, 'D06', 'independent', '2026-12-21');
    expect(r.opened).toBe(true);
    expect(r.save.level).toBe(2);
    expect(TO_OPEN).toBe(3);
    expect(readSave(JSON.stringify(r.save))).toEqual(r.save);
    expect(readSave('{"level":99,"stats":{"X":{"n":1}}}')).toEqual({ level: 4, met: false, stats: {} });
    expect(readSave('nope').level).toBe(1);
  });

  it('plans a round from open talks: one of the newest level, no repeats', () => {
    const rng = mulberry32(4);
    let s = readSave(null);
    for (let k = 0; k < 20; k++) {
      const calls = planCalls(s, rng);
      expect(calls).toHaveLength(CALLS_PER_ROUND);
      expect(new Set(calls.map((c) => c.id)).size).toBe(CALLS_PER_ROUND);
      expect(calls.every((c) => c.level <= s.level)).toBe(true);
    }
    s = { ...s, level: 3 };
    for (let k = 0; k < 20; k++) {
      const calls = planCalls(s, rng, CALLS_PER_ROUND, ['D17', 'D18']);
      expect(calls.some((c) => c.level === 3)).toBe(true);
      expect(calls.some((c) => c.id === 'D17' || c.id === 'D18')).toBe(false);
    }
  });
});
