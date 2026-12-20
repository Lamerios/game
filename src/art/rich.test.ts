import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import type Phaser from 'phaser';
import { activateRichArt, menuIcon, preloadRichArt, RICH_EXTRA, RICH_REPLACEMENTS } from './rich';
import { GAMES } from '../games/registry';

describe('rich art', () => {
  it('has an offline WebP for every registered texture and icon', () => {
    expect(GAMES.every(g => RICH_EXTRA['art-icon-' + g.id])).toBe(true);
    for (const file of Object.values({...RICH_REPLACEMENTS, ...RICH_EXTRA})) {
      const path = 'public/art/rich/' + file;
      expect(existsSync(path), path).toBe(true);
      const buf = readFileSync(path);
      expect(buf.subarray(0, 4).toString()).toBe('RIFF');
      expect(buf.subarray(8, 12).toString()).toBe('WEBP');
    }
  });
  it('uses a fallback if a replacement failed and promotes only successful loads', () => {
    const textures = new Set(['char-rumb', 'char-kettle', 'rich-char-rumb', 'art-icon-race']);
    const loaded: string[] = [];
    const fake = {
      textures: {
        exists: (key: string) => textures.has(key),
        remove: (key: string) => textures.delete(key),
        renameTexture: (from: string, to: string) => { textures.delete(from); textures.add(to); },
      },
      load: { image: (key: string) => loaded.push(key) },
    } as unknown as Phaser.Scene;
    preloadRichArt(fake);
    expect(loaded).not.toContain('rich-char-rumb');
    expect(loaded).toContain('rich-char-kettle');
    activateRichArt(fake);
    expect(textures.has('char-rumb')).toBe(true);
    expect(textures.has('rich-char-rumb')).toBe(false);
    expect(textures.has('char-kettle')).toBe(true);
    expect(menuIcon(fake, 'race', 'old-race')).toBe('art-icon-race');
    expect(menuIcon(fake, 'voyage', 'yacht-side')).toBe('yacht-side');
  });
});
