import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

describe('menu localisation', () => {
  it('preserves Russian labels and Unicode icons in the menu source', () => {
    const source = readFileSync('src/scenes/MenuScene.ts', 'utf8');
    expect(source).not.toContain('\uFFFD');
    for (const label of [
      'Капитан ', 'Играть!', 'Для родителей', '🏆 Кубок недели!', '🏆 Неделя:',
      'Пора отдохнуть, капитан!', 'Сундук и отдых', 'Ещё одну игру',
      'Отдыхаем. Кораблю тоже нужен отдых!', 'Снова в море через ',
      '🐷 Лавка · ещё', '🐷 Лавка · хватает!', '🛒 Лавка', '🛏 Моя каюта', 'Новое!',
    ]) expect(source).toContain(label);
  });
});
