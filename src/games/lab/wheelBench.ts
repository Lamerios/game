import type Phaser from 'phaser';
import { button, FONT } from '../../scenes/ui';
import { wheelResult, missions } from './wheelModel';

type Context={scene:Phaser.Scene;level:number;alive:()=>boolean;caption:(s:string)=>void;
  explain:(kind:'distance'|'axle'|'bridge')=>void;answer:(correct:boolean,chosen:string)=>void;finish:()=>void};
export function wheelBench(c:Context) {
  const {scene,level}=c, mission=missions[level%missions.length]!;
  const label=(x:number,y:number,s:string,size=26)=>scene.add.text(x,y,s,{fontFamily:FONT,fontSize:size+'px',fontStyle:'bold',color:'#fff9e5',stroke:'#14354a',strokeThickness:3,align:'center'}).setOrigin(.5);
  scene.add.rectangle(735,334,1020,348,0x12374c,.94).setStrokeStyle(4,0xe6b871);
  const left=340,ground=448,scale=1.12,bridge=left+155;
  label(735,181,mission.title,29);
  const g=scene.add.graphics();
  const cargo=scene.add.image(0,0,'crate').setDisplaySize(39,36*scale);
  const count=label(735,490,'',25);
  let size=1,turns=1,centered=level%4!==2,busy=false;
  const buttons:Phaser.GameObjects.Container[]=[];
  const groups:Phaser.GameObjects.Container[][]=[];
  const draw=(t:number)=>{
    const r=wheelResult(level,size,turns,centered), radius=r.radius*scale;
    const travel=(r.blocked?Math.min(r.distance,65):r.distance)*scale*t;
    const x=left+travel, angle=travel/radius, bounce=centered?0:Math.sin(angle)*radius*.25;
    const axleY=ground-radius+bounce;
    const axleOffset=centered?0:Math.cos(angle)*radius*.25;
    g.clear();
    g.fillStyle(0x27485c).fillRoundedRect(245,ground,980,20,7);
    const target=left+mission.goal*scale;
    g.fillStyle(0x36bf83,.7).fillRect(target-24*scale,ground-8,48*scale,28);
    g.lineStyle(3,0x9cf6b4).lineBetween(target,ground-126,target,ground-9);
    g.fillStyle(0x9cf6b4).fillTriangle(target,ground-125,target+44,ground-111,target,ground-97);
    // Track unit markers show distance independently of wheel size.
    for(let d=100;d<=600;d+=100) {
      const xx=left+d*scale;
      g.lineStyle(2,0xddbd86,.65).lineBetween(xx,ground,xx,ground+10);
    }
    if(mission.ceiling) {
      const y=ground-mission.ceiling*scale;
      g.fillStyle(0xd99b54).fillRoundedRect(bridge-17,y-18,140,18,5).fillRect(bridge+109,y,14,ground-y);
      g.lineStyle(3,0xffdca0).lineBetween(bridge-17,y,bridge+123,y);
    }
    // Cargo deck is attached to the moving axle, not to the geometric wheel centre.
    const deckY=axleY-radius;
    g.fillStyle(0x8c5128).fillRoundedRect(x-78,deckY-4,156,18,6);
    g.lineStyle(3,0xf7c475).strokeRoundedRect(x-78,deckY-4,156,18,6);
    cargo.setPosition(x,deckY-18*scale);
    for(const dx of [-58,58]){
      const wx=x+dx-axleOffset,wy=ground-radius;
      g.fillStyle(0x172632).fillCircle(wx,wy,radius);
      g.lineStyle(4,0xd9ad64).strokeCircle(wx,wy,radius-4);
      for(let a=0;a<6;a++){
        const ang=angle+a*Math.PI/3;
        g.lineStyle(3,0xb3bdc1).lineBetween(wx,wy,wx+Math.cos(ang)*(radius-6),wy+Math.sin(ang)*(radius-6));
      }
      g.fillStyle(0xffd470).fillCircle(wx+axleOffset,axleY,5);
      g.lineStyle(3,0xffd470).lineBetween(wx+axleOffset,axleY,wx+axleOffset,deckY+8);
    }
    count.setText(t===0?'Выбери детали и запусти тележку':`Обороты: ${Math.min(turns,travel/(2*Math.PI*radius)).toFixed(1).replace('.',',')}   •   Путь: ${Math.round(travel/scale)}`);
  };
  const pick=(x:number,y:number,labels:string[],set:(v:number)=>void)=>{
    const group=labels.map((s,i)=>button(scene,x+i*150,y,s,()=>{if(!busy){set(i);paint();}},{w:142,h:66,color:0x395a6f}));
    groups.push(group);buttons.push(...group);
  };
  const controlLabels=[label(355,535,'Размер',24),label(355,612,'Обороты',24),label(1077,535,'Ось',24)];
  pick(520,535,['Малые','Средние','Большие'],v=>size=v);
  pick(520,612,['1','2','3'],v=>turns=v+1);
  const axle=button(scene,1077,612,'По центру',()=>{if(!busy){centered=!centered;paint();}},{w:250,h:66});
  buttons.push(axle);
  const paint=()=>{
    groups.forEach((group,j)=>group.forEach((b,i)=>(b.list[0] as Phaser.GameObjects.Rectangle).setFillStyle(i===(j===0?size:turns-1)?0x178674:0x395a6f)));
    (axle.list[1] as Phaser.GameObjects.Text).setText(centered?'По центру':'Со смещением').setFontSize(26);
    (axle.list[0] as Phaser.GameObjects.Rectangle).setFillStyle(centered?0x178674:0x9f5d37);
    draw(0);
  };
  const launch=button(scene,145,612,'Испытать',()=>{
    if(busy)return;
    busy=true;
    const r=wheelResult(level,size,turns,centered);
    c.answer(r.success,`${size}/${turns}/${centered}`);
    scene.tweens.addCounter({from:0,to:1,duration:1800,ease:'Linear',onUpdate:tw=>draw(tw.getValue()??0),onComplete:()=>{
      if(!c.alive())return;
      const kind=r.blocked?'bridge':r.shaken?'axle':'distance';
      c.explain(kind);
      c.caption(r.success?'Получилось! Груз на месте.':r.blocked?'Тележка слишком высокая.':r.shaken?'Груз трясётся! Переставь ось.':r.distance<mission.goal?'Не доехала. Добавь обороты или увеличь колёса.':'Проехала дальше цели. Уменьши обороты или колёса.');
      if(r.success){buttons.forEach(b=>b.destroy());controlLabels.forEach(o=>o.destroy());launch.destroy();c.finish();}
      else busy=false;
    }});
  },{w:224,h:84,color:0xa64b2b}).setData('wheelLaunch',true);
  paint();
  c.caption('Собери тележку, выбери число оборотов и проверь результат!');
}
