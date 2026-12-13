import {world,musicEnabled} from './meta/worlds';
import {outfit} from './meta/expeditions';
import {earnedChain} from './meta/chain';
import {expeditions} from './ui/expeditions';
import {shuttleTip} from './ui/campaignCoach';
import {stationTip} from './campaign/engine/needs';
import {flightIcon} from './ui/flightIcons';
import {shootingStar,starCount,contact,firstMerge,previewHits} from './meta/shootingStars';
import {Assets,Container,type Texture} from 'pixi.js';
import {createApp} from './render/app';
import {loadTextures} from './render/textures';
import {addBackground} from './render/background';
import {CampaignBoard} from './render/campaign/board';
import {CampaignAnimator} from './render/campaign/animator';
import {makeScene} from './render/campaign/snapshot';
import {CampaignInput,directionHint,actionBetween} from './input/campaign';
import {swipeFrame} from './input/campaignDrag';
import {MissionCompletion} from './ui/missionCompletion';
import type {Pos} from './core/types';
import {hintPositionKey} from './campaign/hints';
import {detourHint} from './advice/detourHint';
import {getRouteHint} from './campaign/hintRoutes';
import {transition} from './campaign/engine/turn';
import type {CampaignAction} from './campaign/types';
import {CampaignShell} from './ui/campaignShell';
import type {CampaignSession} from './session/campaignSession';
import {advanceToCampaign} from './session/adapter';
import type {SaveStorage,LevelProvider} from './session/types';
import {flushStorage} from './session/nativeStorage';
import {openBetaMissionPicker} from './ui/releaseNavigation';
import {BETA_CAMPAIGN_IDS} from './campaign/catalog';
import {showStation} from './render/station';
import {canExpand} from './meta/station';
import {initTweens} from './render/tween';
import {campaignVip} from './meta/campaignVips';
import {Sfx} from './audio/sfx';
import {Juice} from './render/campaign/juice';
import {loadExtras,recordFinish,saveExtras} from './meta/extras';
import {missionPar,pawsFor} from './campaign/par';
import type {WinSummary} from './ui/campaignShell';
export async function bootCampaign(game:CampaignSession,storage:SaveStorage,provider:LevelProvider,previewMode:boolean){
 const state=()=>{const active=game.save.active;if(active.kind!=='campaign')throw Error('Wrong session');return active.state;};
 const {app,layers}=await createApp(),background=new Container();layers.board.addChild(background);
 const original={w:app.screen.width,h:app.screen.height},textures=await loadTextures(app,160,true),board=new CampaignBoard(app,layers,textures,makeScene(state()),()=>game.save.preferences.reducedMotion||document.hidden,id=>campaignVip(state().levelId,id),()=>world(state().levelId),()=>outfit(game.save.rewardLedger,0));
 const sky=await Assets.load<Texture>('/optimized/orbit-sky.webp').catch(()=>undefined);
 const changeWorld=addBackground(app,background,()=>game.save.preferences.reducedMotion||document.hidden,sky);
 initTweens(app);const animator=new CampaignAnimator(board,()=>game.save.preferences.reducedMotion);
 let presentation=0,pointerId:number|null=null;
 // Sound starts on for a first visit; the Guide's switch is respected ever after.
 let extras=loadExtras();
 if(!extras.soundDefaulted){extras={...extras,soundDefaulted:true};saveExtras(extras);if(!game.save.preferences.sound&&!game.locked)game.updatePreferences({sound:true});}
 // Keep effects separate from permanent board markers. Detached tweens finish
 // independently and can never paint over a restarted or newly loaded board.
 const effects=new Container();layers.fx.addChild(effects);
 const sfx=new Sfx(()=>game.save.preferences.sound),juice=new Juice({layer:effects,moon:()=>!state().crew.length&&!state().arrivals.length,bank:()=>shell.starBank(),width:()=>app.screen.width,center:p=>board.cellCenter(p),tileSize:()=>board.layout.tileSize,reduced:()=>game.save.preferences.reducedMotion,sfx});
 const scenery=()=>{changeWorld(state().levelId);sfx.setWorld(state().levelId);};
 scenery();
 let starId:string|null=null;
 const stars=()=>{starId=shootingStar(state(),game.save.rewardLedger);board.markStar(starId);};
 animator.onGroup=(group,index)=>{
  juice.group(group,index);
  const hit=group.find(e=>e.type==='merge'&&starId&&e.pieceIds.includes(starId));
  if(hit?.type==='merge'&&caughtStar)juice.catchStar(hit.at,starCount(game.save.rewardLedger)%3===0);
 };
 let caughtStar=false;
 const winSummary=():WinSummary=>{
  const s=state(),moves=s.turn,assisted=game.save.activeAssisted,paws=pawsFor(s.levelId,moves,assisted);
  if(!previewMode){extras=recordFinish(extras,s.levelId,moves,assisted);saveExtras(extras);}
  const key=String(s.levelId),best=extras.best[key]??moves;
  [0,1,2].slice(0,paws).forEach(i=>setTimeout(()=>{if(state()===s&&s.status==='won')sfx.play('paw',i*2);},470+i*220));
  return {levelId:s.levelId,moves,par:missionPar(s.levelId),paws,bestPaws:pawsFor(s.levelId,best,extras.assistedBest.includes(key)),credits:s.points+earnedChain(game.save.rewardLedger,s.levelId,game.save.attempts[String(s.levelId)]?.started??1),rescued:s.crew.filter(c=>c.status==='housed'||c.status==='evacuated').length};
 };
 let dragOrigin:{at:Pos;x:number;y:number;axis:'h'|'v'|null}|null=null;
 let completion:MissionCompletion|undefined;
 let nativeActive=true,pageActive=true,homeOpen=false;
 const hintVisited=new Set([hintPositionKey(state())]);
 const checkCompletion=()=>completion?.update(String(state().levelId),state().status==='won',!homeOpen&&!game.locked&&!document.hidden&&nativeActive&&pageActive);
 const diagnostics=()=>{if(import.meta.env.DEV&&previewMode){const expected=makeScene(state()).entityPositions,rendered=board.renderedEntityPositions;
  app.canvas.dataset.campaignLayout=JSON.stringify(board.layout);app.canvas.dataset.campaignTurn=String(state().turn);app.canvas.dataset.campaignLocked=String(game.locked);
  app.canvas.dataset.campaignSynchronized=String(Object.keys(expected).length===Object.keys(rendered).length&&Object.entries(expected).every(([id,p])=>rendered[id]&&Math.abs(rendered[id]!.r-p.r)<.00001&&Math.abs(rendered[id]!.c-p.c)<.00001));
 }};
 const dispatch=async(action:CampaignAction)=>{
  if(homeOpen)return;
  const count=starCount(game.save.rewardLedger);
  const result=game.dispatch(action);if(!result)return;if(!result.accepted){sfx.play('reject');shell.preview(result.rejection??'Try another neighboring tile.');return;}
  effects.removeChildren();caughtStar=starCount(game.save.rewardLedger)>count;juice.begin(game.chainBonuses);shell.cheer();
  hintVisited.add(hintPositionKey(result.state));if(hintVisited.size>32)hintVisited.delete(hintVisited.values().next().value!);
  const token=++presentation;shell.selected=null;input.cancel();board.hint(null);shell.preview(null);shell.lockControls();diagnostics();
  try{await Promise.all([animator.play(result.events,makeScene(result.state)),flushStorage(storage).catch(error=>{game.saveError=String(error);})]);}
  catch(error){console.error('Board animation interrupted',error);animator.cancel();board.sync(makeScene(state()));}
  finally{if(token===presentation){stars();game.finishPresentation();shell.preview(null);shell.update();diagnostics();if(state().status==='won')sfx.play('win');checkCompletion();}}
 };
 const input=new CampaignInput(state,()=>homeOpen||game.locked||shell.dialog.open,a=>{void dispatch(a);});
 const recover=()=>{effects.removeChildren();presentation++;if(pointerId!==null||game.locked)shell.preview(null);input.cancel();pointerId=null;dragOrigin=null;animator.cancel();board.sync(makeScene(state()));stars();game.finishPresentation();if(homeOpen)game.locked=true;shell.update();diagnostics();checkCompletion();};
 let hintRequest=0;
 const hint=()=>{shell.selected=null;shell.update();void showHint();};
 const showHint=async()=>{
  const request=++hintRequest,snapshot=state(),generation=presentation;
  const route=await getRouteHint(snapshot);
  // Loading a chapter must never paint a stale hint over a new move or dialog.
  if(request!==hintRequest||state()!==snapshot||generation!==presentation||game.locked||pointerId!==null||shell.dialog.open||document.hidden)return;
  const stale=()=>request!==hintRequest||state()!==snapshot||generation!==presentation||game.locked||pointerId!==null||shell.dialog.open||document.hidden;
  const action=route??await detourHint(snapshot,hintVisited,stale);if(stale())return;
  if(!action){shell.preview('No safe suggestion found. You can try another route or restart freely.');return;}
  const preview=transition(state(),action),cargo=preview.events.flatMap(e=>e.type==='remove'&&e.reason==='departure'&&e.piece.kind==='cargo'?[e.piece]:[]),departures=cargo.map(p=>p.destinationId),gravity=preview.events.filter(e=>e.type==='gravity');
  board.hint(action,departures);const direction=directionHint(action),instruction=action.type==='translate'?`Move the tethered pair ${direction.word.toLowerCase()} onto the glowing cells`:`Slide ${direction.word.toLowerCase()} between the glowing tiles`;shell.preview(state().levelId===1?'Slide the purple rocks right to line up three flowers and build a station.':`${instruction}${gravity.length?` · Gravity next: ${gravity.map(e=>e.after).join(' then ')}`:cargo.some(p=>p.passengerIds.length)?' to evacuate safely':departures.length?' to deliver the supplies':state().levelId===1?' to join three habitats':''}.`);
 };
 const saveNow=async()=>{const result=game.persist();if(!result.ok)throw Error(result.error);await flushStorage(storage);game.saveError=null;shell.update();};
 const saveInBackground=()=>{void flushStorage(storage).catch(error=>{game.saveError=String(error);shell.update();});};
 const visitHome=async()=>{
  if(game.locked||homeOpen)return;
  input.cancel();pointerId=null;dragOrigin=null;board.resetDrag(0);board.hint(null);shell.selected=null;shell.preview(null);
  homeOpen=true;game.locked=true;shell.root.hidden=true;shell.update();checkCompletion();
  try{
   const previous=game.save.station,options={sky,ledger:game.save.rewardLedger,reducedMotion:game.save.preferences.reducedMotion};
   const module=await showStation(app,layers,textures,previous,{...options,expansion:canExpand(previous)});
   game.finishPresentation();
   const built=module&&game.buildStationModule(module);game.locked=true;await flushStorage(storage);
   if(built&&module){
    sfx.play('station');
    // Show the finished ring even if building its last room advanced the catalog.
    const view=game.save.station.currentStation===previous.currentStation?game.save.station:
     {...previous,builtModules:[...previous.builtModules,module]};
    await showStation(app,layers,textures,view,{...options,justBuilt:module});
   }
  }catch(error){game.saveError=error instanceof Error?error.message:'Could not save station';}
  finally{homeOpen=false;shell.root.hidden=false;game.finishPresentation();shell.update();diagnostics();checkCompletion();}
 };
 const reloadSavedMission=async()=>{
  try{await flushStorage(storage);location.reload();}
  catch{
   shell.clearCelebration();shell.panel('Saving your next mission', '<p>Your mission is ready. Keep the app open and retry saving before continuing.</p><button class="primary wide" id="retry-mission-save">Retry saving</button>',()=>{
    shell.dialog.dataset.savePending='true';shell.dialog.querySelector('.close')?.remove();
    shell.dialog.querySelector('#retry-mission-save')!.addEventListener('click',()=>{void reloadSavedMission();});
   });
  }
 };
 const shell:CampaignShell=new CampaignShell(game,{
  hint,home:()=>{void visitHome();},retrySave:saveNow,restart:()=>{recover();game.restart();hintVisited.clear();hintVisited.add(hintPositionKey(state()));saveInBackground();board.relayout(makeScene(state()));stars();shell.layout(board.layout);shell.selected=null;shell.preview(null);shell.update();diagnostics();},
  next:async()=>{await saveNow();if(!previewMode&&BETA_CAMPAIGN_IDS.every(id=>game.save.completedCampaignIds.includes(id))){
   shell.clearCelebration();shell.panel('All 1,000 missions complete!', '<img class="result-portrait" src="/optimized/pepper.webp" alt="Pepper"><p>You brought a little more life to the stars. Your progress is saved. Choose any constellation to play again.</p><button class="primary wide" id="all-missions">Replay a mission</button>',()=>shell.dialog.querySelector('#all-missions')!.addEventListener('click',()=>{shell.dialog.close();picker();}));return;
  }const next=await advanceToCampaign(game.save,storage,provider);
   // Reuse the renderer and audio context. The adapter has persisted this snapshot.
   game.save=next;scenery();effects.removeChildren();
   hintVisited.clear();hintVisited.add(hintPositionKey(state()));
   board.relayout(makeScene(state()));stars();shell.layout(board.layout);
   shell.clearCelebration();shell.preview(null);shell.update();diagnostics();checkCompletion();
   saveInBackground();},
  preferences:()=>{sfx.setMusic(musicEnabled());if(!game.save.preferences.sound)sfx.suspend();else{sfx.unlock();sfx.play('rescue');}saveInBackground();},
  skipCelebration:()=>completion?.skip(),
  power:kind=>{input.cancel();if(shell.selected!==kind)shell.selected=null;if(!game.save.wallet.inventory[kind]){const bought=game.purchase(kind);if(bought)saveInBackground();shell.preview(bought?'Charge purchased. Tap Supplies to use it.':'More credits needed. Earn them by merging and rescuing.');shell.update();return;}
   if(kind==='wormhole'){void dispatch({type:'booster',kind,at:{r:0,c:0}});return;}shell.selected=shell.selected===kind?null:kind;shell.preview(shell.selected?`${kind==='demo'?'Demolition: tap empty terrain':'Tractor: tap safe terrain or a pod'}. Tap Supplies to cancel.`:'Selection cancelled.');shell.update();},
 },previewMode);
 completion=new MissionCompletion(()=>shell.celebrate(winSummary()),()=>shell.advance(),error=>shell.advanceFailed(error),2800);
 const picker=()=>openBetaMissionPicker(game.save,storage,()=>{void reloadSavedMission();},chapter=>{
  shell.dialog.addEventListener('close',()=>{board.sync(makeScene(state()));stars();shell.update();},{once:true});
  expeditions(shell.dialog,game,chapter,sfx,saveNow,()=>{shell.dialog.close();picker();});
 });
 const missions=document.createElement('button');missions.innerHTML=flightIcon('missions')+'Missions';missions.setAttribute('aria-label','Choose or replay a mission');
 missions.addEventListener('click',()=>{if(!game.locked&&!shell.dialog.open)picker();});
 shell.root.querySelector('.campaign-controls')!.append(missions);
 const canvas=app.canvas;canvas.setAttribute('aria-label','Campaign rescue board. Drag a tile to its neighbor, or tap two neighboring tiles. Hint describes and shows a legal direction.');
 const point=(event:PointerEvent)=>{const rect=canvas.getBoundingClientRect();return {x:(event.clientX-rect.left)*app.screen.width/rect.width,y:(event.clientY-rect.top)*app.screen.height/rect.height};};
 const cell=(event:PointerEvent)=>{const p=point(event);return board.cellAt(p.x,p.y);};
 let hover='';
 const frame=(event:PointerEvent)=>{
  const p=point(event),start=dragOrigin!;
  const f=swipeFrame(state(),start.at,p.x-start.x,p.y-start.y,board.layout.tileSize+board.layout.gap,start.axis);
  start.axis=f.axis;
  return f;
 };
 canvas.addEventListener('pointerdown',event=>{
  sfx.unlock();
  if(pointerId!==null||homeOpen||shell.dialog.open||state().status!=='playing')return;
  const at=cell(event);if(!at)return;
  event.preventDefault();
  if(game.locked){
   // A new touch finishes the previous cascade. Reuse it only if the
   // player is still holding the same piece on the committed board.
   const here=(p:{at:Pos})=>p.at.r===at.r&&p.at.c===at.c;
   const shown=board.scene.pieces.find(here);
   recover();
   if(!shown||shown.id!==state().pieces.find(here)?.id)return;
  }
  if(shell.selected){void dispatch({type:'booster',kind:shell.selected,at});return;}
  pointerId=event.pointerId;dragOrigin={at,...point(event),axis:null};
  canvas.setPointerCapture(event.pointerId);input.start(at);
  hover='';board.hint(null);board.resetDrag(0);board.focus([at]);
  const piece=state().pieces.find(p=>p.at.r===at.r&&p.at.c===at.c);
  shell.preview(piece?.kind==='station'?stationTip(state()):piece?.kind==='pod'?
   shuttleTip(state(),piece.passengerIds.length>0):null);
 });
 canvas.addEventListener('pointermove',event=>{
  if(pointerId!==event.pointerId||!dragOrigin)return;
  event.preventDefault();const f=frame(event);
  if(f.movable)board.drag(f.from,f.to,f.progress);else board.resetDrag(0);
  const key=f.ready?`${f.to.r},${f.to.c}`:'';
  if(key===hover)return;hover=key;
  if(!key){board.focus([f.from]);shell.preview(null);return;}
  const action=actionBetween(state(),f.from,f.to);
  if(!action){board.focus([]);shell.preview(null);return;}
  const matches=action.type==='swap'?contact(state(),f.from,f.to):[];
  const cells=matches.flatMap(m=>m.cells),forecast=firstMerge(matches,f.to);
  const hits=previewHits(state(),matches);
  board.focus(cells.length?cells:[f.to],true,forecast?.at,hits.cells);
  if(forecast)shell.forecast(forecast.result,forecast.large,hits.message);
  else shell.preview(null);
 });
 canvas.addEventListener('pointerup',event=>{
  if(pointerId!==event.pointerId||!dragOrigin)return;
  const f=frame(event),p=point(event),tap=Math.hypot(p.x-dragOrigin.x,p.y-dragOrigin.y)<6;
  pointerId=null;dragOrigin=null;board.hint(null);
  if(tap){
   board.resetDrag(0);input.end(f.from);
   if(input.selection)board.focus([input.selection]);
  }else if(f.ready){
   input.end(f.to);
   if(!game.locked){board.resetDrag();sfx.play('reject');shell.preview('Line up three of the same color. That slide cost no moves.');}
  }else{input.cancel();board.resetDrag();if(hover)shell.preview(null);}
  if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
 });
 const cancelGesture=()=>{if(pointerId!==null&&hover)shell.preview(null);pointerId=null;dragOrigin=null;input.cancel();board.resetDrag();board.hint(null);};canvas.addEventListener('pointercancel',cancelGesture);canvas.addEventListener('lostpointercapture',()=>{if(pointerId!==null)cancelGesture();});
 shell.dialog.addEventListener('pointerdown',()=>sfx.unlock());
 shell.root.addEventListener('pointerdown',()=>{sfx.unlock();cancelGesture();});
 shell.root.addEventListener('click',event=>{if((event.target as HTMLElement).closest('button'))sfx.play('tap');});
 const resize=()=>{recover();app.resize();background.scale.set(app.screen.width/original.w,app.screen.height/original.h);board.relayout(makeScene(state()));shell.layout(board.layout);if(state().turn===0&&state().levelId===1)hint();diagnostics();};
 new ResizeObserver(resize).observe(document.getElementById('game')!);
 document.addEventListener('visibilitychange',()=>{recover();if(document.hidden){app.stop();sfx.suspend();}else{app.start();resize();}});
 window.addEventListener('pagehide',()=>{pageActive=false;recover();app.stop();sfx.suspend();});window.addEventListener('pageshow',()=>{pageActive=true;app.start();resize();});window.addEventListener('blur',()=>{recover();sfx.suspend();});
 window.addEventListener('native-app-state',event=>{const active=(event as CustomEvent<{isActive:boolean}>).detail.isActive;nativeActive=active;recover();if(active){app.start();resize();}else{app.stop();sfx.suspend();void flushStorage(storage).catch(error=>{game.saveError=String(error);shell.update();});}});
 stars();shell.layout(board.layout);shell.update();if(state().turn===0&&state().levelId===1)hint();diagnostics();checkCompletion();
 // Diagnostics are read-only and exist only on the isolated development route.
 if(import.meta.env.DEV&&previewMode)Object.defineProperty(window,'__campaign',{configurable:true,value:{snapshot:()=>structuredClone(game.save),layout:()=>({...board.layout}),rendered:()=>structuredClone(board.renderedEntityPositions),locked:()=>game.locked}});
}
