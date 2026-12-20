import { shuffle, type Rng } from '../common/rng';
import type { CarId, Progress } from './logic';

/**
 * «Обвес»: parts for every car and every plane, once the garage and the hangar
 * are full. Each vehicle has five slots. A part is won by a race (a flight) on
 * the child's own track or a harder one, and the slots get harder to win: two
 * stars, then three, and the last one only for a race without a mistake.
 *
 * The part is not just given: the mechanic asks for it in English. First the
 * name of the part among other parts («Spoiler!»), then, as the child gets
 * better, which one exactly: a colour («Gold wheels!»), then a size and a colour
 * together («A big red flag!»). Every car and plane has its own five parts, so
 * the words differ from vehicle to vehicle, and the parts the child heard least
 * (or mixed up) come back as the other cards.
 */

export type KitVehicle = 'car' | 'plane';
export type PartColor = 'red' | 'blue' | 'green' | 'yellow' | 'gold' | 'white' | 'black' | 'pink' | 'orange' | 'purple';
export type PartSize = 'big' | 'small';

export interface PartKind {
  id: string;
  /** English name, as the voice says it alone. */
  en: string;
  /** Russian name for the parents' word list and the caption after the answer. */
  ru: string;
  /** Word difficulty, as in the dictionary: 1 first words, 3 hard. */
  level: 1 | 2 | 3;
  /** A plural noun takes no "a": «Gold wheels!», «A gold spoiler!». */
  plural: boolean;
  for: readonly KitVehicle[];
  /** Plane shapes it fits (a jet has no propeller). Undefined = all. */
  shapes?: readonly string[];
  colors: readonly PartColor[];
  /** Comes big and small. */
  sized?: boolean;
}

export const PAINT: Record<PartColor, string> = {
  red: '#e63946', blue: '#3a86ff', green: '#38b000', yellow: '#ffd60a', gold: '#ffc300', white: '#f8f9fa', black: '#2b2d42', pink: '#ff8fab', orange: '#fb8500', purple: '#7b2cbf',
};
export const COLOR_RU: Record<PartColor, string> = {
  red: 'красный', blue: 'синий', green: 'зелёный', yellow: 'жёлтый', gold: 'золотой', white: 'белый', black: 'чёрный', pink: 'розовый', orange: 'оранжевый', purple: 'фиолетовый',
};

export const PART_KINDS: readonly PartKind[] = [
  { id: 'wheels', en: 'Wheels!', ru: 'колёса', level: 1, plural: true, for: ['car'], colors: ['gold', 'red', 'blue', 'green'] },
  { id: 'lights', en: 'Lights!', ru: 'фары', level: 1, plural: true, for: ['car', 'plane'], colors: ['yellow', 'blue', 'green', 'pink'] },
  { id: 'flag', en: 'A flag!', ru: 'флажок', level: 1, plural: false, for: ['car', 'plane'], colors: ['red', 'blue', 'green', 'yellow'], sized: true },
  { id: 'stars', en: 'Stars!', ru: 'звёзды', level: 1, plural: true, for: ['car', 'plane'], colors: ['white', 'gold', 'pink', 'blue'] },
  { id: 'smoke', en: 'Smoke!', ru: 'дым', level: 1, plural: true, for: ['plane'], colors: ['red', 'blue', 'green', 'pink'], sized: true },
  { id: 'stripes', en: 'Stripes!', ru: 'полоски', level: 2, plural: true, for: ['car', 'plane'], colors: ['white', 'black', 'red', 'blue'] },
  { id: 'mirrors', en: 'Mirrors!', ru: 'зеркала', level: 2, plural: true, for: ['car'], colors: ['red', 'black', 'gold', 'blue'] },
  { id: 'tail', en: 'A tail!', ru: 'хвост', level: 2, plural: false, for: ['plane'], colors: ['red', 'yellow', 'blue', 'black'] },
  { id: 'spoiler', en: 'A spoiler!', ru: 'антикрыло', level: 3, plural: false, for: ['car'], colors: ['red', 'black', 'gold', 'white'], sized: true },
  { id: 'bumper', en: 'A bumper!', ru: 'бампер', level: 3, plural: false, for: ['car'], colors: ['gold', 'black', 'white', 'red'] },
  { id: 'propeller', en: 'A propeller!', ru: 'пропеллер', level: 3, plural: false, for: ['plane'], shapes: ['prop', 'biplane', 'sea', 'twin'], colors: ['red', 'yellow', 'orange', 'purple'] },
  { id: 'engines', en: 'Engines!', ru: 'моторы', level: 3, plural: true, for: ['plane'], shapes: ['twin', 'jet'], colors: ['blue', 'orange', 'purple', 'green'] },
];

