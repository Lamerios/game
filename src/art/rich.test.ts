import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RICH_REPLACEMENTS, RICH_EXTRA } from './rich';
import { artSources } from './load';

describe('raster art integration', () => {
  it('ships every referenced graphic and keeps a matching original fallback', () => {
    const old = artSources();
    for (const [key, file] of Object.entries(RICH_REPLACEMENTS)) {
      expect(old[key], key).toBeTruthy();
      expect(existsSync('public/art/rich/' + file), file).toBe(true);
    }
    for (const file of Object.values(RICH_EXTRA)) {
      expect(existsSync('public/art/rich/' + file), file).toBe(true);
    }
  });
  it('covers all five robot assembly stages and both side-view ships', () => {
    for (let n = 0; n <= 4; n++) expect(RICH_REPLACEMENTS['strelka-' + n]).toBeTruthy();
    expect(RICH_REPLACEMENTS['yacht-side']).toBeTruthy();
    expect(RICH_REPLACEMENTS['blot-ship']).toBeTruthy();
  });
});
