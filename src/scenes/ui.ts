import type Phaser from 'phaser';

/** Activate only a completed tap on the same target. A swipe or release over
 * another button must never start a task. Keep the hit area stationary. */
export function onTap(target: Phaser.GameObjects.GameObject, action: () => void) {
  let start: { id: number; x: number; y: number } | undefined;
  target.on('pointerdown', (p: Phaser.Input.Pointer) => {
    if (p) start = { id: p.id, x: p.x, y: p.y };
  });
  target.on('pointerout', () => { start = undefined; });
  target.on('pointerup', (p?: Phaser.Input.Pointer) => {
    const down = start;
    start = undefined;
    // Programmatic activation is used by the accessibility/test harness.
    if (!p || (down && down.id === p.id && Math.hypot(p.x - down.x, p.y - down.y) <= 24 && p.getDistance() <= 24)) action();
  });
}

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
  // The first child is part of the shared button contract: games recolor its fill/stroke.
  const bg = scene.add.rectangle(0, 0, w, h, opts.color ?? COLORS.wood).setStrokeStyle(6, 0x18364c);
  const text = scene.add.text(0, 0, label, { fontFamily: FONT, fontSize: '40px', color: '#ffffff', fontStyle: 'bold', stroke: '#18364c', strokeThickness: 3 }).setOrigin(0.5);
  // Keep child 0 (colour) and child 1 (label) stable for existing games.
  const trim = scene.add.graphics();
  const radius = Math.min(14, h / 5);
  trim.lineStyle(2, 0xffd98b, 0.85).strokeRoundedRect(-w / 2 + 7, -h / 2 + 7, w - 14, h - 14, radius);
  trim.fillStyle(0xffffff, 0.15).fillRoundedRect(-w / 2 + 11, -h / 2 + 11, w - 22, Math.min(12, h / 6), 5);
  if (text.width > w - 28 || text.height > h - 24) {
    text.setFontSize(Math.max(18, Math.floor(40 * Math.min((w - 28) / text.width, (h - 24) / text.height))));
  }
  const c = scene.add.container(x, y, [bg, text, trim]).setSize(w, h).setInteractive({ useHandCursor: true });
  // Back on a gamepad or TV remote presses this one.
  if (/^(Домой|Назад|Выход)$/.test(label.trim())) c.setData('padBack', true);
  onTap(c, onClick);
  return c;
}

/** Show visible progress while a scene's first-visit assets are still loading. */
export function loadingHint(scene: Phaser.Scene, title: string) {
  const msg = scene.add.text(W / 2, H / 2, title + '…', {
    fontFamily: FONT, fontSize: '38px', color: '#ffffff', align: 'center',
  }).setOrigin(0.5).setDepth(10000);
  const update = (value: number) => msg.setText(title + '…  ' + Math.round(value * 100) + '%');
  const cleanup = () => {
    scene.load.off('progress', update);
    scene.load.off('complete', cleanup);
    scene.events.off('create', cleanup);
    scene.events.off('shutdown', cleanup);
    msg.destroy();
  };
  scene.load.on('progress', update);
  scene.load.once('complete', cleanup);
  scene.events.once('create', cleanup);
  scene.events.once('shutdown', cleanup);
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
