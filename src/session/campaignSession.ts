import {creditChain} from '../meta/chain';
import {award} from '../meta/expeditions';
import {shootingStar,starClaim,starCount} from '../meta/shootingStars';
import type { CampaignAction,CampaignLevel,CampaignState,CampaignTransition } from '../campaign/types';
import { transition } from '../campaign/engine/turn';
import { loadCampaignLevel } from '../campaign/engine/load';
import { earn,useCharge,buy,canBuy,emptyWallet } from '../meta/wallet';
import { buildModule,emptyStation,recordWin } from '../meta/station';
import {campaignRewardClaim,homeRewardClaim,rescuedOutcome} from './campaignRewards';
import type { PowerUpKind } from '../core/powerups';
import { parseSaveV2,saveSnapshot } from './storage';
import type { SaveV2,SaveStorage,SaveResult } from './types';
/** Fresh account construction requires an authored definition, never a generated fallback. */
export function createCampaignSave(level:CampaignLevel):SaveV2 {
 return {schemaVersion:2,revision:0,active:{kind:'campaign',state:loadCampaignLevel(level),events:[]},wallet:emptyWallet(),station:emptyStation(),
  preferences:{sound:false,reducedMotion:false,hints:true},seenTips:[],completedCampaignIds:[],rewardLedger:[],assistedCompletions:[],
  attempts:{[String(level.id)]:{started:1,failed:0}},activeAssisted:false,learnedMechanics:[],annexLayouts:[],
  migrationEntitlements:{legacyLevel:null,legacyClaimed:false,unlockedThrough:1,catchUp:false,chapterKitClaims:[]}};
}
export function creditCampaignWin(next:SaveV2,state:CampaignState):void {
 if(state.status!=='won')return;
 if(!next.completedCampaignIds.includes(state.levelId))next.completedCampaignIds.push(state.levelId);
 const claim=campaignRewardClaim(state.level),homeClaim=homeRewardClaim(claim);
 if(!next.rewardLedger.includes(claim))next.rewardLedger.push(claim);
 if(!next.rewardLedger.includes(homeClaim)){
  const rescued=rescuedOutcome(state);
  next.station=recordWin(next.station,rescued.vips,rescued.count);
  next.rewardLedger.push(homeClaim);
 }
 if(next.activeAssisted&&!next.assistedCompletions.includes(state.levelId))next.assistedCompletions.push(state.levelId);
}
export class CampaignSession {
 chainBonuses:number[]=[];
 claimExpedition(key:string){
  if(this.locked||this.save.rewardLedger.includes(key))return false;
  if(key.startsWith('circuit/')){
   const id=Number(key.slice(8));
   if(!id||id%10!==0||!this.save.completedCampaignIds.includes(id))return false;
  }else if(!/^daily\/\d+$/.test(key))return false;
  const next=structuredClone(this.save);
  next.wallet=earn(next.wallet,award(next.rewardLedger,key));
  next.revision++;this.save=next;this.persist();return true;
 }
 locked=false;saveError:string|null=null;
 save:SaveV2;
 constructor(save:SaveV2,private storage:SaveStorage){
  this.save=parseSaveV2(save);if(this.save.active.kind!=='campaign')throw Error('Campaign executor requires campaign rules');
  // A reload displays the committed final state; events are never replayed as actions.
 }
 dispatch(action:CampaignAction):CampaignTransition|null {
  const active=this.save.active;if(this.locked||active.kind!=='campaign'||active.state.status!=='playing')return null;
  if(action.type==='booster'&&!(this.save.wallet.inventory[action.kind]>0))return {accepted:false,state:active.state,events:[],rejection:'No owned booster charge'};
  const result=transition(active.state,action);if(!result.accepted)return result;
  this.locked=true;
  const next=structuredClone(this.save),id=String(result.state.levelId);
  const star=action.type==='swap'?shootingStar(active.state,next.rewardLedger):null;
  if(star&&result.events.some(e=>e.type==='merge'&&e.pieceIds.includes(star))){
   next.rewardLedger.push(starClaim(active.state.levelId));
   if(starCount(next.rewardLedger)%3===0)next.wallet.inventory.tractor++;
  }
  this.chainBonuses=creditChain(result.events,next.rewardLedger,active.state.levelId,next.attempts[id]?.started??1);
  next.wallet=earn(next.wallet,result.state.points-active.state.points+this.chainBonuses.reduce((a,b)=>a+b,0));
  if(action.type==='booster'){next.wallet=useCharge(next.wallet,action.kind);next.activeAssisted=true;}
  next.active={kind:'campaign',state:structuredClone(result.state),events:structuredClone(result.events)};
  const attempts=next.attempts[id]??{started:1,failed:0};next.attempts[id]=attempts;
  if(result.state.status==='lost')attempts.failed++;
  creditCampaignWin(next,result.state);
  next.revision++;this.save=next;this.persist();return result;
 }
 finishPresentation():void {this.locked=false;}
 /** Explicit meta transaction: persist() itself is deliberately retry-only. */
 updatePreferences(patch:Partial<SaveV2['preferences']>):void {
  if(this.locked)return;
  this.save={...this.save,revision:this.save.revision+1,preferences:{...this.save.preferences,...patch}};this.persist();
 }
 /** Retry durability without reapplying a move, debit, reward or revision increment. */
 persist():SaveResult {const result=saveSnapshot(this.storage,this.save);this.saveError=result.ok?null:result.error??'Save failed';return result;}
 restart():void {
  if(this.locked||this.save.active.kind!=='campaign')return;
  const state=loadCampaignLevel(this.save.active.state.level),id=String(state.levelId),prior=this.save.attempts[id]??{started:1,failed:0};
  this.save={...this.save,revision:this.save.revision+1,active:{kind:'campaign',state,events:[]},activeAssisted:false,
   attempts:{...this.save.attempts,[id]:{...prior,started:prior.started+1}}};this.persist();
 }
 markAssisted():void {
  if(this.locked||this.save.active.kind!=='campaign'||this.save.active.state.status!=='playing'||this.save.activeAssisted)return;
  this.save.activeAssisted=true;this.save.revision++;this.persist();
 }
 purchase(kind:PowerUpKind):boolean {
  if(this.locked||!canBuy(this.save.wallet,kind))return false;
  this.save.wallet=buy(this.save.wallet,kind);this.save.revision++;this.persist();return true;
 }
 buildStationModule(id:string):boolean {
  if(this.locked)return false;
  const built=buildModule(this.save.station,id);if(built.state===this.save.station)return false;
  this.save.station=built.state;this.save.revision++;this.persist();return true;
 }
}
