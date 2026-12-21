import { expect,it } from 'vitest';
import { areas, lift, loads, tilt, weights } from '../src/games/lab/model';
it('has one working setup for each dock and balance task',()=>{
  loads.forEach((_,i)=>expect(areas.filter(a=>lift(i,a).result==='up')).toEqual([areas[i]]));
  expect(lift(0,4).result).toBe('short');
  expect(lift(2,1).result).toBe('weak');
  weights.forEach((_,i)=>expect([1,2,3].filter(d=>tilt(i,d)==='even')).toHaveLength(1));
  expect(tilt(0,1)).toBe('left');
  expect(tilt(0,3)).toBe('right');
});