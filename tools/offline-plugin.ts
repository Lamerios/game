import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

/** Files that are not part of the offline copy. */
const skip = (path: string) => path === 'sw.js' || path.endsWith('.map');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

/** Lists every file of the build with its content hash for the service worker. */
export function precacheList(outDir: string): [string, string][] {
  return walk(outDir)
    .map((p) => [relative(outDir, p).split(sep).join('/'), p] as const)
    .filter(([path]) => !skip(path))
    .map(([path, p]): [string, string] => [path, createHash('sha1').update(readFileSync(p)).digest('hex').slice(0, 12)])
    .sort((a, b) => a[0].localeCompare(b[0]));
}

/**
 * After the build: writes `sw.js`, the offline copy of the game (tools/sw-template.js),
 * with every file of the build and its content hash.
 */
export function offlinePlugin(build: string): Plugin {
  let outDir = 'dist';
  return {
    name: 'yunga-offline',
    apply: 'build',
    configResolved(c) {
      outDir = join(c.root, c.build.outDir);
    },
    closeBundle() {
      const files = precacheList(outDir);
      const template = readFileSync(new URL('./sw-template.js', import.meta.url), 'utf8');
      const sw = template.replace('__BUILD__', JSON.stringify(build)).replace('__FILES__', JSON.stringify(files));
      writeFileSync(join(outDir, 'sw.js'), sw);
    },
  };
}
