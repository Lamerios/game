/**
 * «Радиорубка»: English micro-dialogues (plan v1, E01–E03, content from
 * yunga-content-v1.json with fixes: every guest keeps one age everywhere —
 * Max 5, Lily 6, Ben 7, Mia 4 — the right side is balanced, and the drink
 * scenes mix full and short questions).
 *
 * Who speaks: 'host' = the radio voice on the ship; a guest id = that guest.
 * Every line is one clip `en.dlg.<voice>.<slug>` (see clipId), voiced by
 * Kokoro with the voice of its group (content/phrases.json english.voices).
 */

export type GuestId = 'max' | 'lily' | 'ben' | 'mia';
export type Speaker = 'host' | GuestId;
export type Skill = 'name' | 'age' | 'likes' | 'request' | 'speaker';
export type Mode = 'listen' | 'reply';

export interface Guest {
  id: GuestId;
  /** Name on screen and in English. */
  name: string;
  ru: string;
  /** Voice group: girls and boys have different voices. */
  voice: 'f' | 'm';
  age: number;
  /** Picture until the new art comes: a snake-game animal. */
  picture: string;
}

export const GUESTS: readonly Guest[] = [
  { id: 'max', name: 'Max', ru: 'Макс', voice: 'm', age: 5, picture: 'dog' },
  { id: 'lily', name: 'Lily', ru: 'Лили', voice: 'f', age: 6, picture: 'cat' },
  { id: 'ben', name: 'Ben', ru: 'Бен', voice: 'm', age: 7, picture: 'bear' },
  { id: 'mia', name: 'Mia', ru: 'Мия', voice: 'f', age: 4, picture: 'rabbit' },
];
export const guest = (id: GuestId) => GUESTS.find((g) => g.id === id)!;

export interface Line {
  who: Speaker;
  text: string;
}

/** Options: a guest, a number of candles, a picture word, or (reply) a line said by the role. */
export type Option = string | number;

export interface Dialog {
  id: string;
  skill: Skill;
  /** 1 names and ages, 2 likes and drinks, 3 replies, 4 two speakers. */
  level: 1 | 2 | 3 | 4;
  mode: Mode;
  /** The guest on the radio (whose picture, cake, box...). */
  guest: GuestId;
  lines: Line[];
  options: Option[];
  answer: Option;
  /** reply: the line the child picks for the guest (index into lines). */
  slot?: number;
  /** reply: what the role card shows. */
  role?: { candles?: number; fruit?: string; likes?: boolean };
  /** Lines of the meaningful question + answer pair, replayed after a first mistake. */
  key: [number, number];
}

const H = (text: string): Line => ({ who: 'host', text });
const G = (who: GuestId, text: string): Line => ({ who, text });
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const im = (n: number) => `I'm ${NUM[n]}.`;

function names(id: string, g: GuestId, other: GuestId, first: boolean): Dialog {
  const n = guest(g).name;
  return {
    id, skill: 'name', level: 1, mode: 'listen', guest: g, key: [0, 1],
    lines: [H("What's your name?"), G(g, `I'm ${n}.`), H('Hi!'), G(g, 'Hello!')],
    options: first ? [n, guest(other).name] : [guest(other).name, n], answer: n,
  };
}
function ages(id: string, g: GuestId, other: number, first: boolean): Dialog {
  const a = guest(g).age;
  return {
    id, skill: 'age', level: 1, mode: 'listen', guest: g, key: [2, 3],
    lines: [H(`Hi, ${guest(g).name}!`), G(g, 'Hi!'), H('How old are you?'), G(g, im(a))],
    options: first ? [a, other] : [other, a], answer: a,
  };
}
function likes(id: string, g: GuestId, a: string, b: string, likesFirst: boolean, first: boolean): Dialog {
  const yes = 'Yes, I do.', no = "No, I don't.";
  const want = likesFirst ? a : b;
  return {
    id, skill: 'likes', level: 2, mode: 'listen', guest: g, key: likesFirst ? [0, 1] : [2, 3],
    lines: [H(`Do you like ${a}?`), G(g, likesFirst ? yes : no), H(`Do you like ${b}?`), G(g, likesFirst ? no : yes)],
    options: first ? [want, likesFirst ? b : a] : [likesFirst ? b : a, want], answer: want,
  };
}
const ask = (drink: string, short: boolean) => (short ? `${drink[0]!.toUpperCase()}${drink.slice(1)}?` : `Would you like ${drink}?`);
function drinks(id: string, g: GuestId, a: string, b: string, takesFirst: boolean, shortA: boolean, shortB: boolean, first: boolean): Dialog {
  const yes = 'Yes, please.', no = 'No, thank you.';
  const want = takesFirst ? a : b;
  return {
    id, skill: 'request', level: 2, mode: 'listen', guest: g, key: takesFirst ? [0, 1] : [2, 3],
    lines: [H(ask(a, shortA)), G(g, takesFirst ? yes : no), H(ask(b, shortB)), G(g, takesFirst ? no : yes)],
    options: first ? [want, takesFirst ? b : a] : [takesFirst ? b : a, want], answer: want,
  };
}

