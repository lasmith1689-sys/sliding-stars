import {creditCampaignWin} from './campaignSession';
import {creditGoals,goalsComplete,setStatus} from '../campaign/engine/goals';
import {resolveCrewSafety} from '../campaign/engine/needs';
import {selectModules,campaignModules} from '../campaign/mechanics/registry';
import {earn} from '../meta/wallet';
import type {SaveV2} from './types';
import {hasLegalAction,legalActions} from '../campaign/engine/actions';
import {createContext} from '../campaign/engine/context';
import {mergeResult,terrainMatches} from '../campaign/engine/matches';
import {jelly,peelPracticeCoating} from '../campaign/mechanics/jelly';
import {parseCampaignState} from '../campaign/schema';

/** A prior practice save may have relied on station slides to remain playable.
 * Remove only enough jelly to restore a terrain move. Loading spends no turn,
 * relocates no entity, and never settles a match or awards a rescue.
 */
export function recoverPracticeMoves(save:SaveV2):SaveV2 {
 const active=save.active;
 if(active.kind!=='campaign'||active.state.status!=='playing'||active.state.level.metadata.failurePolicy!=='no-failure'||legalActions(active.state).length)return save;
 const context=createContext(structuredClone(active.state));
 while(peelPracticeCoating(context)){
  // Exposed matches require a real settled transition; retain that snapshot for Restart.
  if(terrainMatches(context.state).length)return save;
  if(!legalActions(context.state).length)continue;
  jelly.snapshot?.(context);
  const state=parseCampaignState(context.state);
  return {...save,revision:save.revision+1,active:{kind:'campaign',state,events:[]}};
 }
 return save;
}

/** Older snapshots can end directly after a shuffle or station build.
 * Grant pending rescues once, without replaying a turn or ticking oxygen. */
export function recoverStationPickups(save:SaveV2):SaveV2 {
 const active=save.active;
 if(active.kind!=='campaign'||active.state.status!=='playing'||!active.state.turn||
    !active.state.crew.some(c=>c.status==='active'))return save;
 const context=createContext(structuredClone(active.state));
 resolveCrewSafety(context);
 if(!context.events.some(e=>e.type==='crew'&&e.after?.status==='housed'))return save;
 const modules=selectModules(context.state.level,campaignModules);
 modules.find(m=>m.id==='rovers')?.settle?.(context);
 creditGoals(context);
 if(goalsComplete(context.state))setStatus(context,'won');
 for(const module of modules)module.snapshot?.(context);
 const state=parseCampaignState(context.state),next=structuredClone(save);
 next.active={kind:'campaign',state,events:context.events};
 next.wallet=earn(next.wallet,state.points-active.state.points);
 creditCampaignWin(next,state);
 next.revision++;
 return next;
}

/** Remove unoccupied combo shuttles from old saves without spending a move.
 * Never touch authored ships, reservations or riders. Preserve the current
 * playable layout, even when the original merge has aged out of the log. */
export function recoverEmptyShuttles(save:SaveV2):SaveV2 {
 const active=save.active;
 if(active.kind!=='campaign'||active.state.status!=='playing'||!active.state.pieces.some(p=>p.kind==='pod'&&!p.passengerIds.length))return save;
 const state=structuredClone(active.state);
 let changed=false;
 for(const [i,p] of state.pieces.entries()){
  if(p.kind!=='pod'||p.passengerIds.length||state.level.pieces.some(original=>original.id===p.id)||
     state.crew.some(c=>c.status==='active'&&c.at.r===p.at.r&&c.at.c===p.at.c))continue;
  const spawn=active.events.findIndex(e=>e.type==='spawn'&&e.piece.id===p.id);
  const merge=spawn<0?undefined:active.events.slice(0,spawn).reverse().find(e=>e.type==='merge'&&e.after==='pod');
  const growth=merge?.type==='merge'?mergeResult(merge.before,merge.cells.length):3;
  for(const tier of [growth,3,2,1,4,5] as const){
   if(tier==='station')continue;
   state.pieces[i]={kind:'tile',id:p.id,at:p.at,tier};
   if(!terrainMatches(state).length&&hasLegalAction(state)){
    changed=true;
    break;
   }
   state.pieces[i]=p;
  }
 }
 if(!changed)return save;
 const context=createContext(state);
 for(const module of selectModules(state.level,campaignModules))module.snapshot?.(context);
 return {...save,revision:save.revision+1,active:{kind:'campaign',state:parseCampaignState(state),events:[]}};
}
