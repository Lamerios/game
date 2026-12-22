import { expect,it } from 'vitest';
import { wheelResult,missions } from '../src/games/lab/wheelModel';
it('all wheel missions have a solution and meaningful failures',()=>{
  for(let l=0;l<missions.length;l++){
    const all=[0,1,2].flatMap(s=>[1,2,3].flatMap(t=>[true,false].map(c=>wheelResult(l,s,t,c))));
    expect(all.some(r=>r.success)).toBe(true);
    expect(all.some(r=>!r.success)).toBe(true);
  }
  expect(wheelResult(0,0,1,true).distance).toBeLessThan(wheelResult(0,2,1,true).distance);
  expect(wheelResult(2,1,2,false).shaken).toBe(true);
  expect(wheelResult(3,2,1,true).blocked).toBe(true);
  expect(wheelResult(3,0,3,true).success).toBe(true);
});