import content from '../../content/phrases.json';

/**
 * Spoken lines (SDD 6). Every phrase lives in content/phrases.json with stress
 * marks; a phrase with slots is cut into clips at the slots, so
 * "Загрузи в трюм ровно {n}." becomes clip `hold.load.0` + clip `num.nom.7` + …
 * tools/tts.ts pre-generates one mp3 per clip; core/audio.ts plays them in a row.
 * Pure TS: shared by the game and the generator script.
 */

/** One clip. `say` is what goes to TTS ('' = nothing to voice, e.g. a lone "."). */
export interface Seg {
  id: string;
  show: string;
  say: string;
  /** false when no clip can exist for it (number out of range); forces the browser voice. */
  voiced: boolean;
}

export interface Utterance {
  /** Text for the speech bubble. */
  show: string;
  segs: Seg[];
  /** Who speaks (first part of the phrase id, e.g. "rumb"), for the bubble and the browser voice. */
  speaker?: string;
  /** Language for the browser voice; Russian when absent. */
  lang?: string;
}

export type PhraseId = keyof typeof content.phrases;
export type Params = Record<string, number | string>;

const PHRASES: Record<string, string> = content.phrases;
const NUMBERS: Record<'nom' | 'gen', string[]> = content.numbers;
const STRESS: Record<string, string> = content.stress;
/** How a letter is named aloud ("Д" → "дэ"), for {x:letter} slots. */
const LETTER_NAMES: Record<string, string> = content.letters;
/**
 * English dialogue lines (the radio room): id "dlg.<voice>.<slug>" → text.
 * Kept apart from ENGLISH (the word planners never see them); voiced by
 * Kokoro with the voice of the id's group, see englishVoiceOf.
 */
export const DIALOG_EN: Record<string, string> = (content.english as { dialog?: Record<string, string> }).dialog ?? {};
/** Kokoro voice per clip-id prefix ("dlg.f" → "af_sky"); other English clips use ENGLISH_VOICE. */
export const ENGLISH_VOICES: Record<string, string> = (content.english as { voices?: Record<string, string> }).voices ?? {};
/** The Kokoro voice of an English clip id (without "en."). */
export function englishVoiceOf(id: string): string | undefined {
  const key = Object.keys(ENGLISH_VOICES).filter((p) => id === p || id.startsWith(`${p}.`)).sort((a, b) => b.length - a.length)[0];
  return key ? ENGLISH_VOICES[key] : undefined;
}
/** Voice settings per speaker; a phrase id "rumb.…" is spoken by "rumb". */
export const SPEAKERS: Record<string, { voice: string; emotion: string; speed: string; pitch: number }> = content.speakers;
/** English words (Snake game): id → text for the en-US voice. Clips are `en.<id>`. */
export const ENGLISH: Record<string, string> = content.english.words;
/** How the English clips are made (tools/tts.ts → Kokoro); `lang` also picks the browser voice. */
export const ENGLISH_VOICE: { engine: string; voice: string; lang: string; emotion: string; speed: string; take?: string } =
  content.english.voice;
/** The child's name the clips are generated with, with its stress mark. */
export const CHILD = content.child;

/**
 * Name the game addresses the child by. When it differs from the name the clips
 * were generated with, phrases with {name} go to the browser voice.
 */
let childName = CHILD.name;
export function setChildName(name: string) {
  childName = name.trim() || CHILD.name;
}
const NAME = /\{name\}/g;

export function speakerOf(id: string): string | undefined {
  const head = id.split('.')[0]!;
  return SPEAKERS[head] ? head : undefined;
}

const SLOT = /\{(\w+)(?::(gen|fem|text|letter))?\}/g;
const HAS_LETTER = /[\p{L}\p{N}]/u;
const WORD = /[а-яё]+/g;

export const unstress = (s: string) => s.replace(/\+/g, '');

/** FNV-1a, base36: a stable id for free text that both the game and the script compute. */
export function textId(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `t.${(h >>> 0).toString(36)}`;
}

/** Free text (e.g. what is written in the note) → TTS input with stress from the dictionary. */
export function stressText(text: string): string {
  return text.toLowerCase().replace(WORD, (w) => STRESS[w] ?? w);
}

function staticSeg(id: string, piece: string): Seg {
  const say = HAS_LETTER.test(piece) ? piece.trim() : '';
  return { id, show: unstress(piece), say, voiced: true };
}

export type NumberCase = 'nom' | 'gen' | 'fem';

/** Feminine nominative ("одна монета", "две бочки"); undefined where it is the same as the masculine. */
function femWord(n: number): string | undefined {
  const nom = NUMBERS.nom[n];
  if (nom === undefined) return undefined;
  const fem = nom.replace(/од\+ин$/, 'одн+а').replace(/два$/, 'две');
  return fem === nom ? undefined : fem;
}

