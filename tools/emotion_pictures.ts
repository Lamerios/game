/**
 * Renders the dictionary pictures of the feelings (public/snake/<emotion>.webp,
 * 192×192) from the crew portraits in src/art/emotions.ts, so the word picture
 * in Snake, the logbook and the parent statistics is the same face as the card
 * in «Настроение команды». Run after changing the art:
 *
 *   npx tsx tools/emotion_pictures.ts
 *
 * Needs Playwright with Chromium (preinstalled in the cloud session); the
 * browser draws the SVG on a canvas and encodes WebP itself.
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { EMOTIONS, PICTURE_CHAR, faceSvg } from '../src/art/emotions';

const require = createRequire(import.meta.url);
interface Page {
  evaluate<R, A>(fn: (arg: A) => Promise<R>, arg: A): Promise<R>;
}
// Not a project dependency: the cloud session has Playwright installed globally (NODE_PATH=$(npm root -g)).
const { chromium } = require('playwright') as { chromium: { launch(): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }> } };

const SIZE = 192;
const out = join(import.meta.dirname, '..', 'public', 'snake');

const browser = await chromium.launch();
const page = await browser.newPage();
for (const e of EMOTIONS) {
  const uri = `data:image/svg+xml;base64,${Buffer.from(faceSvg(PICTURE_CHAR[e], e)).toString('base64')}`;
  const data: string = await page.evaluate(
    async ([src, size]: readonly [string, number]) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d')!.drawImage(img, 0, 0, size, size);
      return c.toDataURL('image/webp', 0.9);
    },
    [uri, SIZE] as const,
  );
  writeFileSync(join(out, `${e}.webp`), Buffer.from(data.split(',')[1]!, 'base64'));
  console.log(e, PICTURE_CHAR[e]);
}
await browser.close();
