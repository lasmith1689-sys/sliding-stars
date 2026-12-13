import {STATIONS} from './roster';
import {buildCost,buildableModules,canExpand,type StationState} from './station';
/** What the player needs next for their home station, in words short enough for a chip. */
export interface HomeProgress {ready:boolean;chip:string;line:string}
export function homeProgress(s:StationState):HomeProgress {
 if(s.stationsCompleted>=STATIONS.length)return {ready:false,chip:'Home',line:`Every room is built. ${s.totalRescued} crew call your stations home.`};
 if(canExpand(s))return {ready:true,chip:'Build!',line:buildableModules(s).includes('greenhouse')?'Greenhouse unlocked! Tap Build on the next mission.':'New room unlocked! Tap Build on the next mission.'};
 const need=buildCost(s),have=Math.min(s.stationRescued,need);
 if(have>=need&&!buildableModules(s).length)return {ready:false,chip:'★ VIP',line:'Rescue a ★ VIP guest to unlock your next room.'};
 const left=need-have;
 return {ready:false,chip:`${have}/${need}`,line:`${left} more rescue${left===1?'':'s'} until your next room at home.`};
}
