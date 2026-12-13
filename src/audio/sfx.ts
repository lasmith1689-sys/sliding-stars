import {world,musicEnabled} from '../meta/worlds';
/** Gentle synthesized sounds: no audio files, so nothing extra to cache offline.
 * Everything is quiet, short and pentatonic so cascades always sound pleasant. */
export type SfxName='chain'|'slide'|'reject'|'merge'|'shuttle'|'station'|'rescue'|'win'|'paw'|'tap';
const PENTATONIC=[0,2,4,7,9,12,14,16,19,21,24];
const hz=(semitones:number)=>261.63*2**(semitones/12);
export class Sfx {
 private ctx:AudioContext|undefined;private master:GainNode|undefined;
 private timer?:ReturnType<typeof setInterval>;
 private beat=0;
 private nextNote=0;
 private score=world(1);
 private music=musicEnabled();
 constructor(private enabled:()=>boolean){}
 setMusic(enabled:boolean){
  if(this.music===enabled)return;
  this.music=enabled;this.nextNote=0;
  if(!enabled){clearInterval(this.timer);this.timer=undefined;}
 }
 setWorld(level:number){
  const theme=world(level);if(this.score.id===theme.id)return;
  this.score=theme;this.beat=0;this.nextNote=0;
 }
 private scoreTick(){
  const ctx=this.ctx;
  if(!ctx||ctx.state!=='running'||!this.enabled()||!this.music||document.hidden)return;
  const {beat,melody,tonic,id}=this.score;
  if(this.nextNote>ctx.currentTime+.08)return;
  const at=Math.max(0,this.nextNote-ctx.currentTime),i=this.beat++%64;
  this.nextNote=ctx.currentTime+at+beat/1000;
  const chord=[0,-5,-3,-5][Math.floor(i/16)]!;
  if(i%8===0){
   this.note(hz(tonic+chord-12),at,3.6,.052);
   this.note(hz(tonic+chord-5),at+.12,2.4,.026);
  }
  const pitch=melody[i%16]!;
  if(pitch!=='-'&&(i<48||i%2===0)){
   const f=hz(tonic+Number(pitch)+(i>=32?0:-12));
   this.note(f,at,1.15,.042,id%3===0?'triangle':'sine');
   if(i%4===0)this.note(f*2,at+.025,.74,.016);
  }
 }
 /** Call from a real touch: iOS only lets sound start inside a gesture. */
 unlock():void {
  if(!this.enabled())return;
  try{
   if(!this.ctx){this.ctx=new AudioContext();this.master=this.ctx.createGain();this.master.gain.value=.5;this.master.connect(this.ctx.destination);}
   if(this.ctx.state!=='running')void this.ctx.resume().catch(()=>{});
   if(this.music)this.timer??=setInterval(()=>this.scoreTick(),60);
  }catch{/* Sound stays optional. */}
 }
 suspend():void {clearInterval(this.timer);this.timer=undefined;void this.ctx?.suspend().catch(()=>{});}
 private note(freq:number,at:number,length:number,volume:number,type:OscillatorType='sine',glideTo?:number):void {
  const ctx=this.ctx,master=this.master;if(!ctx||!master)return;
  const t=ctx.currentTime+at,osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.type=type;osc.frequency.setValueAtTime(freq,t);if(glideTo)osc.frequency.exponentialRampToValueAtTime(glideTo,t+length);
  gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(volume,t+.012);gain.gain.exponentialRampToValueAtTime(.0001,t+length);
  osc.connect(gain);gain.connect(master);osc.start(t);osc.stop(t+length+.03);
 }
 /** `step` raises merges with terrain tier and with each link of a cascade. */
 play(name:SfxName,step=0):void {
  if(!this.enabled()||typeof document!=='undefined'&&document.hidden)return;
  this.unlock();if(!this.ctx||this.ctx.state!=='running')return;
  try{
   const scale=(i:number)=>hz(PENTATONIC[Math.max(0,Math.min(PENTATONIC.length-1,i))]!);
   switch(name){
    case 'chain':[0,2,4].forEach((n,i)=>this.note(scale(step+n),.05*i,.35,.078));break;
    case 'tap':this.note(880,0,.05,.05,'triangle');break;
    case 'slide':this.note(330,0,.09,.07,'triangle',440);break;
    case 'reject':this.note(196,0,.12,.06,'sine',165);break;
    case 'merge':{const f=scale(step);this.note(f,0,.22,.13,'triangle');this.note(f*2,.02,.18,.05);break;}
    case 'shuttle':this.note(392,0,.3,.09,'sine',784);this.note(784,.12,.25,.05,'triangle');break;
    case 'station':[0,4,7,12].forEach((s,i)=>this.note(hz(s+7),i*.07,.5,.1,'triangle'));this.note(hz(-5),0,.6,.08);break;
    case 'rescue':[12,16,19].forEach((s,i)=>this.note(hz(s),i*.08,.3,.1));break;
    case 'paw':this.note(scale(5+step),0,.2,.1,'triangle');this.note(scale(5+step)*2,.03,.2,.04);break;
    case 'win':[0,4,7,12,16].forEach((s,i)=>this.note(hz(s+7),i*.09,.45,.11,'triangle'));this.note(hz(19),.45,.8,.09);this.note(hz(7),.45,.8,.07);break;
   }
  }catch{/* Sound stays optional. */}
 }
}
