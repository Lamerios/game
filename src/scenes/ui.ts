import Phaser from 'phaser';

export const W = 1280;
export const H = 720;
export const FONT = 'Nunito, "Trebuchet MS", Arial, sans-serif';

export const COLORS = {
  sea: 0x1b4965,
  seaLight: 0x5fa8d3,
  sand: 0xe9c46a,
  wood: 0x8d5524,
  leaf: 0x2a9d8f,
  night: 0x0b2233,
  white: 0xffffff,
};

/** Big tap target, at least 64px (SDD section 6). Click or tap both work. */
export function button(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onClick: () => void,
  opts: { w?: number; h?: number; color?: number } = {},
) {
  const w = opts.w ?? 360;
  const h = Math.max(64, opts.h ?? 96);
  const bg = scene.add.graphics();
  const r = Math.min(24, h / 4, w / 4);
  bg.fillStyle(0x102a3b, 0.35).fillRoundedRect(-w / 2, -h / 2 + 5, w, h, r);
  bg.fillStyle(opts.color ?? COLORS.wood).fillRoundedRect(-w / 2, -h / 2, w, h, r);
  bg.fillStyle(0xffffff, 0.13).fillRoundedRect(-w / 2 + 6, -h / 2 + 6, w - 12, h / 3, r / 2);
  bg.lineStyle(4, 0x18364c).strokeRoundedRect(-w / 2, -h / 2, w, h, r);
  bg.lineStyle(2, 0xffe2a1, 0.8).strokeRoundedRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, Math.max(2, r - 4));
  const text = scene.add.text(0, 0, label, { fontFamily: FONT, fontSize: '40px', color: '#ffffff', fontStyle: 'bold', stroke: '#18364c', strokeThickness: 3 }).setOrigin(0.5);
  const c = scene.add.container(x, y, [bg, text]).setSize(w, h).setInteractive({ useHandCursor: true });
  // Back on a gamepad or TV remote presses this one.
  if (/^(Домой|Назад|Выход)$/.test(label.trim())) c.setData('padBack', true);
  c.on('pointerdown', () => c.setScale(0.96));
  c.on('pointerout', () => c.setScale(1));
  c.on('pointerup', () => {
    c.setScale(1);
    onClick();
  });
  return c;
}

/** Blocky placeholder art: a stack of square "blocks". Replaced by real tiles later. */
export function blocks(scene: Phaser.Scene, x: number, y: number, rows: string[], size = 16, palette: Record<string, number> = {}) {
  const g = scene.add.graphics({ x, y });
  rows.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      const color = palette[ch];
      if (color === undefined) return;
      g.fillStyle(color).fillRect(c * size, r * size, size, size);
      g.lineStyle(1, 0x000000, 0.15).strokeRect(c * size, r * size, size, size);
    }),
  );
  return g;
}

export const YACHT = ['....W....', '....WW...', '....WWW..', '....M....', 'BBBBBBBBB', '.BBBBBBB.'];
export const YACHT_PALETTE = { W: COLORS.white, M: COLORS.wood, B: 0xb5651d };

export function title(scene: Phaser.Scene, text: string, y = 80) {
  return scene.add.text(W / 2, y, text, { fontFamily: FONT, fontSize: '56px', color: '#ffffff', fontStyle: 'bold', stroke: '#18364c', strokeThickness: 6 }).setOrigin(0.5);
}
