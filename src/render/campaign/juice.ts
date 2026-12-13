import {Container,Graphics,Text} from 'pixi.js';
import type {Pos} from '../../core/types';
import type {CampaignEvent} from '../../campaign/types';
import type {Sfx} from '../../audio/sfx';
import {burst,glowRing,flash} from '../fx';
import {outBack,outQuad,tween} from '../tween';
/** Presentation-only feedback for resolved moves. It reads events and never
 * touches campaign state, so rules, proofs and hints are unaffected. */
export interface JuiceTarget {moon?:()=>boolean;layer:Container;center(p:Pos):{x:number;y:number};tileSize():number;width():number;bank():{x:number;y:number};reduced():boolean;sfx:Sfx}
const TIER_GLOW=[0xffffff,0x8fa5d8,0xb9a0e2,0xd3def2,0x8af0cc,0xffe89a];
export class Juice {
 private combo=0;
 private last?:{x:number;y:number};
 constructor(private target:JuiceTarget){}
 /** Reset the cascade counter at the start of each accepted move. */
 private bonuses:number[]=[];
 begin(bonuses:number[]=[]):void {this.combo=0;this.last=undefined;this.bonuses=bonuses;}
 private floatText(text:string,at:{x:number;y:number},color:number,size:number,rise:number,ms=900):void {
  const label=new Text({text,style:{fontFamily:'Fredoka',fontSize:size,fontWeight:'600',fill:color,stroke:{color:0x0b1227,width:5}}});
  const half=label.width*.55+6;
  const x=Math.min(this.target.width()-half,Math.max(half,at.x));
  label.anchor.set(.5);label.position.set(x,at.y);this.target.layer.addChild(label);
  if(this.target.reduced()){void tween(label,{alpha:0},ms,t=>t<.7?0:(t-.7)/.3).then(()=>label.destroy());return;}
  label.scale.set(.5);
  void tween(label.scale,{x:1,y:1},220,outBack);
  void tween(label,{y:at.y-rise},ms,outQuad);
  void tween(label,{alpha:0},ms,t=>t<.6?0:(t-.6)/.4).then(()=>{if(!label.destroyed)label.destroy();});
 }
 private sparkle(at:{x:number;y:number},ts:number,color:number):void {
  for(let i=0;i<6;i++){
   const g=new Graphics().star(0,0,4,ts*.09,ts*.035).fill(color),a=Math.PI*2*i/6+Math.random()*.6,d=ts*(.45+Math.random()*.35);
   g.position.set(at.x,at.y);this.target.layer.addChild(g);
   void tween(g,{x:at.x+Math.cos(a)*d,y:at.y+Math.sin(a)*d-ts*.2,alpha:0,rotation:1.5},620,outQuad).then(()=>{if(!g.destroyed)g.destroy();});
  }
 }
 catchStar(at:Pos,reward:boolean){
  const p=this.target.center(at),ts=this.target.tileSize();
  if(!this.target.reduced()){
   this.sparkle(p,ts*1.1,0xffd044);
   const goal=this.target.bank();
   const star=new Graphics().star(0,0,5,15,8).fill(0xffce2e).stroke({color:0xfff5bd,width:3,join:'round'});
   star.position.set(p.x,p.y);this.target.layer.addChild(star);
   const travel={t:0};
   void tween(travel,{t:1},480,t=>{
    const fraction=t*t;
    star.position.set(p.x+(goal.x-p.x)*fraction+35*Math.sin(Math.PI*t),
     p.y+(goal.y-p.y)*fraction-48*Math.sin(Math.PI*t));
    star.rotation=t*2.5;star.scale.set(1.15-.5*t);return fraction;
   }).then(()=>star.destroy());
  }
  this.target.sfx.play('paw',4);
  const goal=this.target.bank();
  this.floatText(reward?'Free tractor!':'Star caught!',{x:goal.x,y:goal.y-82},0xffed82,18,ts*.6,1000);
 }
 group(events:readonly CampaignEvent[],index:number):void {
  const {sfx}=this.target,ts=this.target.tileSize(),still=this.target.reduced();
  if(events.some(e=>e.type==='shuffle')){
   this.floatText('Reshuffling',{x:this.target.width()/2,y:this.target.center({r:0,c:0}).y},0xffed82,19,ts*.48);
  }
  const merges=events.filter(e=>e.type==='merge');
  if(index===0&&!merges.length&&events.some(e=>e.type==='move'))sfx.play('slide');
  for(const merge of merges){
   if(merge.type!=='merge')continue;
   const at=this.target.center(merge.at),color=TIER_GLOW[merge.before]??0xffffff;
   if(merge.after==='station'){
    sfx.play('station');
    if(!still){flash(this.target.layer,at.x,at.y,ts*1.5,.7);glowRing(this.target.layer,at.x,at.y,ts*1.8,0xffe89a);burst(this.target.layer,at.x,at.y,ts*1.3,0xffe89a,18);this.sparkle(at,ts*1.4,0xbdffe3);}
    this.floatText(this.target.moon?.()?'Moon formed!':'Station built!',{x:at.x,y:at.y-ts*.5},0xffe89a,Math.min(23,Math.max(16,ts*.27)),ts*.5,1100);
   }else if(merge.after==='pod'){
    sfx.play('shuttle');
    if(!still){glowRing(this.target.layer,at.x,at.y,ts*1.4,0x9cfff0);burst(this.target.layer,at.x,at.y,ts,0x9cfff0,12);}
    this.floatText('Shuttle!',{x:at.x,y:at.y-ts*.45},0x9cfff0,Math.min(21,Math.max(14,ts*.26)),ts*.4);
   }else{
    sfx.play('merge',merge.before-1+this.combo*2+Math.max(0,merge.cells.length-3));
    if(!still){glowRing(this.target.layer,at.x,at.y,ts*(1+this.combo*.12),color);burst(this.target.layer,at.x,at.y,ts*(.8+this.combo*.1),color,8+Math.min(8,this.combo*3));}
    if(merge.cells.length>=4)this.floatText('Double upgrade!',{x:at.x,y:at.y-ts*.16},0xffed82,Math.max(13,ts*.21),ts*.22);

   }
  }
  // Keep a single caption per merge. Larger matches and cascades already have one.
  const plain=this.combo===0&&merges.length===1&&merges[0]?.cells.length===3&&typeof merges[0].after==='number'?merges[0]:null;
  if(merges.length&&++this.combo>1){
   const at=this.target.center(merges[0]!.at),reward=this.bonuses[this.combo];
   const tint=this.combo>=4?0xffdd78:this.combo===3?0xff9fd8:0x80fff3;
   sfx.play('chain',this.combo);
   if(!still&&this.last){
    const from=this.last,trail=new Graphics();this.target.layer.addChild(trail);
    const controlY=Math.min(from.y,at.y)-ts*.56;
    void tween(trail,{alpha:0},430,t=>{
     const u=Math.min(1,t*2),v=1-u;
     const x=from.x*v+at.x*u,y=from.y*v*v+controlY*2*u*v+at.y*u*u;
     trail.clear().moveTo(from.x,from.y).quadraticCurveTo((from.x+x)/2,from.y*v+controlY*u,x,y)
      .stroke({color:tint,width:3,alpha:.72}).star(x,y,4,ts*.14,ts*.05).fill(0xfffcde);
     return t*t;
    }).then(()=>trail.destroy());
   }
   if(!still){this.sparkle(at,ts*Math.min(2,.95+.2*this.combo),tint);glowRing(this.target.layer,at.x,at.y,ts*1.6,tint);}
   this.floatText('Chain ×'+this.combo+(reward?'  +'+reward:''),{x:at.x,y:at.y+ts*.35},tint,Math.min(23,15+this.combo),-ts*.22,990);
  }
  if(merges.length)this.last=this.target.center(merges[0]!.at);
  for(const event of events){
   if(event.type==='crew'&&event.before?.status==='active'&&(event.after?.status==='housed'||event.after?.status==='evacuated')){
    const at=this.target.center(event.before.at);sfx.play('rescue');
    if(!still){this.sparkle(at,ts,0xffe89a);glowRing(this.target.layer,at.x,at.y,ts*1.2,0xbdffe3);}
    this.floatText(event.after.status==='evacuated'?'Evacuated!':'Rescued!',{x:at.x,y:at.y-ts*.55},0xbdffe3,Math.min(21,Math.max(14,ts*.26)),ts*.5,1100);
   }
   if(event.type==='points'&&plain&&event.after>event.before){
    const at=this.target.center(plain.at);
    this.floatText(`+${event.after-event.before}`,{x:at.x+ts*.3,y:at.y+ts*.1},0xffdc99,Math.max(11,ts*.19),ts*.35,750);
   }
  }
 }
}
