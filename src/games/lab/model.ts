import { seesawSide } from '../race/mechanic';

// Force is in units of one crate's weight. Areas are multiples of the input area.
export const loads = [
  { weight: 1, height: 80 }, { weight: 2, height: 40 }, { weight: 4, height: 20 },
];
export const areas = [1, 2, 4];
export function lift(i: number, area: number) {
  const { weight, height } = loads[i]!;
  const travel = 1.25 * area > weight ? 100 / area : 0;
  return { travel, result: travel === 0 ? 'weak' : travel < height ? 'short' : 'up' };
}
export const weights = [
  { w: 2, d: 1 }, { w: 1, d: 3 }, { w: 1, d: 1 }, { w: 3, d: 1 }, { w: 1, d: 2 },
];
export const tilt = (i: number, position: number) => seesawSide(weights[i]!, { w: 1, d: position });
