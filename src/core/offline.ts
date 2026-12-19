/**
 * Offline play and easy updates (docs/offline.md).
 *
 * A service worker (tools/sw-template.js, filled in at build time by
 * tools/offline-plugin.ts) keeps the whole game, voice-over included, on the
 * device, so after one visit with the network it opens without internet; on a
 * phone it can be added to the home screen and starts like an app.
 *
 * A new version is downloaded in the background and switched on only at a safe
 * moment: at the next launch, in the main menu after a long break, or by the
 * parent's button. Nothing reloads in the middle of a game.
 */

export const BUILD: string = import.meta.env.VITE_BUILD ?? 'dev';

/** A break this long, back in the main menu, is a safe moment to switch to the new version. */
const AWAY_MS = 10 * 60_000;

export interface OfflineStatus {
  supported: boolean;
  build: string;
  /** The whole game is saved on this device (a worker is active only after it saved every file). */
  ready: boolean;
  /** A version being downloaded right now: files done of total. */
  downloading?: { done: number; total: number };
  /** A newer version is downloaded and will switch on at the next launch. */
  updateReady?: string;
  /** The browser promised not to clear the game when space runs low. */
  persisted?: boolean;
}

const supported = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

/** Called once at startup. May reload the page into a version downloaded last time. */
export function startOffline(opts: { canReloadNow: () => boolean }): void {
  if (import.meta.env.DEV || !supported()) return;
  void start(opts.canReloadNow);
}

async function start(canReloadNow: () => boolean) {
  // Ask the browser not to clear the game and its progress when the phone runs low on space.
  void navigator.storage?.persist?.().catch(() => false);
  let reg: ServiceWorkerRegistration;
  try {
    reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
  } catch {
    return;
  }
  // A version downloaded during the last session: switch to it before the child starts playing.
  if (reg.waiting && navigator.serviceWorker.controller) return apply(reg.waiting);

  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      return;
    }
    const away = hiddenAt && Date.now() - hiddenAt >= AWAY_MS;
    if (reg.waiting && navigator.serviceWorker.controller && away && canReloadNow()) apply(reg.waiting);
    // An installed app can stay open for days: look for a new version on every return.
    else if (away) void reg.update().catch(() => undefined);
  });
}

function apply(worker: ServiceWorker) {
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  worker.postMessage({ type: 'apply' });
}

interface WorkerStatus {
  build: string;
  done: number;
  total: number;
}

function ask(worker: ServiceWorker): Promise<WorkerStatus | undefined> {
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    const t = setTimeout(() => resolve(undefined), 1500);
    ch.port1.onmessage = (e) => {
      clearTimeout(t);
      resolve(e.data as WorkerStatus);
    };
    worker.postMessage({ type: 'status' }, [ch.port2]);
  });
}

const registration = () => (supported() ? navigator.serviceWorker.getRegistration().catch(() => undefined) : Promise.resolve(undefined));

/** For the parent panel. */
export async function offlineStatus(): Promise<OfflineStatus> {
  if (!supported()) return { supported: false, ready: false, build: BUILD };
  const reg = await registration();
  const persisted = await navigator.storage?.persisted?.().catch(() => undefined);
  const loading = reg?.installing ? await ask(reg.installing) : undefined;
  const waiting = reg?.waiting ? await ask(reg.waiting) : undefined;
  return {
    supported: true,
    ready: !!reg?.active,
    build: BUILD,
    downloading: loading && { done: Math.min(loading.done, loading.total), total: loading.total },
    updateReady: waiting && waiting.build !== BUILD ? waiting.build : undefined,
    persisted,
  };
}

/** Parent's button: switch to the downloaded version now (reloads the game). */
export async function applyUpdateNow(): Promise<boolean> {
  const reg = await registration();
  if (!reg?.waiting) return false;
  apply(reg.waiting);
  return true;
}

/** Parent's button: look for a newer version now. */
export async function checkForUpdate(): Promise<void> {
  const reg = await registration();
  await reg?.update().catch(() => undefined);
}
