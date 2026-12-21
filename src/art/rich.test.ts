import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import type Phaser from 'phaser';
import { activateRichArt, menuIcon, preloadRichArt, RICH_EXTRA, RICH_REPLACEMENTS } from './rich';
import { PLATES, SHEETS, VOYAGE } from './sheets';
import { artSources } from './load';
import { FACE_CHARS, EMOTIONS, faceSvg } from './emotions';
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

describe('illustrated scenes', () => {
  it('covers all shared sprites including all gameplay variants', () => {
    const sources = Object.keys(artSources()).sort();
    const covered = [...Object.keys(RICH_REPLACEMENTS), ...VOYAGE.filter(key => !key.startsWith('art-') && !key.startsWith('cabin-'))];
    expect(covered.sort()).toEqual(sources);
    for (const key of [...Object.keys(SHEETS), ...PLATES]) {
      const bytes = readFileSync('public/art/rich/' + key + '.webp');
      expect(bytes.toString('ascii', 8, 12)).toBe('WEBP');
      expect(bytes.readUInt32LE(4) + 8).toBe(bytes.length);
    }
    for (const {keys, cols, rows} of Object.values(SHEETS)) {
      expect(new Set(keys).size).toBe(keys.length);
      expect(keys.length).toBeLessThanOrEqual(cols * rows);
    }
  });
  it('retains different expressions and the vector fallback for every crew member', () => {
    for (const c of FACE_CHARS) {
      const faces = [faceSvg(c, 'calm', 'data:image/webp;base64,AA=='), ...EMOTIONS.map(e => faceSvg(c, e, 'data:image/webp;base64,AA=='))];
      expect(new Set(faces).size).toBe(17);
      expect(faces.every(f => f.includes('<image ') && !f.includes('NaN'))).toBe(true);
      expect(faceSvg(c, 'calm')).not.toContain('<image ');
    }
  });
});
