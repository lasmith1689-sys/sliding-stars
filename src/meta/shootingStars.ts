import type {CampaignState} from '../campaign/types';
import {canSlide} from '../campaign/engine/actions';
import {findJunctions} from '../core/match';
import type {Match} from '../core/match';
import {mergeResult,terrainMatches} from '../campaign/engine/matches';
import {touches} from '../campaign/mechanics/wear';
import {pieceAt,fixtureCells} from '../campaign/engine/occupancy';
import {sameCell} from '../campaign/engine/geometry';
import type {Pos} from '../core/types';

export const starClaim=(level:number)=>`shooting-star:${level}`;
export const starCount=(ledger:readonly string[])=>ledger.filter(key=>key.startsWith('shooting-star:')).length;

// Preview only the first contact. Later cascades still belong to the turn engine.
export function contact(state:CampaignState,from:Pos,to:Pos){
 const a=pieceAt(state,from),b=pieceAt(state,to);
 if(!a||!b||a.kind==='cargo'||b.kind==='cargo'||!canSlide(state,from)||!canSlide(state,to)
    ||Math.abs(from.r-to.r)+Math.abs(from.c-to.c)!==1)return [];
 const pieces=state.pieces.map(p=>p===a?{...p,at:to}:p===b?{...p,at:from}:p);
 return terrainMatches({...state,pieces}).filter(m=>m.cells.some(p=>sameCell(p,from)||sameCell(p,to)));
}

// The star rides a real tile that can take part in an immediate match.
// Vary the search origin without touching the simulation's random stream.
export function shootingStar(state:CampaignState,ledger:readonly string[]):string|null {
 const {rows,cols}=state.geometry;
 if(state.levelId<2||state.status!=='playing'||ledger.includes(starClaim(state.levelId))||Math.min(rows,cols)<3)return null;
 // Teach the optional bonus on the very same slide as the first landing.
 if(state.levelId===2&&state.turn===0){
  const tutorial=pieceAt(state,{r:2,c:1});
  if(tutorial?.kind==='tile'&&contact(state,tutorial.at,{r:3,c:1}).length)return tutorial.id;
 }
 const seed=state.levelId*17+state.turn*31;
 for(let i=0;i<rows*cols;i++){
  const index=(seed+i)%(rows*cols),from={r:Math.floor(index/cols),c:index%cols};
  for(const to of [{r:from.r+1,c:from.c},{r:from.r,c:from.c+1}]){
   const match=contact(state,from,to)[0];if(!match)continue;
   const candidates=match.cells.map(at=>sameCell(at,from)?to:sameCell(at,to)?from:at)
    .filter(at=>!state.crew.some(c=>c.status==='active'&&sameCell(c.at,at))&&!state.fixtures.some(f=>sameCell(f.at,at)));
   if(candidates.length)return pieceAt(state,candidates[seed%candidates.length]!)!.id;
  }
 }
 return null;
}

// Use the same orthogonal contact test as the engine. Cascades are deliberately
// excluded because gravity can change their location before they resolve.
export function previewHits(state:CampaignState,matches:Match[]){
 const impacts=state.fixtures.filter(f=>['ice','reactor','crate','comet'].includes(f.kind)&&
  matches.some(m=>touches(fixtureCells(f),m)));
 const effects=impacts.map(f=>{
  switch(f.kind){
   case 'ice':return f.hp===1?'thaw the ice':'chip the ice';
   case 'crate':return f.hp===1?'open the crate':'hit the crate';
   case 'reactor':return 'cool the reactor';
   case 'comet':return 'crack the comet';
  }
 });
 const unique=[...new Set(effects)];
 return {cells:impacts.flatMap(fixtureCells),message:unique.length>1?'Release to '+unique.join(' and ')+'.':null};
}

/** Display the first result under the finger. Intersections take precedence. */
export function firstMerge(matches:Match[],to:Pos){
 const junction=findJunctions(matches,to)[0];
 const group=junction??matches[0];
 if(!group)return null;
 const {cells,tier}=group;
 const at=junction?.pivot??cells.find(p=>sameCell(p,to))??cells[Math.floor(cells.length/2)]!;
 return {at,result:mergeResult(tier,cells.length),large:cells.length>=4};
}
