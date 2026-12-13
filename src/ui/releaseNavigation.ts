import {BETA_CAMPAIGN_IDS,getCampaignChapter} from '../campaign/catalog';
import type {CampaignLevel,MechanicId} from '../campaign/types';
import {CHAPTERS} from '../campaign/chapters';
import {selectBetaCampaignMission} from '../session/adapter';
import type {SaveStorage,SaveV2} from '../session/types';
import {loadExtras} from '../meta/extras';
import {pawsFor} from '../campaign/par';

const names:Record<MechanicId,string>={
 crates:'Crates',ice:'Ice',rovers:'Rover',reactors:'Reactor',comets:'Comet',exits:'Exits',waves:'Waves',
 moonwhales:'Whale',pups:'Pups',currents:'Drift',pirates:'Pirates',portals:'Portal',magnets:'Winch',
 bridges:'Bridge',shelter:'Home',gardens:'Garden',keys:'Keys',gravity:'Gravity',solar:'Sun',jelly:'Jelly',
 docks:'Dock',phase:'Gates',relays:'Relay',tethers:'Pair',repair:'Repair',rendezvous:'Ships'
};
type Filter='All'|'Combos'|'Unfinished';
export function missionLabel(level:CampaignLevel):string {
 const ids=level.mechanics.map(m=>m.id);
 if(ids.length===1&&ids[0]==='crates'&&level.crew.length)return 'Crew + Crates';
 if(ids.includes('ice')&&ids.includes('crates'))return 'Ice + Crates';
 return ids.map(id=>names[id]).join(' + ')||'Rescue';
}
/** The miniature is the real footprint. A single path keeps long chapters light. */
function miniature(level:CampaignLevel){
 const {cols,rows,mask,inactiveCells}=level.geometry;
 const path=mask.map((row,r)=>row.map((cell,c)=>cell&&!inactiveCells.some(p=>p.r===r&&p.c===c)?`M${c*5} ${r*5}h4v4h-4z`:'').join('')).join('');
 return `<svg class="mini-board" data-terrain="${level.mechanics.some(m=>m.id==='ice')?'ice':level.mechanics[0]?.id??'rescue'}" viewBox="0 0 ${cols*5-1} ${rows*5-1}" aria-hidden="true"><path fill="currentColor" d="${path}"/></svg>`;
}
export function matchesFilter(level:CampaignLevel,filter:Filter,completed:Set<number>){
 return filter==='All'||(filter==='Combos'?(level.mechanics.length>1||level.goals.length>1):!completed.has(level.id));
}
const arrow='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/></svg>';

