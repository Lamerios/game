/**
 * «Настроение команды»: English words for feelings on crew portrait cards.
 *
 * Captain Klyaksa (the ex-villain octopus who "was bored alone") learns what the
 * crew feels and asks the child to help. Four kinds of tasks, mixed in a round:
 *
 *  - listen: hear "sad" → tap the card where someone is sad (3–6 cards, faces of
 *    different heroes, so the child learns the feeling, not one picture);
 *  - who:    "Найди Болтика" + "surprised" → two features at once: the cards
 *    have the same hero with other feelings and other heroes with the same one;
 *  - story:  a little story in Russian («У Пломбира растаяло мороженое»), the
 *    child picks the English word by ear (buttons only say the word): what would
 *    he feel? Reasoning about causes of feelings (theory of mind) + English;
 *  - memory: pairs face ↔ English word card, the word is heard when flipped.
 *
 * Pure logic here; the scene is FeelingsScene.ts.
 */
import { EMOTIONS, FACE_CHARS, type Emotion, type FaceChar } from '../../art/emotions';
import { wordById, type Level } from '../../core/dictionary';
import type { Rng } from '../common/rng';

export const GAME_ID = 'feelings';
export const MAX_LEVEL = 6;
export const SAVE_KEY = 'feelings-progress';
export const TASKS_PER_ROUND = 6;

export type Kind = 'listen' | 'who' | 'story' | 'memory';

export interface Card {
  char: FaceChar;
  face: Emotion;
}

export type Task =
  | { kind: 'listen'; word: Emotion; cards: Card[]; answer: number }
  | { kind: 'who'; word: Emotion; char: FaceChar; cards: Card[]; answer: number }
  | { kind: 'story'; word: Emotion; char: FaceChar; story: number; options: Emotion[]; answer: number }
  | { kind: 'memory'; pairs: Card[] };

export interface LevelSpec {
  /** Hardest dictionary level of the words. */
  words: Level;
  /** Cards on the table in listen / who. */
  cards: number;
  /** Word buttons in a story. */
  options: number;
  pairs: number;
  kinds: readonly Kind[];
}

export const LEVELS: Record<number, LevelSpec> = {
  1: { words: 1, cards: 3, options: 2, pairs: 3, kinds: ['listen', 'listen', 'listen', 'listen', 'listen', 'memory'] },
  2: { words: 2, cards: 4, options: 2, pairs: 4, kinds: ['listen', 'listen', 'who', 'story', 'listen', 'memory'] },
  3: { words: 2, cards: 4, options: 3, pairs: 4, kinds: ['listen', 'who', 'story', 'listen', 'who', 'memory'] },
  4: { words: 3, cards: 6, options: 3, pairs: 5, kinds: ['who', 'story', 'listen', 'who', 'story', 'memory'] },
  5: { words: 3, cards: 6, options: 3, pairs: 6, kinds: ['who', 'story', 'who', 'story', 'listen', 'memory'] },
  6: { words: 3, cards: 6, options: 4, pairs: 6, kinds: ['story', 'who', 'story', 'who', 'story', 'memory'] },
};
export const spec = (level: number): LevelSpec => LEVELS[Math.max(1, Math.min(MAX_LEVEL, Math.round(level)))]!;

/** Feelings up to a word level, easy first. */
export const wordsUpTo = (max: Level): Emotion[] => EMOTIONS.filter((e) => wordById(e).level <= max);

/**
 * Feelings that look alike or are easy to mix up by ear: never put both on the
 * table in an early level, and use them as tricky distractors in late ones.
 */
export const LOOKALIKE: Partial<Record<Emotion, Emotion[]>> = {
  tired: ['sleepy'], sleepy: ['tired'], scared: ['worried', 'surprised'], worried: ['scared', 'sad'],
  happy: ['excited', 'proud'], excited: ['happy'], proud: ['happy'], hot: ['angry', 'sick'], sick: ['hot', 'tired'],
  angry: ['hot'], sad: ['worried'], cold: ['scared'], surprised: ['scared'],
};

/**
 * Little stories for "what does he feel?": one or more per feeling, each about
 * one hero. Text and voice are phrases blot.feel.story.<word>.<n>.
 */
export const STORIES: Record<Emotion, FaceChar[]> = {
  happy: ['walrus', 'raccoon'],
  sad: ['walrus', 'raccoon'],
  angry: ['kettle', 'general'],
  scared: ['strelka', 'raccoon'],
  surprised: ['general', 'kettle'],
  tired: ['blot', 'general'],
  sleepy: ['raccoon', 'strelka'],
  hungry: ['walrus', 'blot'],
  cold: ['strelka', 'kettle'],
  hot: ['walrus', 'general'],
  sick: ['walrus', 'raccoon'],
  bored: ['blot', 'strelka'],
  excited: ['raccoon', 'kettle'],
  proud: ['strelka', 'blot'],
  shy: ['raccoon', 'walrus'],
  worried: ['kettle', 'general'],
};
export const storyId = (word: Emotion, n: number) => `blot.feel.story.${word}.${n}`;