export const SLOTS = 5;
export const kindById = (id: string) => PART_KINDS.find((k) => k.id === id);

/** One installed part: kind, colour and (for sized parts) size, e.g. "flag:red:big". */
export interface Part {
  kind: string;
  color: PartColor;
  size?: PartSize;
}
export const partKey = (p: Part) => [p.kind, p.color, p.size].filter(Boolean).join(':');
export function parsePart(s: string): Part | undefined {
  const [kind, color, size] = s.split(':');
  const k = kind ? kindById(kind) : undefined;
  if (!k || !k.colors.includes(color as PartColor)) return undefined;
  if (size && (!k.sized || (size !== 'big' && size !== 'small'))) return undefined;
  return { kind: k.id, color: color as PartColor, ...(size ? { size: size as PartSize } : {}) };
}

/** Kinds that fit this vehicle (a plane's shape matters). */
export function fitting(vehicle: KitVehicle, shape: string): PartKind[] {
  return PART_KINDS.filter((k) => k.for.includes(vehicle) && (!k.shapes || k.shapes.includes(shape)));
}

const rotate = <T>(a: readonly T[], n: number): T[] => (a.length ? a.map((_, i) => a[(i + n) % a.length]!) : []);

/**
 * The five parts of the vehicle number `index`, easy words first: two of the
 * first words (a different pair for neighbouring vehicles), the harder ones,
 * one hard word last. So two cars side by side never teach the same five words.
 */
export function kitPlan(vehicle: KitVehicle, shape: string, index: number): PartKind[] {
  const fit = fitting(vehicle, shape);
  const lv = (l: number) => fit.filter((k) => k.level === l);
  const l1 = rotate(lv(1), index);
  const l2 = rotate(lv(2), index);
  const l3 = rotate(lv(3), index);
  const plan = [l1[0], l1[1], l2[0], l2[1] ?? l1[2], l3[0] ?? l2[1] ?? l1[3]].filter((k): k is PartKind => !!k);
  // never the same kind twice; fill from what's left, easier first
  const out: PartKind[] = [];
  for (const k of [...plan, ...fit]) if (!out.includes(k) && out.length < SLOTS) out.push(k);
  return out;
}

/** What winning the next part takes, by slot. */
export type SlotNeed = { stars: 2 } | { stars: 3 } | { flawless: true };
export function slotNeed(slot: number): SlotNeed {
  if (slot <= 1) return { stars: 2 };
  if (slot <= 3) return { stars: 3 };
  return { flawless: true };
}
export function needText(n: SlotNeed, air: boolean): string {
  const what = air ? 'Нужен полёт' : 'Нужна гонка';
  return 'flawless' in n ? `${what} без ошибок` : `${what} на ${n.stars} звезды`;
}

export const installed = (p: Progress, id: CarId): Part[] => (p.kit[id] ?? []).map(parsePart).filter((x): x is Part => !!x);
/** Parts won but not put on yet. */
export const pending = (p: Progress, id: CarId) => Math.max(0, (p.kitWon[id] ?? 0) - (p.kit[id] ?? []).length);
/** Parts put on in this game: the more, the harder the mechanic's questions. */
export const totalInstalled = (p: Progress) => Object.values(p.kit).reduce((s, a) => s + a.length, 0);

/**
 * After a race with `id` on the own track or harder: maybe one more part.
 * Only one part waits at a time: put it on before the next one comes.
 */
export function earnPart(p: Progress, id: CarId, o: { stars: number; flawless: boolean; practice: boolean }): { progress: Progress; won: boolean; need?: SlotNeed } {
  const won = p.kitWon[id] ?? 0;
  if (won >= SLOTS) return { progress: p, won: false };
  const need = slotNeed(won);
  if (o.practice || pending(p, id) > 0) return { progress: p, won: false, need };
  const ok = 'flawless' in need ? o.flawless : o.stars >= need.stars;
  if (!ok) return { progress: p, won: false, need };
  return { progress: { ...p, kitWon: { ...p.kitWon, [id]: won + 1 } }, won: true, need: won + 1 < SLOTS ? slotNeed(won + 1) : undefined };
}

/** How hard the mechanic asks: 0 = name the part, then pick any colour; 1 = name, then hear the colour; 2 = name, then size and colour. */
export function tier(p: Progress): 0 | 1 | 2 {
  const n = totalInstalled(p);
  return n < 3 ? 0 : n < 10 ? 1 : 2;
}

export interface KitTask {
  kind: PartKind;
  /** Step 1: which part — the right kind and other kinds of this vehicle. */
  kinds: PartKind[];
  /** Step 2: the variants on the cards. */
  variants: Part[];
  /** Step 2 target; undefined = the child picks any variant (tier 0). */
  target?: Part;
}

