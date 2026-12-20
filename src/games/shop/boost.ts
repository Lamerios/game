import { analytics, track, type GameEvent } from '../../core/analytics';
import { addBonus, boostOf, BOOST_RUNS, loadShop, saveShop } from '../../core/shop';

/**
 * Bonus stars from improved cabin things. When the child starts a game from a
 * thing of level 2 or 3, every finished game (up to BOOST_RUNS) adds +1 or +2
 * stars to the shop's bonus right away, so the stars are kept even if the app
 * is closed. Back in the cabin, collectBoost() tells how many came.
 */
interface Pending {
  game: string;
  item: string;
  per: number;
  left: number;
  got: number;
}

let pending: Pending | undefined;
let listening = false;

function onEvent(e: GameEvent) {
  const p = pending;
  if (!p || p.left <= 0 || e.game !== p.game || e.type !== 'run.end' || e.data?.completed === false) return;
  p.left--;
  p.got += p.per;
  saveShop(addBonus(loadShop(), p.per));
  // In the log too, so the bonus survives sync (games/shop/repair).
  track('shop', 'shop.bonus', { n: p.per, item: p.item });
}

/** A game starts from a cabin thing at `level`. */
export function armBoost(game: string, item: string, level: number) {
  if (!listening) {
    listening = true;
    analytics.onEvent(onEvent);
  }
  const per = boostOf(level);
  pending = per > 0 ? { game, item, per, left: BOOST_RUNS, got: 0 } : undefined;
}

/** Ends the boost; what it brought, if anything. */
export function collectBoost(): { item: string; got: number } | undefined {
  const p = pending;
  pending = undefined;
  return p && p.got > 0 ? { item: p.item, got: p.got } : undefined;
}