export function openBetaMissionPicker(save:SaveV2,storage:SaveStorage,onSelected:()=>void,onBonus?:(chapter:number)=>void):void {
 const dialog=document.getElementById('panel') as HTMLDialogElement|null;
 if(!dialog)throw Error('Mission panel is unavailable');
 if(dialog.open)return;
 const completed=new Set(save.completedCampaignIds),current=save.active.kind==='campaign'?save.active.state.levelId:null;
 const extras=loadExtras(),paws=(id:number)=>{
  const best=extras.best[String(id)];
  return completed.has(id)&&best!==undefined?pawsFor(id,best,extras.assistedBest.includes(String(id))):0;
 };
 const done=BETA_CAMPAIGN_IDS.filter(id=>completed.has(id)).length;
 const filters:Filter[]=['All','Combos','Unfinished'];
 dialog.innerHTML=`<section class="mission-map" aria-label="Missions">
  <header class="map-sky">
   <div class="map-top"><h1>Missions</h1><span>✦ ${done.toLocaleString('en-US')} / 1,000</span><button class="close" aria-label="Close missions" autofocus>×</button></div>
   <div class="map-nav">
    <button class="map-arrow" aria-label="Previous constellation">${arrow}</button>
    <label class="map-choice"><small id="map-index"></small><strong id="map-title"></strong>
     <select aria-label="Choose constellation" id="mission-chapter">${CHAPTERS.map(ch=>`<option value="${ch.id}" ${ch.id===Math.ceil((current??1)/50)?'selected':''}>${ch.id}. ${ch.name} · ${ch.firstLevel}–${ch.lastLevel}</option>`).join('')}</select>
    </label>
    <button class="map-arrow" aria-label="Next constellation">${arrow}</button>
   </div>
   <div class="map-stats"><img alt="" src="/optimized/astronaut-wave.webp"><div id="chapter-progress" role="status"></div></div>
  </header>
  <div class="map-filters" aria-label="Filter missions">${filters.map(label=>`<button aria-pressed="${label==='All'}">${label}</button>`).join('')}</div>
  <div id="chapter-missions" aria-label="Choose a mission"></div>
  ${onBonus?'<button class="map-expeditions">✦ Daily &amp; challenges</button>':''}
  <p id="beta-mission-error" role="alert"></p></section>`;
 const root=dialog.querySelector<HTMLElement>('.mission-map')!;
 const selector=root.querySelector<HTMLSelectElement>('#mission-chapter')!;
 root.querySelector('.map-expeditions')?.addEventListener('click',()=>onBonus?.(Number(selector.value)));
 const grid=root.querySelector<HTMLElement>('#chapter-missions')!;
 const error=root.querySelector<HTMLElement>('#beta-mission-error')!;
 const arrows=root.querySelectorAll<HTMLButtonElement>('.map-arrow');
 let levels:CampaignLevel[]=[],filter:Filter='All',request=0,pending=false;
 root.querySelector('.close')!.addEventListener('click',()=>dialog.close());
 const renderGrid=()=>{
  const visible=levels.filter(level=>matchesFilter(level,filter,completed));
  grid.innerHTML=visible.map(level=>{
   const {id,geometry}=level,stars=paws(id),here=current===id,cleared=completed.has(id);
   const label=missionLabel(level),badge=cleared?(stars?`<span class="map-paws">${'<i></i>'.repeat(stars)}</span>`:'✓'):'';
   return `<button data-beta-mission="${id}" class="map-mission${cleared?' complete':''}" ${here?'aria-current="true"':''}
    aria-label="Mission ${id}, ${label}, ${geometry.rows} by ${geometry.cols}${cleared?', complete, '+stars+' paws':''}${here?', current':''}">
     <span class="map-num">${id}</span>${miniature(level)}
     <span class="map-label">${label}</span>${badge?`<span class="map-award" aria-hidden="true">${badge}</span>`:''}
   </button>`;
  }).join('')||`<p class="map-empty">${filter==='Unfinished'?'Constellation complete!':'No combinations in this constellation.'} Try the next constellation or tap All.</p>`;
  const here=grid.querySelector<HTMLElement>('[aria-current]');
  // Start on a whole row and leave context above the current mission.
  if(here){
   const row=here.offsetHeight+parseFloat(getComputedStyle(grid).rowGap);
   const above=Math.floor(grid.clientHeight/(row*3));
   grid.scrollTop=Math.max(0,here.offsetTop-above*row-parseFloat(getComputedStyle(grid).paddingTop));
  }else grid.scrollTop=0;
 };
 const renderChapter=async()=>{
  const version=++request,chapter=CHAPTERS[Number(selector.value)-1]!;
  levels=[];error.textContent='';grid.textContent='Loading missions…';
  arrows[0]!.disabled=chapter.id===1;arrows[1]!.disabled=chapter.id===CHAPTERS.length;
  root.querySelector('#map-index')!.textContent='Constellation '+chapter.id+' / '+CHAPTERS.length;
  root.querySelector('#map-title')!.textContent=chapter.name;
  const ids=BETA_CAMPAIGN_IDS.filter(id=>id>=chapter.firstLevel&&id<=chapter.lastLevel);
  const count=ids.filter(id=>completed.has(id)).length;
  root.querySelector('#chapter-progress')!.innerHTML=`<span>${count} / ${ids.length} cleared</span><span>${ids.reduce((sum,id)=>sum+paws(id),0)} / ${ids.length*3} paws</span><div><i style="width:${100*count/ids.length}%"></i></div>`;
  try{
   const chapterLevels=await getCampaignChapter(chapter.id);
   if(version!==request||!root.isConnected)return;
   // A resumed save may still be partway through an earlier layout.
   levels=chapterLevels.map(level=>level.id===current&&save.active.kind==='campaign'&&save.active.state.status==='playing'?save.active.state.level:level);
   renderGrid();
  }catch{if(version===request){grid.textContent='';error.textContent='Could not open these missions. Try switching constellations.';}}
 };
 selector.addEventListener('change',renderChapter);
 arrows.forEach((button,i)=>button.addEventListener('click',()=>{
  selector.selectedIndex+=i?1:-1;void renderChapter();
 }));
 const tabs=root.querySelectorAll<HTMLButtonElement>('.map-filters button');
 tabs.forEach((tab,i)=>tab.addEventListener('click',()=>{
  filter=filters[i]!;tabs.forEach(t=>t.setAttribute('aria-pressed',String(t===tab)));
  if(levels.length)renderGrid();
 }));
 grid.addEventListener('click',async e=>{
  const button=(e.target as Element).closest<HTMLButtonElement>('[data-beta-mission]');
  if(!button||pending)return;
  const id=Number(button.dataset.betaMission);
  // Returning to the currently visible mission should leave its moves intact.
  if(id===current&&save.active.kind==='campaign'&&save.active.state.status==='playing'){dialog.close();return;}
  pending=true;
  const controls=root.querySelectorAll<HTMLButtonElement|HTMLSelectElement>('button:enabled,select:enabled');
  controls.forEach(control=>control.disabled=true);
  error.textContent=`Loading mission ${id}…`;
  try{await selectBetaCampaignMission(save,storage,id);dialog.close();onSelected();}
  catch(cause){error.textContent=cause instanceof Error?cause.message:String(cause);controls.forEach(control=>control.disabled=false);pending=false;}
 });
 dialog.showModal();void renderChapter();
}
