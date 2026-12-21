import type Phaser from 'phaser';
import { button, FONT } from '../../scenes/ui';
import { pumpChallenges, initialWater, pumpStroke, pumpFeedback, PUMP_GOAL, type PumpPart } from './pump';
type Host = {
  scene: Phaser.Scene;
  level: number;
  say: (id:string)=>void;
  answer: (correct:boolean, chosen:string)=>void;
  finish: ()=>void;
  alive: ()=>boolean;
};

/** A controlled, side-view assembly bench. Blue arrows trace the controlled water path. */
export function pumpBench(host:Host) {
  const sc=host.scene;
  const seed=pumpChallenges[host.level%pumpChallenges.length]!;
  let assembly={...seed}, water=initialWater(), busy=false;
  const tankX=415, pumpX=725, dockX=1065, pipeY=407;
  const label=(x:number,y:number,text:string,size=23)=>sc.add.text(x,y,text,{fontFamily:FONT,fontSize:size+'px',color:'#fff5da',fontStyle:'bold',align:'center',stroke:'#17374a',strokeThickness:4}).setOrigin(.5);
  sc.add.rectangle(768,350,958,328,0x10374c,.96).setStrokeStyle(3,0xe2b775).setDepth(0);
  const g=sc.add.graphics();
  label(tankX,225,'Бак');label(pumpX,225,'Насос');label(dockX,225,'Шлюз');
  const inlet=label(570,462,'Вход'), outlet=label(875,462,'Выход');
  const counts=label(1065,474,'',24);
  const drawValve=(x:number,forward:boolean)=>{
    g.fillStyle(0xc38942).fillCircle(x,pipeY,20).lineStyle(3,0xf5d79a).strokeCircle(x,pipeY,20);
    const d=forward?1:-1;
    g.fillStyle(0xfff0ce).fillTriangle(x+d*10,pipeY,x-d*8,pipeY-10,x-d*8,pipeY+10);
  };
  const tank=(x:number,n:number,goal?:boolean)=>{
    const y=250,w=126,h=158;
    g.fillStyle(0x263e50).fillRoundedRect(x-w/2,y,w,h,7);
    g.fillStyle(0x25b8e4,.95).fillRect(x-w/2+5,y+h-5-23*n,w-10,23*n);
    g.lineStyle(5,0xb7d8e6).strokeRoundedRect(x-w/2,y,w,h,7);
    if(goal)g.lineStyle(4,0x8aed94).lineBetween(x-w/2-8,y+h-5-23*PUMP_GOAL,x+w/2+8,y+h-5-23*PUMP_GOAL);
  };
  const redraw=(phase=0,moving=false)=>{
    g.clear();
    g.lineStyle(20,0xaabdc1).lineBetween(tankX,pipeY,pumpX,pipeY).lineBetween(pumpX,pipeY,assembly.pipe?dockX:957,pipeY);
    g.lineStyle(10,0x319dc4).lineBetween(tankX,pipeY,pumpX,pipeY).lineBetween(pumpX,pipeY,assembly.pipe?dockX:957,pipeY);
    if(!assembly.pipe){
      g.lineStyle(20,0xaabdc1).lineBetween(995,pipeY,dockX,pipeY);
      g.fillStyle(0x54d5ef).fillEllipse(976,451,32+water.spill*9,8);
    }
    tank(tankX,water.tank);tank(dockX,water.dock,true);
    g.fillStyle(0xc79750).fillRoundedRect(pumpX-49,287,98,120,14);
    g.fillStyle(0x229dc4).fillRoundedRect(pumpX-38,322+phase*40,76,80-phase*40,7);
    g.lineStyle(5,0xf1d997).strokeRoundedRect(pumpX-49,287,98,120,14);
    g.fillStyle(0xf6d8a2).fillRect(pumpX-42,311+phase*40,84,12);
    g.lineStyle(12,0xc0cbd0).lineBetween(pumpX,269+phase*40,pumpX,315+phase*40);
    g.fillStyle(0xc3523d).fillRoundedRect(pumpX-46,255+phase*40,92,19,7);
    drawValve(570,assembly.inlet);drawValve(875,assembly.outlet);
    if(moving&&assembly.inlet&&assembly.outlet&&water.tank>0){
      const x=tankX+(assembly.pipe?dockX-tankX:957-tankX)*phase;
      g.fillStyle(0x9deaff).fillCircle(x,pipeY,9);
    }
    inlet.setColor(assembly.inlet?'#a1f2c0':'#ffb18e');
    outlet.setColor(assembly.outlet?'#a1f2c0':'#ffb18e');
    counts.setText(water.dock+' / '+PUMP_GOAL);
  };
  const part=(x:number,title:string,k:PumpPart)=>button(sc,x,568,title,()=>{
    if(busy)return;
    assembly[k]=!assembly[k];redraw();
  },{w:283,h:76,color:0x287382});
  const controls=[part(437,'Повернуть вход','inlet'),part(745,'Повернуть выход','outlet'),part(1053,'Труба','pipe')];
  const reset=button(sc,443,661,'Сначала',()=>{if(!busy){water=initialWater();redraw();}},{w:265,h:74});
  const go=button(sc,820,661,'Качать!',()=>{
    if(busy)return;
    if(water.tank===0){host.say('empty');return;}
    busy=true;
    const result=pumpFeedback(assembly);
    const next=pumpStroke(assembly,water);
    host.answer(result==='flow',JSON.stringify(assembly));
    sc.tweens.addCounter({from:0,to:1,duration:850,onUpdate:t=>redraw(t.getValue()??0,true),onComplete:()=>{
      if(!host.alive())return;
      water=next;redraw();busy=false;
      if(water.dock>=PUMP_GOAL){
        controls.forEach(b=>b.destroy());reset.destroy();go.destroy();
        host.say('filled');host.finish();
      }else host.say(result);
    }});
  },{w:360,h:74,color:0xb95b36});
  redraw();
  host.say('pump');
}
