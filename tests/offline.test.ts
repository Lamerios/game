import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { precacheList } from '../tools/offline-plugin';

describe('offline copy (service worker file list)', () => {
  const make = (mp3: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'offline-'));
    mkdirSync(join(dir, 'audio'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'index.html'), '<html>');
    writeFileSync(join(dir, 'audio', 'a.mp3'), mp3);
    writeFileSync(join(dir, 'assets', 'index.js'), 'x');
    writeFileSync(join(dir, 'assets', 'index.js.map'), '{}');
    writeFileSync(join(dir, 'sw.js'), '//');
    return precacheList(dir);
  };

  it('lists every file of the build with forward slashes, except the worker and source maps', () => {
    expect(make('1').map(([p]) => p)).toEqual(['assets/index.js', 'audio/a.mp3', 'index.html']);
  });

  it('changes the hash only of a changed file, so an update downloads just that file', () => {
    const a = Object.fromEntries(make('1'));
    const b = Object.fromEntries(make('2'));
    expect(a['index.html']).toBe(b['index.html']);
    expect(a['audio/a.mp3']).not.toBe(b['audio/a.mp3']);
  });
});
