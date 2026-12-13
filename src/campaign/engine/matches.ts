import type {Tier} from '../../core/types';
import { findMatchesInBoard } from '../../core/match';
import type { CampaignState } from '../types';
import { activeCell } from './geometry';
import { actorAt,blocksMatch,pieceAt } from './occupancy';

export function terrainMatches(state:CampaignState){
  return findMatchesInBoard(state.geometry.rows,state.geometry.cols,(r,c)=>{
    const at={r,c},piece=pieceAt(state,at);
    return activeCell(state.geometry,at)&&!blocksMatch(state,at)&&actorAt(state,at)?.kind!=='tether'&&piece?.kind==='tile'?piece.tier:null;
  });
}

/** Straight lines and junctions follow the same size thresholds (a junction has at least five cells). */
export function mergeResult(tier:Tier,count:number):Tier|'station' {
 if(tier===5||tier===4&&count>=4)return 'station';
 return (tier+(count>=4?2:1)) as Tier;
}