export function numberSeg(n: number, grammaticalCase: NumberCase = 'nom'): Seg {
  if (grammaticalCase === 'fem') {
    const fem = femWord(n);
    if (fem === undefined) return numberSeg(n, 'nom');
    return { id: `num.fem.${n}`, show: String(n), say: fem, voiced: Number.isInteger(n) };
  }
  const word = NUMBERS[grammaticalCase][n];
  return {
    id: `num.${grammaticalCase}.${n}`,
    show: String(n),
    say: word ?? String(n),
    voiced: word !== undefined && Number.isInteger(n),
  };
}

export function letterSeg(letter: string): Seg {
  const name = LETTER_NAMES[letter.toUpperCase()];
  return { id: `letter.${letter.toUpperCase()}`, show: letter, say: name ?? letter, voiced: name !== undefined };
}

export function textSeg(text: string): Seg {
  return { id: textId(text), show: text, say: stressText(text), voiced: true };
}

/** Builds the utterance for a phrase from phrases.json. */
export function phrase(id: PhraseId, params: Params = {}): Utterance {
  const raw = PHRASES[id];
  if (raw === undefined) throw new Error(`Unknown phrase ${id}`);
  // {name} is not a clip boundary: clips are generated with the name inside, so it sounds whole.
  const named = raw.includes('{name}');
  const tpl = raw.replace(NAME, CHILD.say);
  const segs: Seg[] = [];
  const hasSlots = tpl.search(SLOT) >= 0;
  let last = 0;
  let piece = 0;
  for (const m of tpl.matchAll(SLOT)) {
    if (m.index > last) segs.push(staticSeg(`${id}.${piece}`, tpl.slice(last, m.index)));
    piece++;
    const [, name, kind] = m;
    const v = params[name!];
    if (v === undefined) throw new Error(`Phrase ${id}: missing {${name}}`);
    segs.push(
      kind === 'text' ? textSeg(String(v)) : kind === 'letter' ? letterSeg(String(v)) : numberSeg(Number(v), (kind ?? 'nom') as NumberCase),
    );
    last = m.index + m[0].length;
  }
  if (last < tpl.length) segs.push(staticSeg(hasSlots ? `${id}.${piece}` : id, tpl.slice(last)));
  if (named && childName !== CHILD.name) {
    for (const sg of segs) {
      sg.show = sg.show.split(CHILD.name).join(childName);
      sg.say = sg.say.split(CHILD.say).join(childName);
      sg.voiced = false;
    }
  }
  return { show: segs.map((s) => s.show).join(''), segs, speaker: speakerOf(id) };
}

/** Several phrases said as one line (e.g. an instruction with optional extra sentences). */
export function join(...parts: Utterance[]): Utterance {
  return {
    show: parts.map((p) => p.show).join(' '),
    segs: parts.flatMap((p, i) => (i === 0 ? p.segs : [{ id: '', show: ' ', say: '', voiced: true }, ...p.segs])),
    speaker: parts[0]?.speaker,
  };
}

/** An English word, spoken by the en-US voice (its own clip, never mixed with Russian). */
export function english(id: string): Utterance {
  const say = ENGLISH[id] ?? DIALOG_EN[id];
  if (say === undefined) throw new Error(`Unknown English word ${id}`);
  return { show: say, segs: [{ id: `en.${id}`, show: say, say, voiced: true }], lang: ENGLISH_VOICE.lang };
}

/** Any string, e.g. from a scene not moved to phrases.json yet: one clip keyed by its text. */
export function free(text: string): Utterance {
  return { show: text, segs: [textSeg(text)] };
}

/** Text for the browser voice: words for numbers, no stress marks. */
export function webText(u: Utterance): string {
  return u.segs.map((s) => (s.voiced ? unstress(s.say) || s.show : s.show)).join(' ').replace(/\s+/g, ' ').replace(/ ([.,!?:])/g, '$1').trim();
}

/** All clips the game can ask for: id → TTS text. `texts` are the possible free texts. */
export function allClips(texts: Iterable<string>): Map<string, string> {
  const out = new Map<string, string>();
  const add = (s: Seg) => {
    if (s.say && s.voiced) out.set(s.id, s.say);
  };
  for (const id of Object.keys(PHRASES)) {
    const tpl = PHRASES[id]!.replace(NAME, '');
    // Static pieces only: fill slots with anything, then drop the slot clips.
    const dummy: Params = {};
    for (const m of tpl.matchAll(SLOT)) dummy[m[1]!] = m[2] === 'text' ? '' : m[2] === 'letter' ? 'А' : 0;
    phrase(id as PhraseId, dummy).segs.filter((s) => s.id === id || s.id.startsWith(`${id}.`)).forEach(add);
  }
  for (const c of ['nom', 'gen'] as const) NUMBERS[c].forEach((_, n) => add(numberSeg(n, c)));
  NUMBERS.nom.forEach((_, n) => add(numberSeg(n, 'fem')));
  Object.keys(LETTER_NAMES).forEach((l) => add(letterSeg(l)));
  Object.keys(ENGLISH).forEach((w) => english(w).segs.forEach(add));
  Object.keys(DIALOG_EN).forEach((w) => english(w).segs.forEach(add));
  for (const t of texts) add(textSeg(t));
  return out;
}

export const PRAISE_COUNT = Object.keys(PHRASES).filter((k) => k.startsWith('praise.')).length;
