/** Side-view rolling, in model units. No slip on the level track. */
export const radii = [16, 24, 32] as const;
export const missions = [
  {goal:300, ceiling:0, smooth:false, title:'Довези груз до зелёной зоны'},
  {goal:400, ceiling:0, smooth:false, title:'Доставь груз дальше'},
  {goal:300, ceiling:0, smooth:true, title:'Довези хрупкий груз без тряски'},
  {goal:300, ceiling:77, smooth:false, title:'Проедь под низким мостом до зелёной зоны'},
] as const;
export function wheelResult(level:number,size:number,turns:number,centered:boolean) {
  const mission=missions[level%missions.length]!, radius=radii[size]!;
  const distance=2*Math.PI*radius*turns;
  const height=2*radius+36+(centered?0:radius*.25);
  const blocked=mission.ceiling>0 && height>mission.ceiling;
  const shaken=mission.smooth&&!centered;
  const success=!blocked&&!shaken&&Math.abs(distance-mission.goal)<=24;
  return {distance,height,blocked,shaken,success,radius,mission};
}
