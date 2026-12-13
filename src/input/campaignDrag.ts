import type {Pos} from '../core/types';
import type {CampaignState} from '../campaign/types';
import {canSlide,isLegalSwap} from '../campaign/engine/actions';
import {actorFootprint} from '../campaign/engine/occupancy';
import {canMoveActor} from '../campaign/engine/transport';

/** A visual swap follows displacement, independently of whether it makes a match. */
export function dragFrame(state:CampaignState,from:Pos,dx:number,dy:number,pitch:number){
 const horizontal=Math.abs(dx)>=Math.abs(dy),distance=horizontal?dx:dy;
 const to={r:from.r+(horizontal?0:Math.sign(distance)),c:from.c+(horizontal?Math.sign(distance):0)};
 const actor=state.actors.find(a=>a.kind==='tether'&&!a.released&&actorFootprint(a).some(p=>p.r===from.r&&p.c===from.c));
 if(actor){const movable=distance!==0&&canMoveActor(state,actor.id,{r:actor.at.r+to.r-from.r,c:actor.at.c+to.c-from.c});return {from,to,progress:movable?Math.min(1,Math.abs(distance)/pitch):0,movable};}
 const movable=distance!==0&&canSlide(state,from)&&canSlide(state,to)&&
  [from,to].every(at=>state.pieces.find(p=>p.at.r===at.r&&p.at.c===at.c)?.kind!=='cargo');
 return {from,to,progress:movable?Math.min(1,Math.abs(distance)/pitch):0,movable};
}

/** Re-evaluate intent over the whole stroke, including the final pointerup.
 * Near a diagonal, prefer the only matching axis. Never redirect a clear swipe. */
export function swipeFrame(state:CampaignState,from:Pos,dx:number,dy:number,pitch:number,previous:'h'|'v'|null){
 const x=Math.abs(dx),y=Math.abs(dy),threshold=Math.min(18,pitch*.28);
 let axis:'h'|'v'=x>=y?'h':'v';
 if(Math.min(x,y)>=Math.max(x,y)*.8&&Math.max(x,y)>=threshold){
  const horizontal=isLegalSwap(state,from,{r:from.r,c:from.c+Math.sign(dx)});
  const vertical=isLegalSwap(state,from,{r:from.r+Math.sign(dy),c:from.c});
  axis=horizontal===vertical?previous??axis:horizontal?'h':'v';
 }
 const frame=dragFrame(state,from,axis==='h'?dx:0,axis==='v'?dy:0,pitch);
 return {...frame,axis,ready:frame.movable&&Math.max(x,y)>=threshold};
}