/**
 * The task for the vehicle's next part. `heard` = how often each part word was
 * asked (the shared word log): the least heard parts come as the other cards,
 * so every part word turns up, not the same two.
 */
export function planTask(p: Progress, vehicle: KitVehicle, shape: string, index: number, id: CarId, rng: Rng, heard: Record<string, number> = {}): KitTask | undefined {
  const done = (p.kit[id] ?? []).length;
  const kind = kitPlan(vehicle, shape, index)[done];
  if (!kind || pending(p, id) <= 0) return undefined;
  const t = tier(p);
  const others = shuffle(rng, fitting(vehicle, shape).filter((k) => k.id !== kind.id)).sort((a, b) => (heard[wordId(a.id)] ?? 0) - (heard[wordId(b.id)] ?? 0));
  const kinds = shuffle(rng, [kind, ...others.slice(0, t === 2 ? 3 : 2)]);
  const colors = shuffle(rng, kind.colors);
  let variants: Part[];
  if (t === 2 && kind.sized) {
    const [a, b] = colors as [PartColor, PartColor];
    variants = shuffle(rng, [{ kind: kind.id, color: a, size: 'big' }, { kind: kind.id, color: a, size: 'small' }, { kind: kind.id, color: b, size: 'big' }, { kind: kind.id, color: b, size: 'small' }]);
  } else {
    variants = colors.slice(0, t === 2 ? 4 : 3).map((color) => ({ kind: kind.id, color, ...(kind.sized ? { size: 'big' as const } : {}) }));
  }
  return { kind, kinds, variants, target: t === 0 ? undefined : variants[Math.floor(rng() * variants.length)] };
}

/** Puts the part on: the next slot of the vehicle. */
export const install = (p: Progress, id: CarId, part: Part): Progress => ({ ...p, kit: { ...p.kit, [id]: [...(p.kit[id] ?? []), partKey(part)].slice(0, SLOTS) } });

// ---------- English ----------

/** Word-log id of a part name (the parents' word list shows it). */
export const wordId = (kind: string) => `kit.${kind}`;
/** English clip id of a whole part: "kit.flag.red.big". */
export const partLine = (p: Part) => `kit.${p.kind}.${p.color}${p.size ? `.${p.size}` : ''}`;

/** «Gold wheels!», «A big red flag!» */
export function partText(p: Part): string {
  const k = kindById(p.kind)!;
  const noun = k.en.replace(/^A /, '').replace(/!$/, '').toLowerCase();
  const words = [p.size, p.color, noun].filter(Boolean).join(' ');
  return k.plural ? `${words[0]!.toUpperCase()}${words.slice(1)}!` : `A ${words}!`;
}

/** Every variant a part can come in (sized parts: big and small; at tier < 2 they come big). */
export function allVariants(k: PartKind): Part[] {
  return k.colors.flatMap((color) => (k.sized ? (['big', 'small'] as const).map((size) => ({ kind: k.id, color, size })) : [{ kind: k.id, color }]));
}

export function kitEnglish(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of PART_KINDS) {
    out[wordId(k.id)] = k.en;
    for (const v of allVariants(k)) out[partLine(v)] = partText(v);
  }
  return out;
}

/** Russian labels of the part words, for the parents' word list. */
export const KIT_RU: Record<string, string> = Object.fromEntries(PART_KINDS.map((k) => [wordId(k.id), k.ru]));

// ---------- the save ----------

const KIT_ID = /^[a-z0-9-]{1,24}$/;
export function parseKit(raw: unknown, raw2: unknown): { kit: Record<CarId, string[]>; kitWon: Record<CarId, number> } {
  const kit: Record<CarId, string[]> = {};
  const kitWon: Record<CarId, number> = {};
  if (raw && typeof raw === 'object') {
    for (const [id, a] of Object.entries(raw)) {
      if (!KIT_ID.test(id) || !Array.isArray(a)) continue;
      const parts = a.filter((s): s is string => typeof s === 'string' && !!parsePart(s)).slice(0, SLOTS);
      if (parts.length) kit[id] = parts;
    }
  }
  if (raw2 && typeof raw2 === 'object') {
    for (const [id, n] of Object.entries(raw2)) if (KIT_ID.test(id) && Number.isInteger(n) && (n as number) > 0) kitWon[id] = Math.min(n as number, SLOTS);
  }
  // a part on the car was won, whatever the counter says
  for (const [id, a] of Object.entries(kit)) kitWon[id] = Math.max(kitWon[id] ?? 0, a.length);
  return { kit, kitWon };
}
