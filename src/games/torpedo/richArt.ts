import type Phaser from 'phaser';

/** Keep the original sprite dimensions, sail target and launch coordinates. */
export function installTorpedoArt(scene: Phaser.Scene, colors: readonly {id: string; paint: string}[]) {
  const tx = scene.textures;
  const replace = (key: string, w: number, h: number, render: (ctx: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    render(ctx);
    const tmp = 'painted-' + key;
    if (!tx.addCanvas(tmp, canvas)) return;
    if (tx.exists(key)) tx.remove(key);
    tx.renameTexture(tmp, key);
  };
  if (tx.exists('marine-shot')) replace('tp-torpedo', 56, 170, ctx => ctx.drawImage(tx.get('marine-shot').getSourceImage() as HTMLCanvasElement, 0, 0, 56, 170));
  if (tx.exists('marine-cloud')) replace('tp-cloud', 240, 140, ctx => ctx.drawImage(tx.get('marine-cloud').getSourceImage() as HTMLCanvasElement, 0, 0, 240, 140));
  if (tx.exists('illustration-sub-deck')) replace('tp-sub', 1280, 200, ctx => ctx.drawImage(tx.get('illustration-sub-deck').getSourceImage() as HTMLImageElement, 0, 0, 1280, 200));
  if (!tx.exists('marine-ship') || scene.registry.get('painted-torpedo-fleet')) return;
  for (const {id, paint} of colors) {
    replace('tp-boat-' + id, 300, 260, ctx => {
      ctx.drawImage(tx.get('marine-ship').getSourceImage() as HTMLCanvasElement, 4, 4, 292, 210);
      const pixels = ctx.getImageData(0, 0, 300, 260);
      const a = pixels.data;
      const n = parseInt(paint.slice(1), 16);
      const rgb = [n >> 16 & 255, n >> 8 & 255, n & 255];
      for (let i = 0; i < a.length; i += 4) {
        const r = a[i]!, g = a[i+1]!, b = a[i+2]!;
        // Recolour the painted red hull, preserve the brass and wooden deck.
        if (a[i+3]! > 0 && r > g * 1.65 && r > b * 1.5 && g < 115) {
          const light = Math.min(1.25, 0.35 + r / 235);
          for (let ch = 0; ch < 3; ch++) a[i+ch] = Math.round(rgb[ch]! * light);
        }
      }
      ctx.putImageData(pixels, 0, 0);
      // Large solid colour ring remains readable on small boats and for white/black.
      ctx.beginPath(); ctx.arc(150, 98, 46, 0, Math.PI * 2);
      ctx.fillStyle = '#fffdf5'; ctx.fill();
      ctx.strokeStyle = paint; ctx.lineWidth = 9; ctx.stroke();
      ctx.strokeStyle = '#26374a'; ctx.lineWidth = 2; ctx.stroke();
    });
  }
  scene.registry.set('painted-torpedo-fleet', true);
}
