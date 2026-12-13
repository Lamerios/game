import { analytics } from '../../core/analytics';
import { historyFromEvents, parseProgress, repairProgress } from './logic';

const STORE_KEY = 'race-progress';

/**
 * Brings a lost or replaced race save back from the event log (once per launch,
 * after sync). In the 2026-12 export the save had no stars and no cars after 43
 * finished races; the log still had every one of them.
 */
export async function repairRaceSave(): Promise<boolean> {
  try {
    const events = await analytics.all();
    const raw = localStorage.getItem(STORE_KEY);
    const p = parseProgress(raw ? (JSON.parse(raw) as unknown) : null);
    const fixed = repairProgress(p, historyFromEvents(events));
    if (!fixed) return false;
    localStorage.setItem(STORE_KEY, JSON.stringify(fixed));
    analytics.log('race', 'save.repaired', { runs: fixed.runs, stars: fixed.stars.join(','), cars: fixed.cars.length });
    return true;
  } catch {
    return false;
  }
}
