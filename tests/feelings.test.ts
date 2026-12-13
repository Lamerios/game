import { describe, expect, it } from 'vitest';
import { EMOTIONS, FACE_CHARS, faceSvg, PICTURE_CHAR } from '../src/art/emotions';
import { THEMES, themeWords, wordById } from '../src/core/dictionary';
import content from '../content/phrases.json';
import { ENGLISH } from '../src/core/phrases';
import { COLLECTIONS, LEVELS as LADDER } from '../src/games/common/collections';
import { mulberry32 } from '../src/games/common/rng';
import { GAMES } from '../src/games/registry';
import {
  LEVELS, MAX_LEVEL, memoryClean, planRound, readSave, spec, starsFor, STORIES, storyId, TASKS_PER_ROUND, wordsUpTo,
} from '../src/games/feelings/logic';

const PHRASES_FOR_TESTS: Record<string, string> = content.phrases;

describe('feelings: dictionary and art', () => {
  it('every feeling is a dictionary word with a picture, English clips and a portrait per hero', () => {
    for (const e of EMOTIONS) {
      expect(wordById(e).cat, e).toBe('feeling');
      expect(ENGLISH[e], e).toBe(e);
      expect(ENGLISH[`emo.who.${e}`], e).toBe(`Who is ${e}?`);
      expect(ENGLISH[`emo.it.${e}`], e).toBe(`This one is ${e}.`);
      expect(FACE_CHARS).toContain(PICTURE_CHAR[e]);
      for (const c of FACE_CHARS) expect(faceSvg(c, e)).toMatch(/^<svg[\s\S]*<\/svg>$/);
    }
    expect(themeWords('feelings').map((w) => w.id).sort()).toEqual([...EMOTIONS].sort());
    expect(THEMES.feelings.ru).toBe('Чувства');
    expect(wordsUpTo(1)).toEqual(['happy', 'sad', 'angry', 'scared']);
    for (const l of [1, 2, 3] as const) expect(wordsUpTo(l).length).toBeGreaterThanOrEqual(l === 1 ? 4 : 10);
  });

  it('every story and hero line exists', () => {
    for (const e of EMOTIONS) STORIES[e].forEach((_, n) => expect(PHRASES_FOR_TESTS[storyId(e, n)], storyId(e, n)).toBeTruthy());
    for (const c of FACE_CHARS) {
      expect(PHRASES_FOR_TESTS[`blot.feel.who.${c}`], c).toBeTruthy();
      expect(PHRASES_FOR_TESTS[`blot.feel.ask.${c}`], c).toBeTruthy();
    }
  });
});

describe('feelings: rounds', () => {
  it('plans a full round on every level with a right answer on the table', () => {
    for (let level = 1; level <= MAX_LEVEL; level++) {
      for (let seed = 1; seed <= 40; seed++) {
        const s = spec(level);
        const pool = wordsUpTo(s.words);
        const tasks = planRound(level, mulberry32(seed));
        expect(tasks).toHaveLength(TASKS_PER_ROUND);
        for (const t of tasks) {
          if (t.kind === 'memory') {
            expect(t.pairs).toHaveLength(s.pairs);
            expect(new Set(t.pairs.map((p) => p.face)).size).toBe(s.pairs);
            continue;
          }
          expect(pool).toContain(t.word);
          if (t.kind === 'story') {
            expect(t.options[t.answer]).toBe(t.word);
            expect(new Set(t.options).size).toBe(t.options.length);
            expect(t.options.length).toBe(s.options);
            expect(t.char).toBe(STORIES[t.word][t.story]);
            continue;
          }
          expect(t.cards).toHaveLength(s.cards);
          const right = t.cards.filter((c) => c.face === t.word && (t.kind === 'listen' || c.char === t.char));
          expect(right, `${level}/${seed} ${t.kind}`).toHaveLength(1);
          expect(t.cards[t.answer]).toBe(right[0]);
          // No two identical cards.
          expect(new Set(t.cards.map((c) => `${c.char}-${c.face}`)).size).toBe(t.cards.length);
        }
      }
    }
  });

  it('"who" needs both features: same hero with other feelings and other heroes with the same feeling', () => {
    const t = planRound(4, mulberry32(7)).find((x) => x.kind === 'who')!;
    if (t.kind !== 'who') throw new Error('no who task');
    expect(t.cards.some((c) => c.char === t.char && c.face !== t.word)).toBe(true);
    expect(t.cards.some((c) => c.char !== t.char && c.face === t.word)).toBe(true);
  });

  it('does not ask the same feeling twice in a row and starts with the focus words', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const words = planRound(3, mulberry32(seed), ['tired']).flatMap((t) => (t.kind === 'memory' ? [] : [t.word]));
      expect(words[0]).toBe('tired');
      for (let i = 1; i < words.length; i++) expect(words[i]).not.toBe(words[i - 1]);
    }
  });

  it('levels get harder', () => {
    for (let l = 2; l <= MAX_LEVEL; l++) {
      expect(LEVELS[l]!.cards).toBeGreaterThanOrEqual(LEVELS[l - 1]!.cards);
      expect(LEVELS[l]!.pairs).toBeGreaterThanOrEqual(LEVELS[l - 1]!.pairs);
    }
    expect(LEVELS[1]!.kinds.filter((k) => k === 'story')).toHaveLength(0);
  });

  it('scores, saves and is wired into the menu and progress', () => {
    expect(starsFor(6, 6)).toBe(3);
    expect(starsFor(5, 6)).toBe(3);
    expect(starsFor(3, 6)).toBe(2);
    expect(starsFor(2, 6)).toBe(1);
    expect(memoryClean(4, 2)).toBe(true);
    expect(memoryClean(4, 3)).toBe(false);
    expect(memoryClean(6, 3)).toBe(true);
    expect(readSave(null).level).toBe(1);
    expect(readSave('{"level":4}').level).toBe(4);
    expect(readSave('{"level":99}').level).toBe(1);
    expect(readSave('oops').level).toBe(1);
    expect(GAMES.find((g) => g.id === 'feelings')?.scene).toBe('Feelings');
    expect(LADDER.feelings).toBe(MAX_LEVEL);
    for (const id of COLLECTIONS.feelings!.items) expect(wordById(id), id).toBeDefined();
  });
});
