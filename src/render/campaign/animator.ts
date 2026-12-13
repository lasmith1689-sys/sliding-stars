import type {CampaignEvent} from '../../campaign/types';
import {applySceneEvents,type CampaignScene} from './snapshot';
export interface CampaignRenderTarget {readonly scene:CampaignScene;sync(scene:CampaignScene):void;interpolate(from:CampaignScene,to:CampaignScene,progress:number,events:readonly CampaignEvent[]):void}
export function eventDuration(kind:'swap'|'merge'|'transport'|'rescue',reduced:boolean):number {return reduced?70:{swap:160,merge:320,transport:240,rescue:500}[kind];}
function groupDuration(group:CampaignEvent[],index:number,reduced:boolean):number {
 if(group.some(e=>e.type==='shuffle'))return reduced?70:420;
 if(group.some(e=>e.type==='shelter'||e.type==='tether'||e.type==='relay'&&e.phase==='activated'))return reduced?70:400;
 if(group.some(e=>(e.type==='bridge'||e.type==='key')&&e.phase==='opened'||e.type==='solar'&&e.phase==='activated'||e.type==='repair'&&e.phase==='repaired'))return reduced?70:480;
 if(group.some(e=>e.type==='pirate'&&e.phase==='returned'||e.type==='magnet'&&e.phase==='delivered'||e.type==='rendezvous'&&e.phase==='departed'||e.type==='remove'&&e.reason==='departure'||e.type==='crew'&&(e.after?.status==='housed'||e.after?.status==='evacuated')||e.type==='arrival'||e.type==='actor'&&e.before?.kind==='pup'&&e.after===null))return eventDuration('rescue',reduced);
 if(group.some(e=>e.type==='merge'))return eventDuration('merge',reduced);
 if(group.some(e=>e.type==='refill'||e.type==='move'||e.type==='transfer'||e.type==='magnet'&&e.phase==='pulled'||e.type==='repair'&&e.phase==='collected'))return eventDuration(index===0?'swap':'transport',reduced);
 return group.some(e=>['spawn','terrain','fixture','actor'].includes(e.type))?100:0;
}
// Engine events are ordered facts. A merge, its replacement and its riders
// belong to one beat. Independent falls share the next beat, including refills.
export function animationGroups(events:readonly CampaignEvent[]):CampaignEvent[][] {
 const raw:CampaignEvent[][]=[];
 for(const e of [...events].sort((a,b)=>a.sequenceId-b.sequenceId)){
  const prev=raw.at(-1);
  if(prev?.[0]?.timingGroup===e.timingGroup)prev.push(e);else raw.push([e]);
 }
 const groups:CampaignEvent[][]=[];
 for(let i=0;i<raw.length;i++){
  const beat=raw[i]!,first=beat[0]!;
  if(first.type==='merge'){
   while(i+1<raw.length){
    const next=raw[i+1]![0]!;
    if(!(next.type==='remove'&&next.reason==='merge'||next.type==='spawn'||next.type==='move'||next.type==='points'))break;
    beat.push(...raw[++i]!);
    if(next.type==='points')break;
   }
  }else if(i>0&&isFall(beat)){
   const moved=new Set(beat.flatMap(e=>e.type==='move'?[e.entityId]:[]));
   while(i+1<raw.length){
    const next=raw[i+1]!;
    if(!isFall(next)||next.some(e=>e.type==='move'&&moved.has(e.entityId)))break;
    for(const e of next)if(e.type==='move')moved.add(e.entityId);
    beat.push(...next);i++;
   }
  }
  // Counters and bookkeeping need no intermediate rebuild of the entire board.
  if(groups.length&&groupDuration(beat,i,false)===0)groups.at(-1)!.push(...beat);
  else groups.push(beat);
 }
 return groups;
}
function isFall(group:CampaignEvent[]){
 return group.every(e=>e.type==='move')||group.some(e=>e.type==='refill')&&group.every(e=>e.type==='spawn'||e.type==='refill');
}
/** Owns cancellable timers, independent of the Pixi ticker. cancel synchronously restores final state. */
export class CampaignAnimator {
 private generation=0;private stopFrame:(()=>void)|undefined;private resolve:(()=>void)|undefined;private final:CampaignScene|undefined;
 /** Presentation hook fired as each timing group starts; it must never change state. */
 onGroup:((group:readonly CampaignEvent[],index:number)=>void)|undefined;
 constructor(private target:CampaignRenderTarget,private reduced:()=>boolean=()=>false){}
 cancel():void {this.generation++;this.stopFrame?.();this.stopFrame=undefined;if(this.final)this.target.sync(this.final);this.final=undefined;this.resolve?.();this.resolve=undefined;}
 async play(events:readonly CampaignEvent[],finalScene:CampaignScene):Promise<void> {
  this.cancel();const token=this.generation;this.final=finalScene;
  const groups=animationGroups(events);
  const duration=(group:CampaignEvent[],index:number)=>groupDuration(group,index,this.reduced())*(this.reduced()?0.65:index===0?.8:.82);
  const total=groups.reduce((sum,g,i)=>sum+duration(g,i),0),speed=Math.min(1,2100/Math.max(total,1));
  for(let i=0;i<groups.length;i++){
   if(token!==this.generation)return;
   const group=groups[i]!,from=this.target.scene,to=applySceneEvents(from,group),ms=duration(group,i)*speed;
   try{this.onGroup?.(group,i);}catch{/* Feedback is optional. */}
   if(ms)await new Promise<void>((resolve,reject)=>{
    this.resolve=resolve;
    const start=performance.now();
    const step=()=>{
     if(token!==this.generation){resolve();return;}
     const progress=Math.min(1,(performance.now()-start)/ms);
     try{this.target.interpolate(from,to,progress,group);}
     catch(error){this.stopFrame=undefined;this.resolve=undefined;reject(error);return;}
     if(progress>=1){this.stopFrame=undefined;this.resolve=undefined;resolve();return;}
     if(typeof requestAnimationFrame==='function'){
      const frame=requestAnimationFrame(step);this.stopFrame=()=>cancelAnimationFrame(frame);
     }else{
      const timer=setTimeout(step,16);this.stopFrame=()=>clearTimeout(timer);
     }
    };
    step();
   });
   if(token!==this.generation)return;
   if(i<groups.length-1)this.target.sync(to);
  }
  if(token===this.generation){this.target.sync(finalScene);this.final=undefined;}
 }
}
