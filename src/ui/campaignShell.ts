import {musicEnabled,setMusic} from '../meta/worlds';
import {landingMission,stationTip} from '../campaign/engine/needs';
import {campaignVip} from '../meta/campaignVips';
import {vipById} from '../meta/roster';
import type {Tier} from '../core/types';
import {flightIcon} from './flightIcons';
import {starCount} from '../meta/shootingStars';
import type {CampaignSession} from '../session/campaignSession';
import type {CampaignState,CampaignGoal} from '../campaign/types';
import type {PowerUpKind} from '../core/powerups';
import {POWER_UP_COST} from '../core/powerups';
import type {CampaignLayout} from '../render/layout';
import {basicCoachCopy,phaseCoachCopy,gravityCoachCopy,keyCoachCopy,gardenCoachCopy,shelterCoachCopy,bridgeCoachCopy,portalCoachCopy,futureWaveCopy,evacuationCopy,waveCoachCopy,moonwhaleCoachCopy,pupCoachCopy,currentCoachCopy,pirateCoachCopy,solarCoachCopy,dockCoachCopy} from './campaignCoach';
import {relayCoachCopy,magnetCoachCopy,tetherCoachCopy,repairCoachCopy,rendezvousCoachCopy} from './campaignCoach';
import {terrainArtName,terrainName} from '../campaign/terrainLabels';
import {campaignGuideTopics,crewOxygenDescription} from './campaignGuide';
import {homeProgress} from '../meta/stationProgress';
import {missionPar} from '../campaign/par';
import {winHeadline,winLine} from './pepperTalk';
export interface WinSummary {levelId:number;moves:number;par:number|null;paws:1|2|3;bestPaws:1|2|3;credits:number;rescued:number}
const names:Record<CampaignGoal['type'],string>={homeCrew:'Crew home',recoverSupplies:'Crates',evacuate:'Evacuated',guideCreatures:'At nursery',transferCreatures:'Transferred',interceptDrones:'Intercepted',restoreInfrastructure:'Restored',growDeliverHarvest:'Delivered',simultaneousDepartures:'Departed together'};
function goalName(state:CampaignState,goal:CampaignGoal){
 if(goal.type==='recoverSupplies'&&state.level.mechanics.some(m=>m.id==='magnets'))return 'Supplies';
 if(goal.type!=='homeCrew')return names[goal.type];
 if(landingMission(state))return 'Rescued';
 if(state.level.mechanics.some(m=>m.id==='docks'))return 'Boarded';
 if(state.level.mechanics.some(m=>m.id==='solar'||m.id==='relays'))return 'Reach HOME';
 return 'At station';
}
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const boosters={demo:'Demolition',tractor:'Tractor',wormhole:'Shuffle'};
type Actions={hint:()=>void;restart:()=>void;next:()=>Promise<void>;retrySave?:()=>Promise<void>;power:(kind:PowerUpKind)=>void;preferences:()=>void;home?:()=>void;skipCelebration?:()=>void};
export class CampaignShell {
 readonly root=document.getElementById('ui')!;readonly dialog=document.getElementById('panel') as HTMLDialogElement;
 selected:PowerUpKind|null=null;private message:string|null=null;
 constructor(readonly game:CampaignSession,private actions:Actions,private previewMode:boolean){
  this.root.classList.add('campaign-ui');
  this.root.innerHTML=`
  <header class="campaign-header">
   <div class="campaign-top">
    <button id="campaign-home-chip" hidden></button>
    <span id="campaign-level"></span>
    <span id="campaign-coins"></span>
   </div>
   <div class="campaign-mission">
    <div id="campaign-goals"></div>
    <div class="campaign-turns" id="campaign-turns"></div>
   </div>
   <div id="campaign-waves"></div><div id="campaign-status" role="status"></div>
  </header>
  <div class="campaign-watch" aria-hidden="true" hidden>
   ${['orbit-1','orbit-2','orbit-3','orbit-4','orbit-5','home'].map(name=>`<img src="/optimized/${name}.webp" alt="">`).join('')}
  </div>
  <footer class="campaign-footer">
   <div class="coach-row"><img class="coach-pepper" src="/optimized/pepper.webp" alt=""><div id="campaign-coach" aria-live="polite"></div></div>
   <div class="campaign-controls">
    <button id="campaign-hint">${flightIcon('hint')}Hint</button>
    <button id="campaign-supplies">${flightIcon('supplies')}Supplies<span id="star-count"></span></button>
    <button id="campaign-guide">${flightIcon('guide')}Guide</button>
    <button id="campaign-result"></button>
   </div>
   <div id="campaign-save" role="status"></div>
  </footer>`;
  this.root.querySelector('#campaign-supplies')!.addEventListener('click',()=>{
   if(this.selected){this.selected=null;this.preview(null);this.update();}
   else this.supplies();
  });
  this.root.querySelector('#campaign-hint')!.addEventListener('click',actions.hint);this.root.querySelector('#campaign-guide')!.addEventListener('click',()=>this.guide());this.root.querySelector('#campaign-result')!.addEventListener('click',()=>this.state.status==='playing'?this.actions.restart():this.result());
  if(actions.home){const chip=this.root.querySelector<HTMLButtonElement>('#campaign-home-chip');if(chip){chip.hidden=false;chip.addEventListener('click',()=>actions.home!());}}
  this.dialog.addEventListener('cancel',e=>{e.preventDefault();if(this.dialog.dataset.savePending!=='true')this.dialog.close();});this.update();
 }
 get state():CampaignState {const active=this.game.save.active;if(active.kind!=='campaign')throw Error('Campaign UI requires campaign state');return active.state;}
 layout(layout:CampaignLayout){this.root.classList.toggle('campaign-compact',layout.compact);this.root.style.setProperty('--campaign-top',`${layout.topBand}px`);this.root.style.setProperty('--campaign-bottom',`${layout.bottomBand}px`);
  // Keep a visual merge ladder in the space above shorter boards.
  const watch=this.root.querySelector<HTMLElement>('.campaign-watch');if(watch){const room=layout.originY-10-layout.topBand;watch.hidden=layout.compact||room<50;watch.style.top=`${layout.originY-12}px`;watch.style.setProperty('--watch-size',`${Math.round(Math.min(34,room-4))}px`);}}
 /** Explicit feedback survives refreshes; null returns ownership to contextual guidance. */
 preview(text:string|null){
  this.root.querySelector('.campaign-watch .growing')?.classList?.remove('growing');
  this.message=text||null;this.renderCoach();
 }
 forecast(result:Tier|'station',large=false,combo:string|null=null){
  this.preview(combo??(result==='station'?(!this.state.crew.length&&!this.state.arrivals.length?'Release to form a fixed moon.':'Release to build a station!'):
   large?`Double upgrade to ${terrainName(result).toLowerCase()}!`:
   `Release to grow a ${terrainName(result).toLowerCase()}.`));
  this.root.querySelector(`.campaign-watch img:nth-child(${result==='station'?6:result})`)?.classList.add('growing');
 }
 private renderCoach(){const active=this.game.save.active;
  const practiceHelp=active.kind==='campaign'&&active.events.some(e=>e.type==='jelly'&&e.phase==='practice-assisted')?'Practice help: the jelly loosened a coating to reopen a route home.':active.kind==='campaign'&&active.events.some(e=>e.type==='jelly'&&e.phase==='practice-waited')?'Practice help: the jelly waited to keep a route home open.':null;
  this.root.querySelector('#campaign-coach')!.textContent=this.message??practiceHelp??rendezvousCoachCopy(this.state)??repairCoachCopy(this.state)??tetherCoachCopy(this.state)??relayCoachCopy(this.state)??magnetCoachCopy(this.state)??phaseCoachCopy(this.state)??dockCoachCopy(this.state)??solarCoachCopy(this.state)??gravityCoachCopy(this.state)??keyCoachCopy(this.state)??gardenCoachCopy(this.state)??shelterCoachCopy(this.state)??bridgeCoachCopy(this.state)??portalCoachCopy(this.state)??pirateCoachCopy(this.state)??currentCoachCopy(this.state)??pupCoachCopy(this.state)??moonwhaleCoachCopy(this.state)??waveCoachCopy(this.state)??evacuationCopy(this.state)??basicCoachCopy(this.state)??(this.state.levelId===2&&this.state.turn===0?'Match three cyan tiles to land the astronaut. Three bonus stars earn a free Tractor.':
   this.state.levelId===1?'Line up three flowers to build a station beside the astronaut.':
   landingMission(this.state)?'Match the tile under an astronaut. Green ground or flowers complete their rescue.':
   stationTip(this.state));
  const label=this.root.querySelector<HTMLElement>('#campaign-coach')!;
  label.classList?.toggle('long',(label.textContent?.length??0)>110);
 }
 starBank(){
  const box=this.root.getBoundingClientRect(),badge=this.root.querySelector('#star-count')!.getBoundingClientRect();
  return {x:badge.left-box.left+badge.width/2,y:badge.top-box.top+badge.height/2};
 }
 lockControls(){this.root.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.disabled=true);}
 supplies(){
  const {wallet,rewardLedger}=this.game.save;
  const info={demo:'Remove one unoccupied tile.',tractor:'Pull nearby crew onto safe ground.',wormhole:'Mix up the terrain for a new move.'};
  const countStars=starCount(rewardLedger)%3;
  this.panel('Rescue supplies',`<div class="bonus-strip"><img src="/optimized/pepper-wag.webp" alt=""><div><strong>Catch three stars</strong><span class="star-slots" aria-label="${countStars} of 3 stars">${[0,1,2].map(i=>`<i class="${i<countStars?'caught':''}">★</i>`).join('')}</span><p>Match a gold star to collect it. Three earn a free Tractor. One per mission from Mission 2.</p></div></div>
   <div class="balance"><strong>Your kit</strong><span>✦ ${wallet.coins.toLocaleString('en-US')} credits</span></div>
   ${(Object.keys(boosters) as PowerUpKind[]).filter(kind=>kind!=='tractor'||this.state.crew.some(c=>c.status==='active')).map(kind=>{
     const count=wallet.inventory[kind];
     return `<button class="wide supply-option" data-use="${kind}"><span class="supply-art">${flightIcon(kind)}</span><span><b>${boosters[kind]}</b><small>${info[kind]}</small></span><strong>${count?`Use · ${count}`:`Buy ✦${POWER_UP_COST[kind]}`}</strong></button>`;
   }).join('')}<p class="kit-note">Supplies cost no moves. Using one caps this mission at two paws.</p>`,()=>{
    this.dialog.querySelectorAll<HTMLButtonElement>('[data-use]').forEach(b=>b.addEventListener('click',()=>{
     this.dialog.close();this.actions.power(b.dataset.use as PowerUpKind);
    }));
   });
 }
 update(){const state=this.state,save=this.game.save;
  this.root.querySelector('#campaign-level')!.textContent=`${this.previewMode?'Preview':'Mission'} ${state.levelId}`;
  const coins=this.root.querySelector('#campaign-coins')!;
  coins.textContent=save.wallet.coins.toLocaleString('en-US');
  coins.classList?.toggle('large',save.wallet.coins>=100000);
  this.root.querySelector('#campaign-supplies')!.classList?.toggle('armed',!!this.selected);
  const stars=this.root.querySelector<HTMLElement>('#star-count')!;
  stars.textContent=state.levelId===1?'':`★ ${starCount(save.rewardLedger)%3}/3`;
  this.root.classList.toggle?.('still',save.preferences.reducedMotion);
  this.root.querySelector('#campaign-goals')!.innerHTML=state.level.goals.slice(0,2).map(goal=>{const done=state.goalProgress.find(g=>g.goalId===goal.id)?.completedIds.length??0,target=goal.eligible.type==='ids'?goal.eligible.ids.length:goal.eligible.target;return goal.type==='homeCrew'?`<span class="goal-crew" aria-label="${goalName(state,goal)} ${done} of ${target}"><img src="/optimized/astronaut.webp" alt="">${goalName(state,goal)} <b>${done}/${target}</b></span>`:`<span>${goalName(state,goal)} <b>${done}/${target}</b></span>`;}).join('');
  const stationIcon=this.root.querySelector<HTMLElement>('.campaign-watch img:nth-child(6)');
  if(stationIcon)stationIcon.hidden=!state.crew.length&&!state.arrivals.length;
  const par=missionPar(state.levelId);
  this.root.querySelector('#campaign-turns')!.innerHTML=`<b>${state.movesRemaining??state.turn}</b><span>${state.movesRemaining===null?(par===null||this.previewMode?'MOVES MADE':`MOVES <i class="campaign-par">PAR ${par}</i>`):'MOVES LEFT'}</span>`;
  const home=homeProgress(save.station),chip=this.root.querySelector<HTMLButtonElement>('#campaign-home-chip')!;
  if(chip?.classList){chip.innerHTML=`<img src="/optimized/station-core.webp" alt="">${esc(home.chip)}`;chip.classList.toggle('ready',home.ready);chip.setAttribute('aria-label',`Visit home station. ${home.line}`);}
  const crewDone=state.crew.length>0&&state.crew.every(c=>c.status==='housed'||c.status==='evacuated')&&!state.arrivals.some(a=>a.status==='pending');
  const nextTask=crewDone&&state.fixtures.some(f=>f.kind==='crate')?'Crew rescued. Finish opening crates.':null;
  this.root.querySelector('#campaign-waves')!.textContent=nextTask??futureWaveCopy(state)??(state.level.metadata.failurePolicy==='no-failure'?(state.level.mechanics.some(m=>m.id==='jelly')?'Practice flight · jelly keeps a route home open':'Practice flight · take as many moves as you need'):(state.levelId<=2?'Oxygen counts moves, not seconds':
    landingMission(state)?'Land on green or flowers':!state.crew.length&&!state.arrivals.length&&state.pieces.some(p=>p.kind==='station')?'Moons stay fixed':''
   ));
  this.root.querySelector('#campaign-status')!.textContent=state.status==='won'?'All mission goals complete':state.status==='lost'?'Another route awaits · Try again':this.game.locked?'Resolving your move…':'';
  this.root.querySelector('#campaign-save')!.textContent=this.game.saveError?'Saving unavailable · keep the app open':'';
  this.root.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.disabled=this.game.locked||state.status==='won');
  (this.root.querySelector('#campaign-hint') as HTMLButtonElement).disabled=this.game.locked||state.status!=='playing';
  (this.root.querySelector('#campaign-supplies') as HTMLButtonElement).disabled=this.game.locked||state.status!=='playing';
  this.root.querySelector('#campaign-result')!.innerHTML=flightIcon('restart')+(state.status==='won'?'Done':state.status==='lost'?'Try again':'Restart');
  this.renderCoach();
 }
 /** Pepper bounces beside the coaching line whenever a move lands. */
 cheer(){const pepper=this.root.querySelector('.coach-pepper');if(!pepper?.classList)return;pepper.classList.remove('bounce');void (pepper as HTMLElement).offsetWidth;pepper.classList.add('bounce');}
 celebrate(win?:WinSummary){
  if(this.root.querySelector('.mission-complete'))return;
  this.dialog.close();
  const card=document.createElement('div');card.className='mission-complete';card.setAttribute('role','status');
  if(!win)card.innerHTML='<div><img src="/optimized/pepper.webp" alt="Happy Pepper"><h1>Mission complete!</h1><p>Lovely work!</p><span>Flying to your next mission…</span></div>';
  else{
   const home=homeProgress(this.game.save.station);
   const supplies=this.state.level.goals.every(g=>g.type==='recoverSupplies');
   const title=win.rescued?winHeadline(win.levelId):supplies?'Supplies recovered!':'Mission complete!';
   const line=win.rescued?winLine(win.levelId,win.paws):supplies?(this.state.level.mechanics.some(m=>m.id==='magnets')?'All the supplies reached their destination!':'Pepper helped unpack the supplies.'):'Great work, Commander!';
   const crew=this.state.crew.filter(c=>c.status==='housed'||c.status==='evacuated').slice(0,6)
    .map((c,i)=>{
      const id=campaignVip(win.levelId,c.vipId),vip=id?vipById(id):null;
      return `<img style="animation-delay:${.12+i*.1}s" src="/optimized/${vip?'vip-'+vip.id:'astronaut-wave'}.webp" alt="${vip?esc(vip.name):'Crew member'}">`;
    }).join('');
   const paws=[1,2,3].map(i=>`<img class="paw${i<=win.paws?' earned':''}" style="animation-delay:${.25+i*.22}s" src="/optimized/paw-print.webp" alt="">`).join('');
   card.innerHTML=`<div class="paws-${win.paws}"><span class="pepper-stage"><img class="win-pepper" src="/optimized/${win.paws===3?'pepper-zoom':win.paws===2?'pepper-wag':'pepper'}.webp" alt="Happy Pepper"></span><h1>${esc(title)}</h1><div class="paws" role="img" aria-label="${win.paws} of 3 paws">${paws}</div><p>${esc(line)}</p><div class="welcome-crew">${crew}</div><div class="win-stats"><span><b>${win.moves}</b> move${win.moves===1?'':'s'}${win.par===null?'':` · par ${win.par}`}</span>${win.credits?`<span><b>${win.credits}</b> earned</span>`:''}${win.rescued?`<span><b>${win.rescued}</b> rescued</span>`:''}</div><p class="win-home${home.ready?' ready':''}">${win.levelId%10===0?'✦ Circuit '+win.levelId+' unlocked in Missions':'⌂ '+esc(home.line)}</p><span>Flying to your next mission… tap to go now</span></div>`;
   card.addEventListener('click',()=>this.actions.skipCelebration?.());
  }
  this.root.append(card);
 }
 clearCelebration(){this.root.querySelector('.mission-complete')?.remove();}
 /** The card stays up while the next mission loads, so there is no bare flash between missions. */
 async advance(){await this.actions.next();}
 advanceFailed(error:unknown){this.root.querySelector('.mission-complete')?.remove();this.panel('Let’s save your rescue',`<p>${esc(error instanceof Error?error.message:String(error))}</p><button class="primary wide" id="retry-next">Retry saving & fly on</button>`,()=>{this.dialog.dataset.savePending='true';this.dialog.querySelector('.close')?.remove();this.dialog.querySelector('#retry-next')!.addEventListener('click',()=>{this.dialog.close();void this.advance().catch(e=>this.advanceFailed(e));});});}
 panel(title:string,body:string,setup?:()=>void){if(this.game.locked)return;this.dialog.innerHTML=`<div class="panel-inner flight-panel"><div class="panel-heading"><h1>${esc(title)}</h1><button class="close" aria-label="Close panel">×</button></div>${body}</div>`;this.dialog.querySelector('.close')!.addEventListener('click',()=>this.dialog.close());if(!this.dialog.open)this.dialog.showModal();setup?.();}
 guide(){const prefs=this.game.save.preferences,state=this.state,topics=campaignGuideTopics(state);
  const rescue=state.level.goals.some(g=>g.type==='homeCrew');
  const objective=landingMission(state)?'Match the tile under each astronaut. Reaching green ground or flowers completes their rescue. A station can also rescue them on any side.':
   state.actors.some(a=>a.kind==='dock')?'Wait on the safe BOARD square to board the visiting shuttle.':
   state.level.mechanics.some(m=>m.id==='solar'||m.id==='relays')?'Activate HOME and bring the crew onto its marked tile.':
   state.level.mechanics.some(m=>m.id==='rendezvous')?'Slide each occupied ship to its numbered pad. Both must be ready together.':
   rescue?'Bring each astronaut to any side of the station. Green ground stops the oxygen clock while they wait.':
   state.fixtures.some(f=>f.kind==='crate')?'Match tiles beside a crate to remove one hit. Open every crate. Moons stay fixed.':'Follow the destination markers for this mission.';
  const goals=state.level.goals.map(goal=>`<li>${goalName(state,goal)} <b>${state.goalProgress.find(g=>g.goalId===goal.id)?.completedIds.length??0}/${goal.eligible.type==='ids'?goal.eligible.ids.length:goal.eligible.target}</b></li>`).join('');
  this.panel('Your flight guide',`<div class="guide-welcome"><img src="/optimized/commander.webp" alt="Commander Zena"><div><h2>This mission</h2><ul>${goals}</ul></div></div><p class="guide-reassurance">Take your time. Clocks count moves, not seconds. You can retry freely.</p><h2>Slide, grow, rescue</h2><ol class="guide-steps"><li>Drag one tile onto its neighbor to match <b>three equal terrains</b>. The match grows into the next terrain. Hold a slide to preview it. White marks the new tile. Gold outlines show which obstacles it hits.</li><li>Four or more blue, purple or cyan tiles jump two steps. Chain matches in one slide for 20, then 40, then 60 extra credits. Each new chain depth pays once per mission, up to 100 per link.</li><li>${objective}</li></ol><div class="terrain-chain">${['orbit-1','orbit-2','orbit-3','orbit-4','orbit-5','home'].slice(0,!state.crew.length&&!state.arrivals.length?5:6).map((name,i)=>`<div><img src="/optimized/${name}.webp" alt=""><span>${['Void','Debris','Platform','Biosphere','Habitat','Station'][i]}</span></div>`).join('')}</div><p class="quiet">Three flowers or four greens make a fixed ${!state.crew.length&&!state.arrivals.length?'moon':'station'}. Invalid slides cost no moves. ${state.pieces.some(p=>p.kind==='pod')?'An occupied shuttle flies one square per move. An empty shuttle can swap only when the other tile makes a match.':''}</p>${topics.length?`<h2>On this board</h2>${topics.map(t=>`<section class="guide-topic" data-guide-topic="${esc(t.id)}"><h3>${esc(t.title)}</h3><p>${esc(t.body)}</p></section>`).join('')}`:''}<div class="settings"><label>Reduced motion<input id="campaign-motion" type="checkbox" ${prefs.reducedMotion?'checked':''}></label><label>Sound on<input id="campaign-sound" type="checkbox" ${prefs.sound?'checked':''}></label><label>Constellation music<input id="music" type="checkbox" ${musicEnabled()?'checked':''}></label></div><details class="guide-supplies"><summary>Optional rescue supplies</summary><p>${this.game.save.wallet.coins} credits. Every mission has a winning route without supplies. Charges cost no moves.</p>${(Object.keys(boosters) as PowerUpKind[]).filter(kind=>kind!=='tractor'||state.crew.some(c=>c.status==='active')).map(kind=>`<button class="wide" data-campaign-power="${kind}">${boosters[kind]} - ${this.game.save.wallet.inventory[kind]?`${this.game.save.wallet.inventory[kind]} owned`:`buy for ${POWER_UP_COST[kind]}`}</button>`).join('')}</details><p class="quiet">Your progress stays on this device.</p>`,()=>{
   this.dialog.querySelector('#music')?.addEventListener('change',e=>{setMusic((e.target as HTMLInputElement).checked);this.actions.preferences();});
   for(const [id,key] of [['campaign-motion','reducedMotion'],['campaign-sound','sound']] as const)this.dialog.querySelector(`#${id}`)!.addEventListener('change',e=>{this.game.updatePreferences({[key]:(e.target as HTMLInputElement).checked});this.actions.preferences();this.update();});
   this.dialog.querySelectorAll<HTMLButtonElement>('[data-campaign-power]').forEach(b=>b.addEventListener('click',()=>{this.dialog.close();this.actions.power(b.dataset.campaignPower as PowerUpKind);}));
   if(this.actions.home){
    const home=document.createElement('button');home.className='wide';home.textContent='Visit home station';home.id='campaign-home';
    home.addEventListener('click',()=>{this.dialog.close();this.actions.home!();});
    this.dialog.querySelector('.guide-welcome')!.after(home);
   }
  });
  if(this.game.saveError&&this.actions.retrySave){
   const retry=document.createElement('button');retry.className='primary wide';retry.textContent='Retry saving progress';
   retry.addEventListener('click',async()=>{retry.disabled=true;try{await this.actions.retrySave!();retry.textContent='Progress saved';}catch{retry.textContent='Save unavailable - tap to retry';retry.disabled=false;}});
   this.dialog.querySelector('.panel-heading')!.after(retry);
  }
  const solar=state.fixtures.find(f=>f.kind==='solar');
  if(solar)this.dialog.querySelector('[data-guide-topic="solar"]')?.insertAdjacentHTML('beforeend',`<p><img src="/optimized/${terrainArtName(solar.tier)}.webp" alt="Requested ${terrainName(solar.tier)} terrain" style="width:42px;height:42px;vertical-align:middle;margin-right:8px;border:2px solid #ffd278;border-radius:7px">Needs <b>${terrainName(solar.tier)}</b>: ${solar.charge}/${solar.quota} filled.</p>`);
  const crew=state.crew.filter(c=>c.status==='active');
  if(crew.length)this.dialog.querySelector('.panel-inner')!.insertAdjacentHTML('beforeend',`<details><summary>Crew needing help - ${crew.length}</summary>${crew.map((c,i)=>`<p><b>Explorer ${i+1}</b> - row ${c.at.r+1}, column ${c.at.c+1}<br>Oxygen: ${esc(crewOxygenDescription(state,c))}<br>Home request: ${c.shelterMoves===null?'no countdown':`${c.shelterMoves} moves`}</p>`).join('')}</details>`);
 }
 result(){const won=this.state.status==='won';this.panel(won?'A little closer to home':'Another route awaits',`<img class="result-portrait" src="/optimized/${won?'pepper':'commander'}.webp" alt="${won?'Pepper':'Commander Zena'}"><p class="lead">${won?'Your mission goals are complete.':'Try a different route. There is no wait to retry.'}</p><p>${this.game.saveError?'Progress could not be saved. Keep the app open.':'Your progress is saved.'} Credits and owned supplies are kept.</p><button class="primary wide" id="campaign-continue">${won?'Next mission →':'Try again'}</button><button class="secondary wide" id="campaign-replay">Replay this mission</button>`,()=>{
   this.dialog.querySelector('#campaign-continue')!.addEventListener('click',()=>{this.dialog.close();if(won)void this.actions.next().catch(e=>this.panel('Mission preparation paused',`<p>${esc(String(e instanceof Error?e.message:e))}</p>`));else this.actions.restart();});
   this.dialog.querySelector('#campaign-replay')!.addEventListener('click',()=>{this.dialog.close();this.actions.restart();});
  });}
}
