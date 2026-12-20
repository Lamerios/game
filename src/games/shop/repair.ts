import { analytics } from '../../core/analytics';
import { dayKey } from '../../core/daily';
import { ledgerFromEvents, loadShop, mergeLedger, sameShop, saveShop } from '../../core/shop';

/**
 * Brings the shop save up to the joined event log of all devices (see
 * ShopLedger in core/shop): purchases made on another device come back even
 * if that device's save was replaced by an older one. Called at boot, after a
 * sync that brought events or a shop save, and when the shop opens.
 * Writes only when something changed, so an unchanged save keeps its old stamp.
 */
export async function repairShop(): Promise<boolean> {
  try {
    const events = await analytics.all();
    const save = loadShop();
    const fixed = mergeLedger(save, ledgerFromEvents(events, dayKey));
    if (sameShop(save, fixed)) return false;
    saveShop(fixed);
    analytics.log('shop', 'save.repaired', { spent: fixed.spent, owned: fixed.owned.length, from: save.spent });
    return true;
  } catch {
    return false;
  }
}
