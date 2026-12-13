import type {CampaignEvent} from '../campaign/types';
// One award per chain depth per mission. Track the attempt so that a
// replay's win card never reports money earned on an earlier attempt.
export function linkValue(depth:number){return Math.min(100,20*(depth-1));}
export function creditChain(events:readonly CampaignEvent[],ledger:string[],id:number,attempt:number){
 const depth=new Set(events.flatMap(e=>e.type==='merge'?[e.timingGroup]:[])).size;
 const bonuses:number[]=[];
 for(let i=2;i<=depth;i++){
  const key='chain/'+id+'/'+i+'/';
  if(ledger.some(k=>k.startsWith(key)))continue;
  ledger.push(key+attempt);bonuses[i]=linkValue(i);
 }
 return bonuses;
}
export function earnedChain(ledger:string[],id:number,attempt:number){
 return ledger.reduce((sum,k)=>k.startsWith('chain/'+id+'/')&&k.endsWith('/'+attempt)?sum+linkValue(Number(k.split('/')[2])):sum,0);
}