export const DIALOGS: readonly Dialog[] = [
  names('D01', 'max', 'ben', true),
  names('D02', 'lily', 'mia', true),
  names('D03', 'ben', 'max', false),
  names('D04', 'mia', 'lily', false),
  ages('D05', 'max', 6, true),
  ages('D06', 'lily', 7, false),
  ages('D07', 'ben', 5, true),
  ages('D08', 'mia', 5, false),
  likes('D09', 'max', 'apples', 'pears', true, true),
  likes('D10', 'lily', 'apples', 'pears', false, false),
  likes('D11', 'ben', 'bananas', 'grapes', false, true),
  likes('D12', 'mia', 'bananas', 'grapes', true, false),
  drinks('D13', 'lily', 'milk', 'water', true, false, false, true),
  drinks('D14', 'ben', 'milk', 'water', false, false, true, false),
  drinks('D15', 'mia', 'juice', 'milk', false, false, false, true),
  drinks('D16', 'max', 'juice', 'water', true, true, false, false),
  {
    id: 'D17', skill: 'name', level: 3, mode: 'reply', guest: 'ben', slot: 1, key: [0, 1], role: { candles: 7 },
    lines: [H("What's your name?"), G('ben', "I'm Ben."), H('Nice to meet you!'), G('ben', 'You too!')],
    options: ["I'm Ben.", "I'm Max.", im(7)], answer: "I'm Ben.",
  },
  {
    id: 'D18', skill: 'name', level: 3, mode: 'reply', guest: 'mia', slot: 1, key: [0, 1], role: { candles: 4 },
    lines: [H("What's your name?"), G('mia', "I'm Mia."), H('Nice to meet you!'), G('mia', 'You too!')],
    options: [im(4), "I'm Lily.", "I'm Mia."], answer: "I'm Mia.",
  },
  {
    id: 'D19', skill: 'age', level: 3, mode: 'reply', guest: 'max', slot: 1, key: [0, 1], role: { candles: 5 },
    lines: [H('How old are you?'), G('max', im(5)), H('Happy birthday!'), G('max', 'Thank you!')],
    options: ["I'm Max.", im(5), im(6)], answer: im(5),
  },
  {
    id: 'D20', skill: 'age', level: 3, mode: 'reply', guest: 'lily', slot: 1, key: [0, 1], role: { candles: 6 },
    lines: [H('How old are you?'), G('lily', im(6)), H('Happy birthday!'), G('lily', 'Thank you!')],
    options: [im(5), im(6), "I'm Lily."], answer: im(6),
  },
  {
    id: 'D21', skill: 'likes', level: 3, mode: 'reply', guest: 'max', slot: 1, key: [0, 1], role: { fruit: 'apples', likes: true },
    lines: [H('Do you like apples?'), G('max', 'Yes, I do.'), H('Thanks for telling me.')],
    options: ["No, I don't.", 'Yes, I do.'], answer: 'Yes, I do.',
  },
  {
    id: 'D22', skill: 'likes', level: 3, mode: 'reply', guest: 'lily', slot: 1, key: [0, 1], role: { fruit: 'apples', likes: false },
    lines: [H('Do you like apples?'), G('lily', "No, I don't."), H('Thanks for telling me.')],
    options: ["No, I don't.", 'Yes, I do.'], answer: "No, I don't.",
  },
  {
    // Lily asks Ben: two numbers in the talk, the question is about Ben.
    id: 'D23', skill: 'speaker', level: 4, mode: 'listen', guest: 'ben', key: [0, 1],
    lines: [G('lily', 'How old are you, Ben?'), G('ben', `${im(7).slice(0, -1)}. And you?`), G('lily', im(6)), G('ben', 'Cool!')],
    options: [6, 7], answer: 7,
  },
  {
    id: 'D24', skill: 'speaker', level: 4, mode: 'listen', guest: 'mia', key: [2, 3],
    lines: [G('max', 'I like apples. Do you, Mia?'), G('mia', "No, I don't."), G('max', 'What do you like?'), G('mia', 'I like pears.')],
    options: ['pears', 'apples'], answer: 'pears',
  },
];

export const dialogById = (id: string) => DIALOGS.find((d) => d.id === id);

/** Voice group of a speaker: h = the ship's radio, f / m = girl / boy guests. */
export const voiceOf = (who: Speaker): 'h' | 'f' | 'm' => (who === 'host' ? 'h' : guest(who).voice);

export const slug = (text: string) =>
  text.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Clip id (without "en.") of a line said by `who`. */
export const clipId = (who: Speaker, text: string) => `dlg.${voiceOf(who)}.${slug(text)}`;

/** "This is Max." — the radio introduces the guests before the first name scenes. */
export const introLine = (g: Guest) => `This is ${g.name}.`;

/**
 * The lighthouse story («Маяк погас», plan W02): Lily calls the lighthouse,
 * the keeper (the radio voice) says which box to bring.
 */
export const BOX_COLORS = ['red', 'blue', 'green'] as const;
export type BoxColor = (typeof BOX_COLORS)[number];
export const lighthouseTalk = (c: BoxColor): Line[] => [
  G('lily', 'Hello, lighthouse! What do you need?'),
  H(`The lamp is broken. Please bring the ${c} box.`),
  G('lily', 'OK! The ' + c + ' box.'),
];

/** Every English clip the radio needs: id → text. */
export function radioClips(): Record<string, string> {
  const out: Record<string, string> = {};
  const add = (who: Speaker, text: string) => {
    out[clipId(who, text)] = text;
  };
  for (const d of DIALOGS) {
    d.lines.forEach((l) => add(l.who, l.text));
    if (d.mode === 'reply') for (const o of d.options) add(d.guest, String(o));
  }
  for (const c of BOX_COLORS) lighthouseTalk(c).forEach((l) => add(l.who, l.text));
  for (const g of GUESTS) {
    add('host', introLine(g));
    add(g.id, g.name);
  }
  return out;
}
