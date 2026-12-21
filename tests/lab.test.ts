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
import { makePuzzle } from '../src/games/race/mechanic';
it('offers all four liquid demonstrations without random omissions',()=>{
  for(const mode of ['conserve','vessels','oil','holes'] as const){
    const p=makePuzzle('liquid',3,Math.random,mode);
    expect(p.setup).toEqual({kind:'liquid',mode});
    expect(p.why).toContain(mode);
  }
});

import { initialWater, pumpChallenges, pumpStroke, pumpFeedback, PUMP_GOAL } from '../src/games/lab/pump';
it('conserves water, rejects reversed valves and permits pumping only on a connected route',()=>{
  for(const inlet of [true,false])for(const outlet of [true,false])for(const pipe of [true,false]){
    let water=initialWater();
    for(let i=0;i<9;i++){
      water=pumpStroke({inlet,outlet,pipe},water);
      expect(water.tank+water.dock+water.spill).toBe(6);
      expect(water.tank).toBeGreaterThanOrEqual(0);
    }
    expect(water.dock).toBe(inlet&&outlet&&pipe?6:0);
    expect(water.spill).toBe(inlet&&outlet&&!pipe?6:0);
  }
  for(const challenge of pumpChallenges){
    expect(pumpFeedback(challenge)).not.toBe('flow');
    let water=initialWater();
    for(let i=0;i<PUMP_GOAL;i++)water=pumpStroke({inlet:true,outlet:true,pipe:true},water);
    expect(water.dock).toBe(PUMP_GOAL);
  }
});
