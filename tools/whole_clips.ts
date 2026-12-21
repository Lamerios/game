import { phrase, type Params, type PhraseId } from '../src/core/phrases';

/** Bounded whole-utterance catalogue. All other dynamic lines retain their segment fallback. */
export function allWholeClips(): Map<string, string> {
  const clips = new Map<string, string>();
  const add = (id: PhraseId, params: Params) => {
    const whole = phrase(id, params).whole;
    if (whole) clips.set(whole.id, whole.say);
  };
  for (let n = 1; n <= 20; n++) {
    for (const id of ['hold.load', 'hold.unload', 'hold.solution', 'barrels.intro', 'barrels.next', 'puzzle.answer'] as const) add(id, { n });
  }
  for (let n = 1; n <= 8; n++) {
    add('course.limit', { n }); add('course.toolong', { n });
    if (n >= 2) add(n <= 4 ? 'course.repeat.few' : 'course.repeat.many', { n });
  }
  for (let a = 3; a <= 12; a++) for (let b = a + 2; b <= 20; b++) {
    add('hold.missing', { a, b });
    add('hold.hint.more', { a, b });
  }
  for (let a = 2; a <= 18; a++) for (let b = a + 1; b <= 20; b++) add('puzzle.scales', { a, b });
  for (let p = 2; p <= 3; p++) for (let n = 2; n <= 4; n++) add('puzzle.trade', { p, n });
  for (let h = 2; h <= 6; h++) {
    add('puzzle.octo1', { e: 8, h }); add('puzzle.octo2', { e: 8, h });
  }
  for (const crew of [2, 3]) for (let each = 2; each <= 5; each++) {
    const c = crew * each;
    add(crew === 2 ? 'puzzle.share.2' : 'puzzle.share.3', { c, w: c % 10 >= 2 && c % 10 <= 4 && !(c % 100 >= 12 && c % 100 <= 14) ? 'монеты' : 'монет' });
  }
  for (let n = 1; n <= 20; n++) {
    add('walrus.shop.price', { n }); add('walrus.shop.change', { n });
    add('walrus.shop.short', { n });
  }
  return clips;
}
