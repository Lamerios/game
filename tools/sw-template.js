/* Offline copy of the whole game (service worker). Generated at build time by
 * tools/offline-plugin.ts: BUILD and FILES below are filled in for every build.
 *
 * - Install: every file of the build goes into the cache `game-<build>`. Files that
 *   an older cache already holds with the same content hash are copied from it, so
 *   an update downloads only what changed. Progress is saved as it goes, so an
 *   interrupted download resumes on the next launch.
 * - The new version waits until the game asks for it (at the next launch, or from
 *   the main menu): nothing reloads in the middle of a game.
 * - Fetch: files of the game come from the cache first; anything else (the sync
 *   server) goes to the network as usual.
 */
const BUILD = __BUILD__;
const FILES = __FILES__; // [path, hash][]
const PREFIX = 'game-';
const CACHE = PREFIX + BUILD;
const REVS = '__revs';
const PARALLEL = 6;

const scope = self.registration.scope;
const abs = (path) => new URL(path, scope).href;
const progress = { done: 0, total: FILES.length, failed: 0 };

async function readRevs(cache) {
  const r = await cache.match(abs(REVS));
  try {
    return r ? await r.json() : {};
  } catch {
    return {};
  }
}

async function precache() {
  const cache = await caches.open(CACHE);
  const have = await readRevs(cache);
  // Same file, same hash in an older version: copy instead of downloading.
  const older = [];
  for (const name of await caches.keys()) {
    if (name === CACHE || !name.startsWith(PREFIX)) continue;
    const c = await caches.open(name);
    older.push([c, await readRevs(c)]);
  }
  const todo = [];
  for (const [path, rev] of FILES) {
    if (have[path] === rev && (await cache.match(abs(path)))) progress.done++;
    else todo.push([path, rev]);
  }
  let saved = 0;
  const save = () => cache.put(abs(REVS), new Response(JSON.stringify(have), { headers: { 'Content-Type': 'application/json' } }));
  const one = async ([path, rev]) => {
    let res;
    for (const [c, revs] of older) {
      if (revs[path] !== rev) continue;
      res = await c.match(abs(path));
      if (res) break;
    }
    if (!res) {
      res = await fetch(abs(path), { cache: 'reload' });
      if (!res.ok) throw new Error(`${path}: ${res.status}`);
    }
    await cache.put(abs(path), res);
    have[path] = rev;
    progress.done++;
    if (++saved % 50 === 0) await save();
  };
  let next = 0;
  let error;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (next < todo.length && !error) {
        const item = todo[next++];
        try {
          await one(item);
        } catch (e) {
          progress.failed++;
          error = e;
        }
      }
    }),
  );
  await save();
  if (error) throw error;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      await precache();
      // The very first install takes over at once, so the game works offline right away.
      if (!self.registration.active) await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  const msg = event.data || {};
  if (msg.type === 'apply') self.skipWaiting();
  if (msg.type === 'status') event.ports[0]?.postMessage({ build: BUILD, ...progress });
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !req.url.startsWith(scope)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      let hit = await cache.match(req, { ignoreSearch: true });
      if (!hit && req.mode === 'navigate') hit = await cache.match(abs('index.html'));
      if (hit) return hit;
      return fetch(req);
    })(),
  );
});
