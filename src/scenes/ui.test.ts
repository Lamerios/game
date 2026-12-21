import { describe, expect, it, vi } from 'vitest';
import type Phaser from 'phaser';
import { button } from './ui';

describe('shared button contract', () => {
  it('retains the rectangle and text as the first two children, allowing games to recolor them', () => {
    const rect = { setStrokeStyle: vi.fn().mockReturnThis(), setFillStyle: vi.fn().mockReturnThis() };
    const label = { width: 400, height: 50, setOrigin: vi.fn().mockReturnThis(), setFontSize: vi.fn().mockReturnThis() };
    const trim = { lineStyle: vi.fn().mockReturnThis(), strokeRoundedRect: vi.fn().mockReturnThis(), fillStyle: vi.fn().mockReturnThis(), fillRoundedRect: vi.fn().mockReturnThis() };
    const container = { setSize: vi.fn().mockReturnThis(), setInteractive: vi.fn().mockReturnThis(), on: vi.fn(), setData: vi.fn(), list: [rect, label, trim] };
    const scene = { add: { rectangle: vi.fn(() => rect), text: vi.fn(() => label), graphics: vi.fn(() => trim), container: vi.fn(() => container) } };
    const result = button(scene as unknown as Phaser.Scene, 0, 0, 'Домой', vi.fn());
    expect(scene.add.container).toHaveBeenCalledWith(0, 0, [rect, label, trim]);
    expect(label.setFontSize).toHaveBeenCalledWith(33);
    expect(container.setSize).toHaveBeenCalledWith(360, 96);
    expect(container.setInteractive).toHaveBeenCalledWith({ useHandCursor: true });
    expect(result.list[0]).toBe(rect);
    expect(result.list[1]).toBe(label);
    (result.list[0] as Phaser.GameObjects.Rectangle).setStrokeStyle(8, 0xffffff);
    (result.list[0] as Phaser.GameObjects.Rectangle).setFillStyle(0x2dc653);
    expect(rect.setStrokeStyle).toHaveBeenLastCalledWith(8, 0xffffff);
    expect(rect.setFillStyle).toHaveBeenCalledWith(0x2dc653);
  });
});