const pick = <T>(rng: Rng, a: readonly T[]): T => a[Math.floor(rng() * a.length)]!;
export function shuffle<T>(rng: Rng, a: readonly T[]): T[] {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Other feelings for the table; lookalikes only from level 4 (then on purpose). */
function distractors(rng: Rng, word: Emotion, pool: readonly Emotion[], n: number, level: number): Emotion[] {
  const like = LOOKALIKE[word] ?? [];
  const others = shuffle(rng, pool.filter((e) => e !== word && (level >= 4 || !like.includes(e))));
  const tricky = level >= 4 ? shuffle(rng, like.filter((e) => pool.includes(e))).slice(0, 1) : [];
  const out = [...tricky];
  for (const e of others) if (out.length < n && !out.includes(e)) out.push(e);
  // A tiny pool (level 1 has four words): repeat feelings on other heroes.
  while (out.length < n) out.push(pick(rng, pool.filter((e) => e !== word)));
  return out;
}

function listenTask(rng: Rng, word: Emotion, pool: readonly Emotion[], s: LevelSpec, level: number): Task {
  const chars = shuffle(rng, FACE_CHARS);
  const faces = [word, ...distractors(rng, word, pool, s.cards - 1, level)];
  const cards = shuffle(rng, faces.map((face, i) => ({ char: chars[i % chars.length]!, face })));
  return { kind: 'listen', word, cards, answer: cards.findIndex((c) => c.face === word) };
}

/**
 * Find hero X with feeling Y. Distractors share one feature: X with other
 * feelings, and other heroes with Y, so neither the face nor the word alone is enough.
 */
function whoTask(rng: Rng, word: Emotion, pool: readonly Emotion[], s: LevelSpec, level: number): Task {
  const char = pick(rng, FACE_CHARS);
  const others = shuffle(rng, FACE_CHARS.filter((c) => c !== char));
  const n = s.cards;
  const sameChar = distractors(rng, word, pool, Math.ceil((n - 1) / 2), level).map((face) => ({ char, face }));
  const sameFace = others.slice(0, n - 1 - sameChar.length).map((c) => ({ char: c, face: word }));
  const cards = shuffle(rng, [{ char, face: word }, ...sameChar, ...sameFace]);
  return { kind: 'who', word, char, cards, answer: cards.findIndex((c) => c.char === char && c.face === word) };
}

function storyTask(rng: Rng, word: Emotion, pool: readonly Emotion[], s: LevelSpec, level: number): Task {
  const heroes = STORIES[word];
  const story = Math.floor(rng() * heroes.length);
  const options = shuffle(rng, [word, ...distractors(rng, word, pool, s.options - 1, level)].filter((e, i, a) => a.indexOf(e) === i));
  return { kind: 'story', word, char: heroes[story]!, story, options, answer: options.indexOf(word) };
}

function memoryTask(rng: Rng, words: readonly Emotion[], pool: readonly Emotion[], n: number): Task {
  const chosen = [...words.filter((w, i) => words.indexOf(w) === i)];
  for (const e of shuffle(rng, pool)) if (chosen.length < n && !chosen.includes(e)) chosen.push(e);
  const chars = shuffle(rng, FACE_CHARS);
  return { kind: 'memory', pairs: chosen.slice(0, n).map((face, i) => ({ char: chars[i % chars.length]!, face })) };
}

/**
 * A round of TASKS_PER_ROUND tasks. `focus` are the words to practise first
 * (from the spaced-repetition log); the rest is filled from the level's pool.
 * No word is asked twice in a row.
 */
export function planRound(level: number, rng: Rng, focus: readonly Emotion[] = []): Task[] {
  const s = spec(level);
  const pool = wordsUpTo(s.words);
  const queue = [...focus.filter((w) => pool.includes(w)), ...shuffle(rng, pool)];
  const asked: Emotion[] = [];
  const next = (): Emotion => {
    const last = asked[asked.length - 1];
    const i = queue.findIndex((w) => w !== last && !asked.slice(-3).includes(w));
    const w = i >= 0 ? queue.splice(i, 1)[0]! : pick(rng, pool.filter((e) => e !== last));
    asked.push(w);
    return w;
  };
  return s.kinds.map((k) => {
    if (k === 'memory') return memoryTask(rng, asked.slice(-s.pairs), pool, s.pairs);
    const w = next();
    if (k === 'who') return whoTask(rng, w, pool, s, level);
    if (k === 'story') return storyTask(rng, w, pool, s, level);
    return listenTask(rng, w, pool, s, level);
  });
}

/** A memory game counts as clean with at most this many extra flips (pairs + 2 misses). */
export const memoryClean = (pairs: number, misses: number) => misses <= Math.max(2, Math.floor(pairs / 2));

/** ★★★ = 5 of 6 clean, ★★ = 3+, otherwise ★. */
export function starsFor(clean: number, total: number): 1 | 2 | 3 {
  if (total <= 0) return 1;
  const r = clean / total;
  return r >= 5 / 6 - 1e-9 ? 3 : r >= 0.5 ? 2 : 1;
}

export interface FeelingsSave {
  level: number;
}
export function readSave(raw: string | null): FeelingsSave {
  try {
    const level = Number((JSON.parse(raw ?? '{}') as { level?: unknown }).level);
    return { level: level >= 1 && level <= MAX_LEVEL ? Math.round(level) : 1 };
  } catch {
    return { level: 1 };
  }
}
