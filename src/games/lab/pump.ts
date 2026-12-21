/** Water volume in one stroke; ideal pump, no compressibility.
 * The inlet check valve lets water enter from the tank; the outlet check valve
 * lets water leave the pump towards the dock. A disconnected pipe drains to spill.
 */
export type PumpPart = 'inlet' | 'outlet' | 'pipe';
export interface PumpAssembly { inlet: boolean; outlet: boolean; pipe: boolean }
export interface PumpWater { tank: number; dock: number; spill: number }
export const pumpChallenges: readonly PumpAssembly[] = [
  { inlet: true, outlet: false, pipe: true },
  { inlet: false, outlet: true, pipe: true },
  { inlet: true, outlet: true, pipe: false },
  { inlet: false, outlet: false, pipe: false },
];
export const initialWater = (): PumpWater => ({ tank: 6, dock: 0, spill: 0 });
export function pumpStroke(a: PumpAssembly,w: PumpWater): PumpWater {
  if (!a.inlet || !a.outlet || w.tank === 0) return {...w};
  return { tank:w.tank-1, dock:w.dock+Number(a.pipe), spill:w.spill+Number(!a.pipe) };
}
export function pumpFeedback(a: PumpAssembly) {
  return !a.inlet ? 'inlet' : !a.outlet ? 'outlet' : !a.pipe ? 'leak' : 'flow';
}
export const PUMP_GOAL=3;
