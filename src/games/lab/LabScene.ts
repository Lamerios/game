import Phaser from 'phaser';
import { button, FONT } from '../../scenes/ui';
import { startRun, type Run } from '../../core/analytics';
import { voice } from '../../core/audio';
import { phrase, type PhraseId, type Utterance } from '../../core/phrases';
import { goHome } from '../common/home';
import { beep } from '../common/beep';
import { makePuzzle, KINDS, type MechKind } from '../race/mechanic';
import { one } from '../race/mechanicStage';
import { queuePicture, installSheet } from '../../art/sheets';
import { wheelBench } from './wheelBench';
import { pumpBench } from './pumpBench';
import { lift, areas, loads, weights, tilt } from './model';

const names = { gears:'Шестерёнки', seesaw:'Качели', ramp:'Горки', float:'На воде', magnet:'Магнит', wrench:'Ключ', wheels:'Колёса', pulley:'Блок', liquid:'Жидкости', lift:'Подъёмник', balance:'Балансир', pump:'Насосная' };
type Station = keyof typeof names;
const line = (id: string) => phrase(('raccoon.lab.' + id) as PhraseId);
const key = (s: Station) => 'lab-step-' + s;
function step(s: Station) {
  try { const n = Number(localStorage.getItem(key(s))); return Number.isSafeInteger(n) && n >= 0 ? n : 0; }
  catch { return 0; }
}
export class LabScene extends Phaser.Scene {
  private epoch = 0;
  private abort = new AbortController();
  private run?: Run;
  private caption!: Phaser.GameObjects.Text;
  constructor() { super('Lab'); }
  preload() { queuePicture(this,'lab-atlas'); }
  create() {
    installSheet(this,'lab-atlas');
    this.events.once('shutdown', () => this.cancel());
    this.menu();
  }
  private cancel() {
    this.epoch++;
    this.abort.abort();
    this.abort=new AbortController();
    voice.stop();
    this.run?.end({completed:false});
    this.run = undefined;
  }
  private label(x:number,y:number,title:string,size=32) {
    return this.add.text(x,y,title,{fontFamily:FONT,fontSize:size+'px',color:'#fff8e6',fontStyle:'bold',align:'center',stroke:'#122e43',strokeThickness:4}).setOrigin(.5);
  }
  private frame(title:string, home:boolean) {
    this.cancel();
    this.tweens.killAll();
    this.children.removeAll(true);
    this.add.image(640,360,'art-workshop').setDisplaySize(1280,720);
    this.add.rectangle(640,360,1280,720,0x082436,.38);
    this.label(640,48,title,41);
    button(this,1150,48,home?'Домой':'Назад',()=>home?goHome(this):this.menu(),{w:210,h:70,color:0x256375});
    this.caption=this.label(640,133,'',26).setWordWrapWidth(1180).setDepth(10);
    return this.epoch;
  }
  private menu() {
    this.frame('Лаборатория Болтика',true);
    this.add.image(145,380,'char-raccoon').setDisplaySize(270,270);
    const topics:Station[]=['lift','balance',...KINDS,'pump'];
    topics.forEach((s,i)=>{
      const x=430+(i%3)*317, y=232+Math.floor(i/3)*125;
      const b=button(this,x,y,names[s],()=>this.open(s),{w:294,h:100,color:i<2?0xa35b22:0x186471});
      b.setData('lab',s);
      const title=b.list[1] as Phaser.GameObjects.Text;
      title.setFontSize(29).setY(23);
      const sprite='lab-'+s;
      if(this.textures.exists(sprite)){
        this.add.image(x,y-20,sprite).setDisplaySize(62,62);
        if(step(s)) this.label(x+129,y-38,'★',24).setColor('#ffd675');
        return;
      }
      const art=this.add.graphics({x,y:y-21});
      art.lineStyle(4,0xffd484);
      if(s==='gears') {
        for(const x of [-15,15]){
          art.strokeCircle(x,0,13).strokeCircle(x,0,4);
          for(let j=0;j<8;j++){
            const a=j*Math.PI/4;
            art.lineBetween(x+13*Math.cos(a),13*Math.sin(a),x+17*Math.cos(a),17*Math.sin(a));
          }
        }
      } else if(s==='balance'||s==='seesaw'){
        art.fillStyle(0xffd484).fillTriangle(0,0,-13,17,13,17).lineBetween(-37,5,37,-9);
        art.fillRect(-32,-9,12,12).fillRect(20,-20,12,12);
      } else if(s==='liquid'||s==='lift'){
        for(const x of [-23,11]){
          art.strokeRect(x,-15,16,30).fillStyle(0x75eaff).fillRect(x+2,0,12,13);
          if(s==='lift')art.lineBetween(x+8,-21,x+8,-3).lineBetween(x,-3,x+16,-3);
        }
        if(s==='lift')art.lineBetween(-15,15,19,15);
      } else if(s==='magnet'){
        art.lineStyle(10,0xff856d).beginPath().arc(0,0,14,0,Math.PI).strokePath().lineBetween(-14,0,-14,-17).lineBetween(14,0,14,-17);
      } else if(s==='pulley'){
        art.strokeCircle(0,-6,12).lineBetween(-12,-6,-12,16).lineBetween(12,-6,12,8).fillStyle(0xffce81).fillRect(4,6,16,12);
      } else if(s==='wheels'){
        for(const x of [-18,18])art.strokeCircle(x,0,15).strokeCircle(x,0,4);
      } else if(s==='ramp'){
        art.lineBetween(-32,-10,32,17).fillStyle(0xffd484).fillCircle(-10,-12,8);
      } else if(s==='float') this.add.image(x,y-21,'yacht-side').setDisplaySize(54,44);
      else art.lineStyle(7,0xffd484).lineBetween(-15,13,10,-8).strokeCircle(-15,13,5).beginPath().arc(16,-12,10,0,Math.PI*1.5).strokePath();
      if(step(s)) this.label(x+129,y-38,'★',24).setColor('#ffd675');
    });
    this.caption.setText(line('start').show);
    voice.say(line('start'));
  }
  private open(s:Station) {
    const n=step(s);
    if(s==='lift'||s==='balance') this.build(s,n);
    else if(s==='pump') this.pump(n);
    else if(s==='wheels') this.wheels(n);
    else void this.experiment(s,n);
  }
  private finish(s:Station,n:number,ok:boolean) {
    this.run?.end({completed:true,score:Number(ok)});
    this.run=undefined;
    if(ok) try {localStorage.setItem(key(s),String(n+1));} catch { /* private browsing */ }
    button(this,850,613,ok?'Дальше':'Ещё раз',()=>this.open(s),{w:320,h:82,color:0x14735f});
    button(this,440,613,'К опытам',()=>this.menu(),{w:310,h:82});
  }
  private pump(n:number) {
    const id=this.frame(names.pump,false);
    this.add.image(145,365,'char-raccoon').setDisplaySize(250,250);
    if(this.textures.exists('lab-pump'))this.add.image(145,218,'lab-pump').setDisplaySize(110,110);
    const run=this.run=startRun('lab',{station:'pump',level:n%4+1});
    run.ask('pump-'+n%4);
    pumpBench({scene:this,level:n,alive:()=>id===this.epoch,
      say:k=>{const u=line(k);this.caption.setText(u.show);voice.say(u);},
      answer:(correct,chosen)=>run.answer({item:'pump-'+n%4,correct,chosen,skill:'pump',level:n%4+1}),
      finish:()=>this.finish('pump',n,true)});
  }
  private wheels(n:number) {
    const id=this.frame(names.wheels,false);
    this.add.image(140,365,'char-raccoon').setDisplaySize(205,205);
    const level=n%4;
    const run=this.run=startRun('lab',{station:'wheels',level:level+1});
    run.ask('wheel-build-'+level);
    wheelBench({scene:this,level,alive:()=>id===this.epoch,
      caption:s=>this.caption.setText(s),
      explain:k=>voice.say(phrase(('raccoon.race.mech.wheels.'+k+'.why') as PhraseId)),
      answer:(correct,chosen)=>run.answer({item:'wheel-build-'+level,correct,chosen,skill:'wheels',level:level+1}),
      finish:()=>this.finish('wheels',n,true)});
  }
  private async experiment(s:MechKind,n:number) {
    const id=this.frame(names[s],false);
    const count=s==='pulley'?1:3;
    const level=s==='liquid'?[1,1,2,3][n%4]!:1+n%count;
    const p=makePuzzle(s,level,Math.random,s==='liquid'?(['conserve','vessels','oil','holes'] as const)[n%4]:undefined);
    this.add.image(215,399,'char-raccoon').setDisplaySize(262,262);
    if(this.textures.exists('lab-'+s)) this.add.image(215,218,'lab-'+s).setDisplaySize(94,94);
    this.label(215,540,'Опыт '+(n+1),31);
    const run=this.run=startRun('lab',{station:s,level});
    run.ask(p.q);
    const alive=()=>id===this.epoch;
    const result=await one({
      scene:this, alive, beep:(f,d)=>beep(this,f,d), ru:k=>phrase(k as PhraseId),
      wait:async ms=>{await new Promise<void>(r=>this.time.delayedCall(ms,r));return alive();},
      talk:async (...lines:Utterance[])=>{
        for(const u of lines){
          if(!alive()) return false;
          if(!u.lang) this.caption.setText(u.show);
          voice.say(u);
          await voice.idle(14000);
        }
        return alive();
      }
    },id,o=>o,p,undefined,this.abort.signal);
    if(!result||!alive()) return;
    run.answer({item:p.q,correct:result.ok,ms:result.ms,level,skill:s});
    this.finish(s,n,result.ok);
  }
  private build(s:'lift'|'balance',n:number) {
    const id=this.frame(names[s],false);
    const hydraulic=s==='lift';
    const i=n%(hydraulic?loads.length:weights.length);
    const run=this.run=startRun('lab',{station:s,level:i+1});
    run.ask(s+i);
    const say=(k:string)=>{const u=line(k);this.caption.setText(u.show);voice.say(u);};
    say(s);
    this.add.image(140,365,'char-raccoon').setDisplaySize(250,250);
    this.add.rectangle(763,350,958,326,0x12374c,.88).setStrokeStyle(4,0xe6b871);
    if(this.textures.exists('lab-'+s)) this.add.image(140,224,'lab-'+s).setDisplaySize(105,105);
    const g=this.add.graphics();
    const crates=Array.from({length:4},()=>this.add.image(0,0,'crate').setDisplaySize(43,43));
    const boxes=(x:number,y:number,count:number,offset=0)=>{
      for(let j=0;j<count;j++) crates[j+offset]!.setPosition(x+(j%2-(Math.min(count,2)-1)/2)*44,y-23-Math.floor(j/2)*44).setVisible(true);
    };
    let choice=1, busy=false;
    const draw=(t:number)=>{
      g.clear();
      crates.forEach(c=>c.setVisible(false));
      if(hydraulic){
        const load=loads[i]!, a=areas[choice]!, travel=lift(i,a).travel;
        const w=76*Math.sqrt(a), y=393-t*travel, piston=274+(travel?100*t:0);
        g.lineStyle(32,0x92acbc).lineBetween(495,462,975,462);
        g.lineStyle(19,0x38c6ee).lineBetween(495,462,975,462);
        for(const [x,top,width] of [[495,piston,76],[975,y,w]] as const){
          g.fillStyle(0x24afd5).fillRect(x-width/2,top,width,470-top);
          g.lineStyle(5,0xd1e4eb).strokeRect(x-width/2,246,width,224);
          g.fillStyle(0xffc15e).fillRoundedRect(x-width/2-5,top-12,width+10,16,5);
          g.fillStyle(0xffffff,.32).fillRect(x-width/2+7,top+6,7,456-top);
        }
        g.fillStyle(0xffcc79).fillRoundedRect(438,468,120,14,4).fillRoundedRect(877,468,196,14,4);
        g.fillStyle(0xd95d47).fillRoundedRect(437,piston-29,116,16,6);
        g.lineStyle(4,0x78ed98).lineBetween(807,375-load.height,1150,381-load.height);
        g.fillStyle(0xc4934e).fillRoundedRect(884,y-18,182,10,4);
        g.lineStyle(2,0xf7d58d).strokeRoundedRect(884,y-18,182,10,4);
        boxes(975,y-18,load.weight);
      }else{
        const load=weights[i]!, side=tilt(i,choice+1);
        const slope=t*(side==='even'?0:side==='left'?-1:1)*.19;
        g.fillStyle(0xe4b565).fillTriangle(765,353,705,466,825,466);
        g.lineStyle(21,0xc48249).lineBetween(375,353-390*slope,1155,353+390*slope);
        for(let d=-3;d<=3;d++) g.fillStyle(0xffecb2).fillCircle(765+d*116,353+d*116*slope,6);
        boxes(765-load.d*116,342-load.d*116*slope,load.w);
        boxes(765+(choice+1)*116,342+(choice+1)*116*slope,1,3);
      }
    };
    const opts=(hydraulic?['Узкий','Средний','Широкий']:['Близко','Середина','Далеко']).map((v,k)=>
      button(this,437+k*308,568,v,()=>{if(!busy){choice=k;paint();}},{w:283,h:76}));
    const paint=()=>{opts.forEach((b,k)=>(b.list[0] as Phaser.GameObjects.Rectangle).setFillStyle(k===choice?0x148771:0x37536c));draw(0);};
    paint();
    const check=button(this,745,661,hydraulic?'Нажать':'Проверить',()=>{
      if(busy)return;
      busy=true;
      const result=hydraulic?lift(i,areas[choice]!).result:tilt(i,choice+1);
      const ok=result==='up'||result==='even';
      run.answer({item:s+i,correct:ok,chosen:String(choice),skill:s,level:i+1});
      voice.stop();
      this.tweens.addCounter({from:0,to:1,duration:900,ease:'Sine.easeInOut',
        onUpdate:tw=>draw(tw.getValue()??0),
        onComplete:()=>{
          if(id!==this.epoch)return;
          say(result);
          if(ok){
            opts.forEach(b=>b.destroy());check.destroy();
            this.finish(s,n,true);
          }else busy=false;
        }});
    },{w:310,h:74,color:0xb53f32});
  }
}
