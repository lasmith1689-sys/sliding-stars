import {uniform} from '../residents';
import {world} from '../../meta/worlds';
import {Container,Graphics,Sprite,Text,Texture,type Application} from 'pixi.js';
import type {Pos} from '../../core/types';
import type {CampaignAction,CampaignEvent} from '../../campaign/types';
import type {Layers} from '../app';
import type {TextureSet} from '../textures';
import {computeCampaignLayout,campaignCellAt,type CampaignLayout} from '../layout';
import {drawBoardFrame} from '../background';
import type {CampaignScene} from './snapshot';
import {shelterVisualState,fixtureLabel,fixtureTexture,exitVisualState,waveVisualState,waveSpriteLayout,crewGroupLabel,whaleVisualState,whaleSpriteLayout,pupVisualState,pupSceneStep,pupSpriteLayout,currentVisualState,pirateVisualState,pirateSceneStep,pirateSpriteLayout,pirateSceneBlocked} from './mechanics';
import {pendingWaves} from '../../campaign/mechanics/waves';
import {CAMPAIGN_ASSETS,type CampaignAssetId} from '../../assets/campaign-manifest';
import {portalVisualState,portalSpriteLayout} from './mechanics';
import {bridgeVisualState,solarVisualState} from './mechanics';
import {gardenVisualState,gardenWaiting} from './mechanics';
import {dockVisualState,dockSpriteLayout} from './mechanics';
import {phaseVisualState,phaseSpriteLayout} from './mechanics';
import {addSolarIndicator} from './solarIndicator';
import {relayVisualState,magnetVisualState,rendezvousPadState} from './mechanics';
import {addRelayBeacon,addMagnetWinch,addSupplyParcel,addRepairKit,addRepairBot,addTetherHarness,addRepairSite,addRendezvousPad,markerPulse} from './specialMarkers';
export class CampaignBoard {
 layout:CampaignLayout;scene:CampaignScene;
 private frame=new Container();private routes=new Graphics();private content=new Container();private hints=new Graphics();private nodes=new Map<string,Container>();
 private exitSprites=new Map<string,Sprite>();
 private bridgePanels=new Map<string,Sprite[]>();
 private currentArrows=new Container();private currentSprites=new Map<string,Sprite[]>();
 private cargoLabels=new Map<string,Container>();
 private returningParcels=new Map<string,Container>();
 private dockMarkers=new Map<string,Container>();
 private mechanicMarkers=new Map<string,Container>();
 private repairSites=new Map<string,Container>();
 private rendezvousPads=new Map<string,Container>();
 private eventMarkers=new Map<string,Graphics>();
 private parcel(node:Container,ts:number){const g=new Graphics();g.roundRect(-ts*.16,-ts*.1,ts*.32,ts*.22,3).fill(0xffebbb).stroke({color:0xeda532,width:2});g.rect(-ts*.03,-ts*.1,ts*.06,ts*.22).fill(0xf4a62e);node.addChild(g);}
 private waveSprite:Sprite|null=null;
 private moving=false;private breathTime=0;
 private starId:string|null=null;
 private star:Graphics|null=null;
 markStar(id:string|null){
  this.starId=id;
  if(this.star&&!this.star.destroyed)this.star.destroy();
  this.star=null;
  const node=id?this.nodes.get(id):null;if(!node)return;
  const ts=this.layout.tileSize,r=Math.max(9,ts*.175);
  const star=new Graphics().star(0,0,5,r,r*.55).fill(0xffcc22)
   .stroke({color:0x713360,width:Math.max(2,r*.25),join:'round'})
   .star(0,0,5,r*.82,r*.42).fill(0xffdc37).stroke({color:0xfffbbe,width:1.7,join:'round'});
  star.position.set(ts*.235,-ts*.24);node.addChild(star);this.star=star;
 }
 focus(cells:readonly Pos[],match=false,pivot?:Pos,impacts:readonly Pos[]=[]){
  this.hints.clear();const ts=this.layout.tileSize;
  for(const cell of impacts){
   const p=this.cellCenter(cell);
   this.hints.roundRect(p.x-ts*.45,p.y-ts*.45,ts*.9,ts*.9,ts*.17)
    .fill({color:0xffd552,alpha:.15}).stroke({color:0xffdc56,width:3.5});
  }
  for(const cell of cells){
   const p=this.cellCenter(cell),anchor=pivot&&pivot.r===cell.r&&pivot.c===cell.c;
   this.hints.roundRect(p.x-ts*.47,p.y-ts*.47,ts*.94,ts*.94,ts*.14)
    .fill({color:0xffffff,alpha:match?.21:.1})
    .stroke({color:0x282069,width:6});
   this.hints.roundRect(p.x-ts*.47,p.y-ts*.47,ts*.94,ts*.94,ts*.14)
    .stroke({color:anchor?0xffffff:match?0xbaffee:0xffef87,width:anchor?5:3.5});
  }
 }
 private dragPositions=new Map<string,{x:number;y:number}>();private dragGeneration=0;
 /** Move terrain and its riders together; gameplay stays unchanged until release. */
 drag(from:Pos,to:Pos,progress:number):void {
  this.resetDrag(0);this.moving=true;
  const tether=this.scene.actors.find(a=>a.kind==='tether'&&([a.at,{r:a.at.r+a.offset.r,c:a.at.c+a.offset.c}].some(p=>p.r===from.r&&p.c===from.c)));
  if(tether?.kind==='tether'){
   const a=this.cellCenter(from),b=this.cellCenter(to);
   for(const id of [tether.id,...tether.passengerIds]){const node=this.nodes.get(id),at=this.scene.entityPositions[id];if(!node||!at)continue;
    const start=this.cellCenter(at),position={x:start.x+(b.x-a.x)*progress,y:start.y+(b.y-a.y)*progress};
    node.position.set(position.x,position.y);this.dragPositions.set(id,position);
   }return;
  }
  for(const [a,b] of [[from,to],[to,from]]){
   const start=this.cellCenter(a!),end=this.cellCenter(b!);
   const ids=[...this.scene.pieces,...this.scene.crew.filter(c=>c.status==='active'&&!this.scene.actors.some(actor=>actor.id===c.carrierId))]
    .filter(p=>p.at.r===a!.r&&p.at.c===a!.c).map(p=>p.id);
   for(const id of ids){const node=this.nodes.get(id);if(!node)continue;
    const position={x:start.x+(end.x-start.x)*progress,y:start.y+(end.y-start.y)*progress};
    node.position.set(position.x,position.y);this.dragPositions.set(id,position);
    // The picked tile passes over its neighbor while both sets of riders stay visible.
    if(node.parent&&a===from){
     node.zIndex=this.scene.crew.some(c=>c.id===id)?3:1;
     if(!this.reducedMotion())node.scale.set(1+.065*Math.sin(progress*Math.PI));
    }else if(node.parent&&this.scene.crew.some(c=>c.id===id))node.zIndex=2;
   }
  }
 }
 resetDrag(duration=130):void {
  const positions=new Map(this.dragPositions),token=++this.dragGeneration;
  const start=performance.now();
  const step=()=>{if(token!==this.dragGeneration)return;const t=duration&&!this.reducedMotion()?Math.min(1,(performance.now()-start)/duration):1,ease=1-(1-t)**3;
   for(const [id,a] of positions){const node=this.nodes.get(id),at=this.scene.entityPositions[id];if(node&&at){const b=this.cellCenter(at),p={x:a.x+(b.x-a.x)*ease,y:a.y+(b.y-a.y)*ease};node.position.set(p.x,p.y);if(t===1){node.scale.set(1);node.zIndex=0;}this.dragPositions.set(id,p);}}
   if(t<1)requestAnimationFrame(step);else{this.moving=false;this.dragPositions.clear();}
  };step();
 }
 private exitFrame(id:string,state:'idle'|'ready'|'waiting'|'departure'):void {
  const sprite=this.exitSprites.get(id),assetId:CampaignAssetId=`exit-${state}`,texture=this.textures.campaign?.[assetId];
  if(sprite&&texture)sprite.texture=texture;
 }
 constructor(private app:Application,layers:Layers,private textures:TextureSet,scene:CampaignScene,private reducedMotion:()=>boolean=()=>false,private vipPortrait:(id:string|null)=>string|null=id=>id,private theme=()=>world(1),private suit=()=>-1){
  this.scene=scene;this.layout=computeCampaignLayout(scene.geometry.rows,scene.geometry.cols,app.screen.width,app.screen.height);
  layers.board.addChild(this.frame);layers.actors.addChild(this.content);layers.fx.addChild(this.routes,this.currentArrows,this.hints);this.sync(scene);
  app.ticker.add(ticker=>{this.breathTime+=ticker.deltaMS;
   const still=this.reducedMotion();
   if(this.star&&!this.star.destroyed)this.star.scale.set(still?1:1+.1*Math.sin(this.breathTime/225));
   if(this.moving)return;
   // Crew on their own feet bob gently, each a little out of step with the others.
   for(const [i,crew] of this.scene.crew.entries())if(crew.status==='active'&&crew.carrierId===null){
    const body=this.nodes.get(crew.id)?.children[0];if(body)body.y=still?0:Math.sin(this.breathTime/480+i*2.1)*this.layout.tileSize*.03;
   }
   const dy=this.reducedMotion()?0:Math.sin(this.breathTime/650)*this.layout.tileSize*.009;
   for(const whale of this.scene.actors)if(whale.kind==='moonwhale'){
    const body=this.nodes.get(whale.id)?.children[0];if(body)body.y=dy;
    for(const id of whale.passengerIds){const rider=this.nodes.get(id)?.children[0];if(rider)rider.y=-this.layout.tileSize*.35+dy;}
   }
   for(const pup of this.scene.actors)if(pup.kind==='pup'){
    const body=this.nodes.get(pup.id)?.children[0];if(body){body.rotation=this.reducedMotion()?0:Math.sin(this.breathTime/850)*.018;body.y=dy*.6;}
   }
   for(const actor of this.scene.actors)if(actor.kind==='repair'){
    const body=this.mechanicMarkers.get(actor.id);if(body)body.y=-this.layout.tileSize*.04+dy*.6;
   }
   for(const fixture of this.scene.fixtures)if(fixture.kind==='relay'&&relayVisualState(this.scene,fixture)==='next'){
    const beacon=this.mechanicMarkers.get(fixture.id);if(beacon)beacon.scale.set(this.reducedMotion()?1:1+.018*Math.sin(this.breathTime/800));
   }
  });
 }
 relayout(scene:CampaignScene):void {this.layout=computeCampaignLayout(scene.geometry.rows,scene.geometry.cols,this.app.screen.width,this.app.screen.height);this.sync(scene);}
 cellCenter(p:Pos){const l=this.layout;return {x:l.originX+p.c*(l.tileSize+l.gap)+l.tileSize/2,y:l.originY+p.r*(l.tileSize+l.gap)+l.tileSize/2};}
 cellAt(x:number,y:number):Pos|null{return campaignCellAt(this.layout,this.scene.geometry.mask,this.scene.geometry.inactiveCells,x,y);}
 get renderedEntityPositions():Record<string,Pos>{const l=this.layout;return Object.fromEntries([...this.nodes].map(([id,node])=>[id,{r:(node.y-l.originY-l.tileSize/2)/(l.tileSize+l.gap),c:(node.x-l.originX-l.tileSize/2)/(l.tileSize+l.gap)}]));}
 private label(text:string,node:Container,y:number,size=11):void {const label=new Text({text,style:{fontFamily:'Nunito',fontSize:size,fontWeight:'800',fill:0xffffff,stroke:{color:0x111832,width:4}}});label.anchor.set(.5);label.y=y;node.addChild(label);}
 private entity(id:string,at:Pos,texture:Texture|undefined,scale:number,label?:string):Container {
  const node=new Container(),p=this.cellCenter(at),ts=this.layout.tileSize;node.position.set(p.x,p.y);this.nodes.set(id,node);this.content.addChild(node);
  if(texture){
   const sprite=new Sprite(texture);sprite.anchor.set(.5);sprite.width=ts*scale;sprite.height=ts*scale;node.addChild(sprite);
   if(texture===this.textures.survivor)uniform(sprite,this.suit());
   if(Object.values(this.textures.tile).includes(texture)){
    const theme=this.theme();sprite.tint=theme.glaze;
    if(theme.id>1){
     const trim=new Graphics(),y=ts*scale*.35;
     trim.moveTo(-y*.65,y).quadraticCurveTo(0,y*1.11,y*.65,y).stroke({color:theme.planet,width:ts*.034,alpha:.8,cap:'round'});
     if(theme.id%2===0)trim.moveTo(-y*.32,y*.89).lineTo(y*.32,y*.89).stroke({color:theme.planet,width:ts*.021,alpha:.72,cap:'round'});
     node.addChild(trim);
    }
   }
  }
  if(label)this.label(label,node,ts*.32,Math.max(9,Math.min(12,ts*.19)));
  return node;
 }
 private shelterBadge(node:Container,state:'waiting'|'happy'|'calm'|'urgent'|'complete',ts:number):void {
  const texture=this.textures.campaign?.[`shelter-${state}`];if(!texture)return;const badge=new Sprite(texture);badge.label='shelter-badge';badge.anchor.set(.5);badge.width=badge.height=ts*.33;badge.position.set(ts*.3,-ts*.17);node.addChild(badge);
 }
 private eventMarker(id:string):Graphics {
  let node=this.eventMarkers.get(id);if(!node){node=new Graphics();node.label=`event-cue:${id}`;this.eventMarkers.set(id,node);this.content.addChild(node);}return node;
 }
 sync(scene:CampaignScene):void {
  this.dragGeneration++;this.dragPositions.clear();
  this.moving=false;
  this.scene=scene;this.hints.clear();for(const child of this.content.removeChildren())child.destroy({children:true});this.nodes.clear();this.exitSprites.clear();this.cargoLabels.clear();
  this.returningParcels.clear();this.bridgePanels.clear();this.dockMarkers.clear();
  this.mechanicMarkers.clear();this.repairSites.clear();this.rendezvousPads.clear();
  this.eventMarkers.clear();
  const mask=scene.geometry.mask.map((row,r)=>row.map((yes,c)=>yes&&!scene.geometry.inactiveCells.some(p=>p.r===r&&p.c===c)));
  drawBoardFrame(this.frame,mask,this.layout,true);this.routes.clear();const ts=this.layout.tileSize;
  for(const child of this.currentArrows.removeChildren())child.destroy();this.currentSprites.clear();
  for(const route of scene.geometry.routes){
   if(scene.currentRouteIds.includes(route.id)){
    const phase=currentVisualState(scene,route.id),assetId:CampaignAssetId=`current-${phase}`,asset=CAMPAIGN_ASSETS.find(a=>a.id===assetId)!,texture=this.textures.campaign?.[assetId],sprites:Sprite[]=[];
    for(const [i,cell] of route.cells.entries()){
     const a=this.cellCenter(cell),b=this.cellCenter(route.cells[(i+1)%route.cells.length]!),dx=Math.sign(b.x-a.x),dy=Math.sign(b.y-a.y),offset=route.cells.length===2?ts*.18:0;
     this.routes.moveTo(a.x-dy*offset,a.y+dx*offset).lineTo(b.x-dy*offset,b.y+dx*offset).stroke({color:phase==='waiting'?0xffc46b:0x72efee,width:3,alpha:.5});
     if(texture){const sprite=new Sprite(texture);sprite.anchor.set(asset.pivot.x,asset.pivot.y);sprite.width=ts*.48;sprite.height=ts*.48;sprite.rotation=Math.atan2(dy,dx);sprite.position.set((a.x+b.x)/2-dy*offset,(a.y+b.y)/2+dx*offset);this.currentArrows.addChild(sprite);sprites.push(sprite);}
    }this.currentSprites.set(route.id,sprites);continue;
   }
   const magnetic=scene.fixtures.some(f=>f.kind==='magnet'&&f.routeId===route.id),cells=route.loop?[...route.cells,route.cells[0]!]:route.cells;
   for(let i=0;i<cells.length;i++){const p=this.cellCenter(cells[i]!);if(i){const a=this.cellCenter(cells[i-1]!);this.routes.moveTo(a.x,a.y).lineTo(p.x,p.y).stroke({color:magnetic?0xd7b6ff:0xb9fce1,width:magnetic?2:3,alpha:.65});}this.routes.circle(p.x,p.y,magnetic?3:4).stroke({color:magnetic?0xffdeb0:0xffffff,width:1.5});}}
  // One panel per actual authored cell, under its terrain. Never stretch a span.
  for(const bridge of scene.fixtures.filter(f=>f.kind==='bridge')){
   const panels:Sprite[]=[];
   for(const cell of bridge.cells){
    const at=this.cellCenter(cell),asset=CAMPAIGN_ASSETS.find(a=>a.id==='bridge-open')!,texture=this.textures.campaign?.['bridge-open'];
    if(texture){const sprite=new Sprite(texture);sprite.anchor.set(asset.pivot.x,asset.pivot.y);sprite.width=ts*1.03;sprite.height=ts*1.03;sprite.position.set(at.x,at.y+ts*.3);sprite.alpha=bridge.active?1:0;this.content.addChild(sprite);panels.push(sprite);}
    if(!bridge.active){this.routes.roundRect(at.x-ts*.45,at.y-ts*.45,ts*.9,ts*.9,8).fill({color:0x67e6dc,alpha:.07}).stroke({color:bridge.hits?0x8affed:0xe2bb73,width:2,alpha:.8});
     for(const dy of [-.13,.13])this.routes.moveTo(at.x-ts*.1,at.y+ts*dy-ts*.05).lineTo(at.x,at.y+ts*dy+ts*.03).lineTo(at.x+ts*.1,at.y+ts*dy-ts*.05).stroke({color:0xe2bb73,width:2});
    }
   }this.bridgePanels.set(bridge.id,panels);
  }
  for(const actor of scene.actors)if(actor.kind==='repair')for(const [index,job] of actor.jobs.entries()){
   const at=this.cellCenter(job.cell),node=new Container();node.position.set(at.x,at.y);this.content.addChild(node);
   const marker=addRepairSite(node,index+1,index<actor.nextJob,ts);this.repairSites.set(job.id,marker);
  }
  for(const p of scene.pieces){
   // A fixed obstruction has no rescue function on a supply-only board.
   if(p.kind==='station'&&!scene.crew.length&&!scene.arrivals.length){
    const node=this.entity(p.id,p.at,undefined,1);
    const moon=new Graphics();
    moon.circle(0,.05,.39).fill(0x151943).circle(0,0,.39).fill(0x545785)
     .circle(-.02,-.045,.355).fill(0x898ab2).circle(-.07,-.09,.293).fill(0x9fa2c8);
    for(const [x,y,r] of [[-.14,-.12,.112],[.12,.1,.082],[.15,-.16,.049],[-.16,.15,.044]] as const)
     moon.circle(x,y+.018,r).fill(0xc7c9df).circle(x,y,r).fill(0x555985).circle(x,y+.025,r*.78).fill(0x7275a1);
    moon.scale.set(ts);node.addChild(moon);continue;
   }
   const magneticCargo=p.kind==='cargo'&&scene.fixtures.some(f=>f.kind==='magnet'&&f.cargoId===p.id);
   const texture=p.kind==='tile'?this.textures.tile[p.tier]:p.kind==='station'?this.textures.dome:p.kind==='cargo'&&(p.cargoKind==='kit'||magneticCargo)?undefined:p.kind==='cargo'&&p.cargoKind==='key'?this.textures.campaign?.['key-idle']:p.kind==='cargo'&&p.cargoKind==='harvest'?this.textures.campaign?.['garden-harvest']:this.textures.pod;
   const onBridge=scene.fixtures.some(f=>f.kind==='bridge'&&f.active&&f.cells.some(c=>c.r===p.at.r&&c.c===p.at.c));
   const node=this.entity(p.id,p.at,texture,p.kind==='cargo'&&p.cargoKind==='key'?.72:onBridge?.78:1);
   if(p.kind==='cargo'&&p.cargoKind==='kit')addRepairKit(node,ts);
   else if(magneticCargo)addSupplyParcel(node,ts);
   if(p.kind==='pod'){
    const rendezvousShip=scene.rendezvous?.passengerIds.findIndex(id=>p.passengerIds.includes(id))??-1;
    if(rendezvousShip>=0)this.label(`SHIP ${rendezvousShip+1}`,node,ts*.36,Math.max(9,Math.min(11,ts*.17)));
   }
   if(onBridge&&node.children[0])node.children[0].y=-ts*.18;
   if(p.kind==='station'){
    const base=new Graphics().roundRect(-ts*.5,-ts*.5,ts,ts,ts*.15).fill(0x303883).stroke({color:0x9facff,width:2});
    node.addChildAt(base,0);
   }
  }

  this.markStar(this.starId);
  for(const [index,exit] of scene.geometry.endpoints.filter(e=>e.kind==='exit').entries()){
   const p=this.cellCenter(exit.at),node=new Container();node.position.set(p.x,p.y);this.content.addChild(node);
   const asset=CAMPAIGN_ASSETS.find(a=>a.id==='exit-idle')!,texture=this.textures.campaign?.['exit-idle'];
   if(texture){const sprite=new Sprite(texture);sprite.anchor.set(asset.pivot.x,asset.pivot.y);sprite.width=ts*.72;sprite.height=ts*.72;sprite.y=ts*.48;node.addChild(sprite);this.exitSprites.set(exit.id,sprite);this.exitFrame(exit.id,exitVisualState(scene,exit.id));}
   this.label(`${scene.departedExitIds.includes(exit.id)?'✓':'↓'} EXIT ${index+1}`,node,ts*.51,Math.max(9,Math.min(12,ts*.16)));
  }
  for(const actor of scene.actors){
   if(actor.kind==='pirate'){
    const phase=pirateVisualState(scene,actor),assetId:CampaignAssetId=`pirate-${phase}`,asset=CAMPAIGN_ASSETS.find(a=>a.id===assetId)!,node=this.entity(actor.id,actor.at,undefined,1),texture=this.textures.campaign?.[assetId];
    if(texture){const sprite=new Sprite(texture),layout=pirateSpriteLayout(ts,asset);sprite.anchor.set(layout.pivot.x,layout.pivot.y);sprite.width=layout.width;sprite.height=layout.height;node.addChild(sprite);}
    this.label(`${actor.distraction} / 2${phase==='warning'?pirateSceneBlocked(scene,actor)?' · WAIT':' · !':''}`,node,ts*.39,Math.max(9,ts*.16));
    const step=pirateSceneStep(scene,actor);if(step){const a=this.cellCenter(actor.at),b=this.cellCenter(step),dx=Math.sign(b.x-a.x),dy=Math.sign(b.y-a.y),x=(a.x+b.x)/2,y=(a.y+b.y)/2;
     this.routes.moveTo(x-dx*5+dy*4,y-dy*5-dx*4).lineTo(x+dx*5,y+dy*5).lineTo(x-dx*5-dy*4,y-dy*5+dx*4).stroke({color:phase==='warning'?0xffbe6e:0xffeabd,width:3});
    }
   }else if(actor.kind==='pup'){
    const phase=pupVisualState(scene,actor),assetId:CampaignAssetId=`pup-${phase}`,asset=CAMPAIGN_ASSETS.find(a=>a.id===assetId)!,node=this.entity(actor.id,actor.at,undefined,1),texture=this.textures.campaign?.[assetId];
    if(texture){const sprite=new Sprite(texture),layout=pupSpriteLayout(ts,asset);sprite.anchor.set(layout.pivot.x,layout.pivot.y);sprite.width=layout.width;sprite.height=layout.height;node.addChild(sprite);}
    this.label(phase==='waiting'?'WAIT':'PAWS',node,ts*.34,Math.max(9,ts*.16));
    const step=pupSceneStep(scene,actor);if(step){const a=this.cellCenter(actor.at),b=this.cellCenter(step),dx=Math.sign(b.x-a.x),dy=Math.sign(b.y-a.y),x=(a.x+b.x)/2,y=(a.y+b.y)/2;
     this.routes.moveTo(x-dx*5+dy*4,y-dy*5-dx*4).lineTo(x+dx*5,y+dy*5).lineTo(x-dx*5-dy*4,y-dy*5+dx*4).stroke({color:0xfff0b4,width:3});
    }
   }else if(actor.kind==='dock'){
    const phase=dockVisualState(scene,actor),assetId:CampaignAssetId=`dock-${phase}`,asset=CAMPAIGN_ASSETS.find(a=>a.id===assetId)!,node=this.entity(actor.id,actor.at,undefined,1),texture=this.textures.campaign?.[assetId];
    if(texture){const sprite=new Sprite(texture),layout=dockSpriteLayout(ts,asset);sprite.anchor.set(layout.pivot.x,layout.pivot.y);sprite.width=layout.width;sprite.height=layout.height;node.addChild(sprite);}
    this.label(phase==='waiting'?'WAIT':'SHUTTLE',node,ts*.39,Math.max(9,ts*.15));
   }else if(actor.kind==='moonwhale'){
    const phase=whaleVisualState(scene,actor),assetId:CampaignAssetId=`whale-${phase}`,asset=CAMPAIGN_ASSETS.find(a=>a.id===assetId)!,node=this.entity(actor.id,actor.at,undefined,1),texture=this.textures.campaign?.[assetId];
    if(texture){const sprite=new Sprite(texture),layout=whaleSpriteLayout(ts,asset);sprite.anchor.set(layout.pivot.x,layout.pivot.y);sprite.width=layout.width;sprite.height=layout.height;node.addChild(sprite);}
    const mark=this.cellCenter(actor.landing),color=phase==='waiting'?0xffd181:0xaaffde;
    this.routes.roundRect(mark.x-ts*.45,mark.y-ts*.45,ts*.9,ts*.9,8).stroke({color,width:3});
    if(!scene.crew.some(c=>c.status==='active'&&c.at.r===actor.landing.r&&c.at.c===actor.landing.c)){const label=new Container();label.position.set(mark.x,mark.y);this.content.addChild(label);this.label(actor.transferRequested?'HOP QUEUED':'LAND',label,ts*.33,Math.max(9,ts*.15));}
    const route=scene.geometry.routes.find(r=>r.id===actor.routeId)!,index=route.cells.findIndex(p=>p.r===actor.at.r&&p.c===actor.at.c),next=this.cellCenter(route.cells[(index+1)%route.cells.length]!),at=this.cellCenter(actor.at),dx=Math.sign(next.x-at.x),dy=Math.sign(next.y-at.y),x=(at.x+next.x)/2,y=(at.y+next.y)/2;
    this.routes.moveTo(x-dx*5+dy*4,y-dy*5-dx*4).lineTo(x+dx*5,y+dy*5).lineTo(x-dx*5-dy*4,y-dy*5+dx*4).stroke({color:0xffffff,width:2});
   }else if(actor.kind==='tether'){
    const node=this.entity(actor.id,actor.at,undefined,1);this.mechanicMarkers.set(actor.id,addTetherHarness(node,actor.offset,ts,this.layout.gap));
   }else if(actor.kind==='repair'){
    const node=this.entity(actor.id,actor.at,undefined,1);this.mechanicMarkers.set(actor.id,addRepairBot(node,ts,actor.kitId!==null));
    this.label(actor.nextJob===actor.jobs.length?'DONE':actor.kitId?`FIX ${actor.nextJob+1}`:'KIT?',node,ts*.34,Math.max(9,ts*.16));
   }else{const node=this.entity(actor.id,actor.at,this.textures.roverOverlay,.9);if(node.children[0])node.children[0].y=ts*.14;}
  }
  for(const [index,dock] of scene.geometry.endpoints.filter(e=>e.kind==='supply-dock'&&e.active).entries()){
   const magnet=scene.fixtures.find(f=>f.kind==='magnet'&&f.dockId===dock.id);
   const at=this.cellCenter(dock.at),node=new Container();node.position.set(at.x,at.y);this.content.addChild(node);const returned=scene.returnedDockIds.includes(dock.id)||(magnet?.kind==='magnet'&&scene.magnetDeliveredIds.includes(magnet.cargoId));
   this.routes.roundRect(at.x-ts*.44,at.y-ts*.44,ts*.88,ts*.88,8).stroke({color:returned?0x9fffe0:0xffc46b,width:3});
   if(returned)this.parcel(node,ts);this.label(magnet?`${returned?'DONE':'DOCK'} ${index+1}`:returned?'RETURNED':ts<82?'DOCK':'SUPPLY DOCK',node,ts*.35,Math.max(9,ts*.14));
  }
  for(const nursery of scene.geometry.endpoints.filter(e=>e.kind==='nursery'&&e.active)){
   const complete=scene.arrivedNurseryIds.includes(nursery.id),at=this.cellCenter(nursery.at),node=new Container();node.position.set(at.x,at.y);this.content.addChild(node);
   const texture=this.textures.campaign?.['pup-nursery'],asset=CAMPAIGN_ASSETS.find(a=>a.id==='pup-nursery')!;
   if(texture){const sprite=new Sprite(texture);sprite.anchor.set(asset.pivot.x,asset.pivot.y);sprite.width=ts*.78;sprite.height=ts*.78;sprite.y=-ts*.06;node.addChild(sprite);}
   if(complete){const happy=this.textures.campaign?.['pup-complete'];if(happy){const sprite=new Sprite(happy),pose=CAMPAIGN_ASSETS.find(a=>a.id==='pup-complete')!;sprite.anchor.set(pose.pivot.x,pose.pivot.y);sprite.width=ts*.55;sprite.height=ts*.55;sprite.x=ts*.2;sprite.y=ts*.08;node.addChild(sprite);}}
   this.label(complete?'COZY':'NURSERY',node,ts*.37,Math.max(9,ts*.15));
   this.routes.roundRect(at.x-ts*.45,at.y-ts*.45,ts*.9,ts*.9,8).stroke({color:complete?0xaaffde:0xffe2a7,width:2});
  }
  this.waveSprite=null;const wave=pendingWaves(scene.arrivals)[0],phase=waveVisualState(scene);
  if(wave&&phase){const at=this.cellCenter(wave.entry),occupied=scene.crew.some(c=>c.status==='active'&&c.at.r===wave.entry.r&&c.at.c===wave.entry.c),texture=this.textures.campaign?.[`wave-${phase}`];
   this.routes.roundRect(at.x-ts*.45,at.y-ts*.45,ts*.9,ts*.9,8).stroke({color:phase==='waiting'?0xffd181:0x95f5fa,width:2});
   if(occupied)this.routes.circle(at.x+ts*.36,at.y+ts*.36,ts*.055).fill(0xffd181);
   else {const node=new Container();node.position.set(at.x+ts*.22,at.y-ts*.24);this.content.addChild(node);
    if(texture){const sprite=new Sprite(texture),asset=CAMPAIGN_ASSETS.find(a=>a.id===`wave-${phase}`)!,layout=waveSpriteLayout(ts,asset);sprite.anchor.set(layout.pivot.x,layout.pivot.y);sprite.width=layout.width;sprite.height=layout.height;node.addChild(sprite);this.waveSprite=sprite;}
    this.label(phase==='waiting'?'WAIT':`+${wave.crew.length} · ${Math.max(0,wave.turn-scene.turn)}`,node,-ts*.19,Math.max(9,Math.min(11,ts*.17)));
   }
  }
  const relayEntrances=new Set<string>();
  for(const fixture of scene.fixtures){this.entity(fixture.id,fixture.at,fixtureTexture(fixture,this.textures),.82);
   if(fixture.kind==='magnet'){
    const node=this.nodes.get(fixture.id)!;this.mechanicMarkers.set(fixture.id,addMagnetWinch(node,ts,magnetVisualState(scene,fixture)==='waiting'));
   }
   if(fixture.kind==='relay'){
    const node=this.nodes.get(fixture.id)!;this.mechanicMarkers.set(fixture.id,addRelayBeacon(node,fixture.order,relayVisualState(scene,fixture),ts));
    const entrance=scene.geometry.endpoints.find(e=>e.id===fixture.endpointId);
    if(entrance&&!relayEntrances.has(entrance.id)){
     relayEntrances.add(entrance.id);const at=this.cellCenter(entrance.at),color=entrance.active?0x9cfff0:0xffd080;
     this.routes.roundRect(at.x-ts*.46,at.y-ts*.46,ts*.92,ts*.92,8).stroke({color,width:3});
     const badge=new Container();badge.position.set(at.x,at.y);this.content.addChild(badge);
     if(!scene.crew.some(c=>c.status==='active'&&c.at.r===entrance.at.r&&c.at.c===entrance.at.c))this.label(entrance.active?'HOME':'LOCKED',badge,ts*.36,Math.max(9,ts*.15));
    }
   }
   if(fixture.kind==='phase-door'){
    const visual=phaseVisualState(fixture),id:CampaignAssetId=`phase-${visual}`,asset=CAMPAIGN_ASSETS.find(a=>a.id===id)!,texture=this.textures.campaign?.[id],node=this.nodes.get(fixture.id)!;
    if(texture){const sprite=new Sprite(texture),layout=phaseSpriteLayout(ts,asset);sprite.anchor.set(layout.pivot.x,layout.pivot.y);sprite.width=layout.width;sprite.height=layout.height;sprite.y=ts*.4;sprite.alpha=visual==='pending'?.7:visual==='closed'?.77:.88;node.addChild(sprite);}
    const at=this.cellCenter(fixture.at);this.routes.roundRect(at.x-ts*.46,at.y-ts*.46,ts*.92,ts*.92,8).stroke({color:visual==='pending'?0xffc46b:fixture.open?0x89fff0:0xc5abff,width:visual==='pending'?3:2});
   }
   if(fixture.kind==='jelly'){
    const remaining=3-scene.turn%3,phase=scene.portalsComplete?'clear':fixture.preview?'ready':fixture.coatedCells.length?'wobble':'idle';
    const id:CampaignAssetId=`jelly-${phase}`,asset=CAMPAIGN_ASSETS.find(a=>a.id===id)!,texture=this.textures.campaign?.[id],node=this.nodes.get(fixture.id)!;
    const guestAtSource=scene.crew.some(c=>c.status==='active'&&c.at.r===fixture.at.r&&c.at.c===fixture.at.c);
    if(texture&&!guestAtSource){const sprite=new Sprite(texture);sprite.anchor.set(asset.pivot.x,asset.pivot.y);sprite.width=sprite.height=ts*.92;sprite.y=ts*.35;sprite.alpha=.83;node.addChild(sprite);}
    for(const cell of fixture.coatedCells){
     const at=this.cellCenter(cell),g=new Graphics();g.roundRect(at.x-ts*.47,at.y-ts*.47,ts*.94,ts*.94,8).fill({color:0xb77ee8,alpha:.16}).stroke({color:0xe1a7ff,width:2,alpha:.88});this.content.addChild(g);
     if(texture){const overlay=new Sprite(this.textures.campaign?.['jelly-idle']??texture),idle=CAMPAIGN_ASSETS.find(a=>a.id==='jelly-idle')!;overlay.anchor.set(idle.pivot.x,idle.pivot.y);overlay.width=overlay.height=ts*.72;overlay.position.set(at.x,at.y+ts*.31);overlay.alpha=.62;this.content.addChild(overlay);}
    }
    if(fixture.preview&&!scene.portalsComplete){const at=this.cellCenter(fixture.preview),warning=remaining===1;
     this.routes.roundRect(at.x-ts*.45,at.y-ts*.45,ts*.9,ts*.9,8).stroke({color:warning?0xffd18a:0xd8b6ff,width:warning?3:2,alpha:.95});
     this.routes.circle(at.x+ts*.31,at.y-ts*.3,ts*.065).fill(warning?0xffd18a:0xd8b6ff);
    }
    if(!guestAtSource)this.label(scene.portalsComplete?'CLEAR':fixture.preview?`SPREAD ${remaining}`:'WAIT',node,-ts*.37,Math.max(9,ts*.15));
   }
   if(fixture.kind==='gravity-switch'){
    const id:CampaignAssetId=`gravity-${fixture.direction}`,texture=this.textures.campaign?.[id],asset=CAMPAIGN_ASSETS.find(a=>a.id===id)!,node=this.nodes.get(fixture.id)!;
    if(texture){const sprite=new Sprite(texture);sprite.anchor.set(asset.pivot.x,asset.pivot.y);sprite.width=sprite.height=ts*1.12;sprite.position.set(ts*.22,ts*.22);node.addChild(sprite);}
    for(const segment of scene.geometry.gravitySegments.filter(s=>s.chamberId===fixture.chamberId)){
     const source=scene.geometry.refillSources.find(s=>s.segmentId===segment.id);if(!source)continue;
     const head=this.cellCenter(source.at),down=fixture.direction==='down',x=head.x+(down?0:ts*.42),y=head.y-(down?ts*.42:0);
     this.routes.moveTo(x+(down?0:ts*.16),y-(down?ts*.16:0)).lineTo(x,y).stroke({color:0xa9ffef,width:3});
     this.routes.moveTo(x+(down?-ts*.06:ts*.06),y+(down?-ts*.06:-ts*.06)).lineTo(x,y).lineTo(x+ts*.06,y+(down?-ts*.06:ts*.06)).stroke({color:0xa9ffef,width:3});
    }
   }
   if(fixture.kind==='gate'){
    const node=this.nodes.get(fixture.id)!,asset=CAMPAIGN_ASSETS.find(a=>a.id==='gate-closed')!,texture=this.textures.campaign?.[fixture.open?'gate-open':'gate-closed'];
    const cell=fixture.cells[0]!,at=this.cellCenter(cell);node.position.set(at.x,at.y);
    if(texture){const sprite=new Sprite(texture);sprite.anchor.set(asset.pivot.x,asset.pivot.y);sprite.width=sprite.height=ts*.96;sprite.y=ts*.26;node.addChild(sprite);}
    for(const p of fixture.cells){const at=this.cellCenter(p);this.routes.roundRect(at.x-ts*.45,at.y-ts*.45,ts*.9,ts*.9,8).stroke({color:fixture.open?0x8affde:0xffcf75,width:2,alpha:.75});}
   }
   if(fixture.kind==='lock'){
    const node=this.nodes.get(fixture.id)!,gate=scene.fixtures.find(f=>f.id===fixture.gateId),waiting=scene.pieces.some(p=>p.at.r===fixture.at.r&&p.at.c===fixture.at.c&&p.kind==='cargo'&&p.id!==fixture.keyId);
    const g=new Graphics();g.star(ts*.3,-ts*.23,5,ts*.16,ts*.075).stroke({color:waiting?0xff9476:gate?.kind==='gate'&&gate.open?0x8affde:0xffd676,width:3});node.addChild(g);
    if(waiting)this.label('WRONG KEY',node,-ts*.4,Math.max(9,ts*.14));
   }
   if(fixture.kind==='garden'){
    const id:CampaignAssetId=`garden-${gardenVisualState(fixture)}`,texture=this.textures.campaign?.[id],asset=CAMPAIGN_ASSETS.find(a=>a.id===id)!,node=this.nodes.get(fixture.id)!;
    if(texture){const sprite=new Sprite(texture);sprite.anchor.set(asset.pivot.x,asset.pivot.y);sprite.width=ts*.64;sprite.height=ts*.64;sprite.position.set(ts*.23,ts*.2);node.addChild(sprite);}
    const mark=this.cellCenter(fixture.outputAt),waiting=gardenWaiting(scene,fixture),departed=scene.departedExitIds.includes(fixture.exitId);
    this.routes.roundRect(mark.x-ts*.46,mark.y-ts*.46,ts*.92,ts*.92,8).stroke({color:waiting?0xffcf75:0xffe6ab,width:2});
    const label=new Container();label.position.set(mark.x,mark.y);this.content.addChild(label);this.label(waiting?'CROP WAIT':departed?'DELIVERED':'CROP OUT',label,-ts*.38,Math.max(9,ts*.14));
   }
   if(fixture.kind==='solar'){
    const phase=solarVisualState(fixture),id:CampaignAssetId=`solar-${phase}`,asset=CAMPAIGN_ASSETS.find(a=>a.id===id)!,texture=this.textures.campaign?.[id],node=this.nodes.get(fixture.id)!;
    if(texture){const sprite=new Sprite(texture);sprite.anchor.set(asset.pivot.x,asset.pivot.y);sprite.width=sprite.height=ts*1.36;sprite.position.set(0,ts*.2);node.addChild(sprite);}
    const entrance=scene.geometry.endpoints.find(e=>e.id===fixture.endpointId)!;
    const mark=this.cellCenter(entrance.at),active=entrance.active;
    this.routes.roundRect(mark.x-ts*.46,mark.y-ts*.46,ts*.92,ts*.92,8).stroke({color:active?0x8bffe4:0xffcd7d,width:3});
    this.routes.moveTo(mark.x,mark.y-ts*.43).lineTo(mark.x,mark.y-ts*.28).stroke({color:active?0x8bffe4:0xffcd7d,width:3});
    const badge=new Container();badge.position.set(mark.x,mark.y);this.content.addChild(badge);
    if(!scene.crew.some(c=>c.status==='active'&&c.at.r===entrance.at.r&&c.at.c===entrance.at.c))this.label(active?'HOME':'LOCKED',badge,ts*.36,Math.max(9,ts*.15));
    addSolarIndicator(node,fixture,this.textures.tile[fixture.tier],ts);
   }
   if(fixture.kind==='bridge'){
    const phase=bridgeVisualState(fixture),id=phase==='folded'?'bridge-folded':'bridge-charged',asset=CAMPAIGN_ASSETS.find(a=>a.id===id)!,texture=this.textures.campaign?.[id],node=this.nodes.get(fixture.id)!;
    if(texture){const sprite=new Sprite(texture);sprite.anchor.set(asset.pivot.x,asset.pivot.y);sprite.width=ts*.62;sprite.height=ts*.62;sprite.position.set(ts*.17,-ts*.11);node.addChild(sprite);}
    const lights=new Graphics();for(let i=0;i<2;i++)lights.circle(ts*(.22+i*.13),-ts*.3,ts*.046).fill(i<fixture.hits?0x8affed:0x25324c).stroke({color:0xe4c887,width:1});node.addChild(lights);
   }
   if(fixture.kind==='portal'){
    const index=scene.fixtures.filter(f=>f.kind==='portal').findIndex(f=>f.id===fixture.id)+1,phase=portalVisualState(scene,fixture);
    const asset=CAMPAIGN_ASSETS.find(a=>a.id===`portal-${phase}`)!,texture=this.textures.campaign?.[`portal-${phase}`];
    const entry=this.nodes.get(fixture.id)!;
    for(const [node,at,receiving] of [[entry,fixture.at,false],[this.entity(`${fixture.id}:receiver`,fixture.receiver,undefined,1),fixture.receiver,true]] as const){
     if(texture){const sprite=new Sprite(texture),layout=portalSpriteLayout(ts,asset);sprite.anchor.set(layout.pivot.x,layout.pivot.y);sprite.width=layout.width;sprite.height=layout.height;sprite.y=ts*.29;sprite.alpha=.92;node.addChild(sprite);}
     const sharesExit=receiving&&scene.geometry.endpoints.some(e=>e.kind==='exit'&&e.at.r===at.r&&e.at.c===at.c);
     this.label(`${receiving?'OUT':'IN'} ${index}${phase==='waiting'?' · WAIT':phase==='arrival'?' · ✓':''}`,node,ts*(sharesExit?-.43:.39),Math.max(9,ts*.14));
     const p=this.cellCenter(at);this.routes.roundRect(p.x-ts*.47,p.y-ts*.47,ts*.94,ts*.94,8).stroke({color:phase==='waiting'?0xffc46b:0x9df9ef,width:2});
    }
    const a=this.cellCenter(fixture.at),b=this.cellCenter(fixture.receiver);this.routes.moveTo(a.x,a.y).lineTo(b.x,b.y).stroke({color:0xc7aff7,width:1.5,alpha:.3});
    const segment=scene.geometry.gravitySegments.find(s=>s.id===fixture.segmentId)!,dx=segment.direction==='left'?-1:0,dy=segment.direction==='down'?1:0;
    for(const cell of segment.cells){const p=this.cellCenter(cell),x=p.x+ts*.36,y=p.y+ts*.18;this.routes.moveTo(x-dx*4+dy*3,y-dy*4-dx*3).lineTo(x+dx*4,y+dy*4).lineTo(x-dx*4-dy*3,y-dy*4+dx*3).stroke({color:0xaaffec,width:2});}
   }
   if(fixture.kind==='comet')for(const [i,p] of fixture.cells.entries())if(p.r!==fixture.at.r||p.c!==fixture.at.c){const node=this.entity(`${fixture.id}:part:${i}`,p,this.textures.cometOverlay,.78);this.nodes.delete(`${fixture.id}:part:${i}`);node.alpha=.9;}
  }
  if(scene.rendezvous)for(const [index,id] of scene.rendezvous.endpointIds.entries()){
   const endpoint=scene.geometry.endpoints.find(e=>e.id===id);if(!endpoint)continue;
   const at=this.cellCenter(endpoint.at),node=new Container();node.position.set(at.x,at.y);this.content.addChild(node);
   this.rendezvousPads.set(id,addRendezvousPad(node,index+1,rendezvousPadState(scene,index),ts));
  }
  const active=scene.crew.filter(c=>c.status==='active');
  for(const crew of active){const riding=scene.actors.some(a=>a.id===crew.carrierId&&a.kind==='moonwhale'),aboard=scene.pieces.some(p=>p.id===crew.carrierId&&(p.kind==='pod'||p.kind==='cargo')&&p.passengerIds.includes(crew.id)),group=active.filter(c=>c.at.r===crew.at.r&&c.at.c===crew.at.c),i=group.indexOf(crew),node=this.entity(crew.id,crew.at,(this.vipPortrait(crew.vipId)?this.textures.station.vips[this.vipPortrait(crew.vipId)!]:undefined)??this.textures.survivor,riding?.43:group.length>1?.43:.58);
   const body=node.children[0]!;body.x=(Math.min(i,2)-(Math.min(group.length,3)-1)/2)*ts*.22;body.visible=i<3;

   if(riding)body.y=-ts*.35;
   if(scene.shelterCrewIds.includes(crew.id))this.shelterBadge(node,shelterVisualState(crew),ts);
   if(i===0)this.label(crewGroupLabel(group,riding||aboard),node,riding?-ts*.64:-ts*.39,Math.max(10,Math.min(13,ts*.2)));
  }
  for(const dock of scene.actors.filter(a=>a.kind==='dock')){
   const marker=new Container(),at=this.cellCenter(dock.entrance),g=new Graphics(),blocked=dockVisualState(scene,dock)==='waiting';
   marker.position.set(at.x,at.y);
   g.roundRect(-ts*.47,-ts*.47,ts*.94,ts*.94,8).fill({color:blocked?0xffba65:0x6df9e6,alpha:.11}).stroke({color:blocked?0xffc576:0xa4fff0,width:3});
   g.circle(0,-ts*.45,ts*.07).fill(blocked?0xffc576:0xa4fff0);marker.addChild(g);
   this.label(blocked?'WAIT':'BOARD',marker,ts*.4,Math.max(9,ts*.15));this.content.addChild(marker);this.dockMarkers.set(dock.id,marker);
  }
  // Fixture counters stay legible when a crew member occupies the same cell.
  for(const p of scene.pieces)if(p.kind==='cargo'){
   const node=new Container(),at=this.cellCenter(p.at),index=scene.geometry.endpoints.filter(e=>e.kind==='exit').findIndex(e=>e.id===p.destinationId),magnet=scene.fixtures.find(f=>f.kind==='magnet'&&f.cargoId===p.id),centered=p.cargoKind==='kit'||!!magnet;
   const text=p.cargoKind==='kit'?`KIT ${scene.actors.filter(a=>a.kind==='repair').findIndex(a=>a.id===p.destinationId)+1}`:magnet?.kind==='magnet'?`BOX ${scene.geometry.endpoints.filter(e=>e.kind==='supply-dock'&&e.active).findIndex(e=>e.id===magnet.dockId)+1}`:p.cargoKind==='key'?`★${scene.fixtures.filter(f=>f.kind==='lock').findIndex(f=>f.id===p.destinationId)+1}`:`↓${index+1}`;
   node.label=centered?'cargo-centered':'cargo-destination';node.position.set(at.x+(centered?0:ts*.3),at.y);this.label(text,node,ts*(centered?.36:.3),Math.max(centered?9:11,Math.min(12,ts*.18)));this.content.addChild(node);this.cargoLabels.set(p.id,node);
  }
  for(const fixture of scene.fixtures){if(fixture.kind==='portal'||fixture.kind==='jelly')continue;const labels=new Container(),p=this.cellCenter(fixture.kind==='gate'?fixture.cells[0]!:fixture.at);labels.position.set(p.x,p.y);
   const text=fixture.kind==='relay'?`${fixture.order} ${relayVisualState(scene,fixture)==='next'?'NEXT':fixture.active?'LIT':'WAIT'}`:fixture.kind==='magnet'?`${scene.geometry.endpoints.filter(e=>e.kind==='supply-dock'&&e.active).findIndex(e=>e.id===fixture.dockId)+1} ${{ready:'PULL',waiting:'WAIT',delivered:'DONE'}[magnetVisualState(scene,fixture)]}`:fixture.kind==='lock'?`LOCK ${scene.fixtures.filter(f=>f.kind==='lock').findIndex(f=>f.id===fixture.id)+1}`:fixture.kind==='gate'?`GATE ${scene.fixtures.filter(f=>f.kind==='gate').findIndex(f=>f.id===fixture.id)+1} ${fixture.open?'OPEN':'CLOSED'}`:fixtureLabel(fixture);
   this.label(text,labels,ts*.39,Math.max(10,Math.min(12,ts*.19)));this.content.addChild(labels);
  }
 }
 interpolate(from:CampaignScene,to:CampaignScene,progress:number,events:readonly CampaignEvent[]):void {
  this.moving=true;
  const falling=events.some(e=>e.type==='refill')&&!this.reducedMotion();
  const fall=Math.min(1,progress/.84);
  const eased=falling?fall*fall+.038*Math.sin(Math.PI*Math.max(0,progress-.84)/.16):1-(1-progress)**3;
  for(const event of events)if(event.type==='relay'){
   const beacon=this.mechanicMarkers?.get(event.relayId);if(!beacon)continue;
   markerPulse(beacon,progress,this.reducedMotion());
   if(event.phase==='activated'){
    beacon.alpha=1;const light=beacon.children.find(child=>child.label==='relay-light');
    if(light instanceof Graphics)light.clear().circle(0,-this.layout.tileSize*.29,this.layout.tileSize*.045).fill(0x9cfff0);
   }
  }
  for(const event of events)if(event.type==='magnet'){
   const winch=this.mechanicMarkers?.get(event.magnetId);if(winch)markerPulse(winch,progress,this.reducedMotion());
   const a=this.cellCenter(event.from),b=this.cellCenter(event.to),ts=this.layout.tileSize,g=this.eventMarker(`magnet:${event.magnetId}`);g.clear();
   if(event.phase==='waiting')g.roundRect(b.x-ts*.44,b.y-ts*.44,ts*.88,ts*.88,8).stroke({color:0xffd080,width:3,alpha:1-progress*.5});
   else {g.moveTo(a.x,a.y).lineTo(b.x,b.y).stroke({color:0xd7b6ff,width:2,alpha:.4});g.circle(this.reducedMotion()?b.x:a.x+(b.x-a.x)*eased,this.reducedMotion()?b.y:a.y+(b.y-a.y)*eased,ts*.28).stroke({color:0x9cfff0,width:2,alpha:1-progress*.7});}
  }
  for(const event of events)if(event.type==='tether'){
   const harness=this.mechanicMarkers?.get(event.actorId);if(harness)harness.alpha=1-progress;
   for(const id of event.passengerIds){const body=this.nodes.get(id)?.children[0];if(body&&!this.reducedMotion())body.y=-this.layout.tileSize*.04*Math.sin(progress*Math.PI);}
  }
  for(const event of events)if(event.type==='repair'){
   const bot=this.mechanicMarkers?.get(event.actorId);if(bot)markerPulse(bot,progress,this.reducedMotion());
   if(event.phase==='collected'&&bot&&progress>=.5){
    let kit=bot.children.find(child=>child.label==='repair-carried-kit');if(!kit){kit=addRepairKit(bot,this.layout.tileSize*.38);kit.label='repair-carried-kit';kit.position.set(this.layout.tileSize*.21,this.layout.tileSize*.17);}kit.alpha=(progress-.5)*2;
   }
   if(event.phase==='repaired'&&event.jobId){
    const site=this.repairSites?.get(event.jobId);if(site)markerPulse(site,progress,this.reducedMotion());
    const at=this.cellCenter(event.at),ts=this.layout.tileSize,g=this.eventMarker(`repair:${event.jobId}`);g.clear();g.roundRect(at.x-ts*.44,at.y-ts*.44,ts*.88,ts*.88,8).stroke({color:0x9cfff0,width:3,alpha:1-progress*.4});
    g.star(at.x,at.y,4,ts*.13,ts*.055).fill({color:0xffe4a7,alpha:this.reducedMotion()?1-progress:Math.sin(progress*Math.PI)});
   }
  }
  const rendezvousDeparture=events.find((e):e is Extract<CampaignEvent,{type:'rendezvous'}>=>e.type==='rendezvous'&&e.phase==='departed');
  if(rendezvousDeparture)for(const id of rendezvousDeparture.endpointIds){const pad=this.rendezvousPads?.get(id);if(pad)markerPulse(pad,progress,this.reducedMotion());}
  for(const event of events)if(event.type==='gravity'){
   const body=this.nodes.get(event.switchId)?.children[0],texture=this.textures.campaign?.[`gravity-pressed-${event.after}`];
   if(body instanceof Sprite&&texture){body.texture=texture;if(!this.reducedMotion())body.rotation=.06*Math.sin(progress*Math.PI);}
  }
  for(const event of events)if(event.type==='phase'){
   const body=this.nodes.get(event.doorId)?.children[0];
   const id:CampaignAssetId=event.phase==='closed'&&progress<.48?'phase-next':`phase-${event.phase==='opened'?'open':event.phase==='closed'?'closed':'pending'}`;
   const texture=this.textures.campaign?.[id];if(body instanceof Sprite&&texture){body.texture=texture;body.alpha=event.phase==='pending'?.7:event.phase==='closed'?.77:.88;}
  }
  for(const event of events)if(event.type==='refill'){
   const piece=to.pieces.find(p=>p.id===event.pieceId);if(!piece||piece.kind!=='tile')continue;
   const node=this.nodes.get(piece.id)??this.entity(piece.id,event.to,this.textures.tile[piece.tier],1);
   const b=this.cellCenter(piece.at),head=this.cellCenter(event.to);
   const depth=Math.max(...events.flatMap(e=>{
    if(e.type!=='refill'||e.segmentId!==event.segmentId||e.to.r!==event.to.r||e.to.c!==event.to.c)return [];
    const end=to.entityPositions[e.pieceId];return end?[Math.abs(end.c-e.from.c)+Math.abs(end.r-e.from.r)]:[];
   }),1);
   const pitch=this.layout.tileSize+this.layout.gap;
   const a={x:b.x+(event.direction==='left'?depth*pitch:0),y:b.y-(event.direction==='down'?depth*pitch:0)};
   const gap=event.direction==='down'?head.y-(a.y+(b.y-a.y)*eased):a.x+(b.x-a.x)*eased-head.x;
   node.position.set(this.reducedMotion()?b.x:a.x+(b.x-a.x)*eased,this.reducedMotion()?b.y:a.y+(b.y-a.y)*eased);node.alpha=this.reducedMotion()?progress:Math.min(1,Math.max(0,1-gap/pitch));
  }
  for(const event of events)if(event.type==='key'&&event.phase==='opened'){
   const body=this.nodes.get(event.keyId)?.children[0],gate=this.nodes.get(event.gateId)?.children[0];
   if(body instanceof Sprite){const texture=this.textures.campaign?.['key-sparkle'];if(texture)body.texture=texture;if(!this.reducedMotion())body.rotation=progress*Math.PI*.6;}
   if(gate instanceof Sprite){const texture=this.textures.campaign?.[progress<.45?'gate-closed':'gate-open'];if(texture)gate.texture=texture;}
  }
  for(const event of events)if(event.type==='garden'&&event.phase==='grown'){
   const body=this.nodes.get(event.gardenId)?.children[0],id:CampaignAssetId=`garden-${(['seed','sprout','bloom','ripe'] as const)[event.stage]!}`,texture=this.textures.campaign?.[id];if(body instanceof Sprite&&texture){body.texture=texture;if(!this.reducedMotion())body.y=this.layout.tileSize*(.2-.05*Math.sin(Math.PI*progress));}
  }
  for(const event of events)if(event.type==='solar'){
   const body=this.nodes.get(event.collectorId)?.children[0],id=event.phase==='activated'&&!this.reducedMotion()&&progress<.7?'solar-pulse':event.phase==='activated'?'solar-ready':'solar-charging',texture=this.textures.campaign?.[id];
   if(body instanceof Sprite&&texture)body.texture=texture;
  }
  for(const event of events)if(event.type==='shelter'){const node=this.nodes.get(event.crewId);if(node){const badge=node.children.find(c=>c.label==='shelter-badge'),texture=this.textures.campaign?.['shelter-happy'];if(badge instanceof Sprite&&texture)badge.texture=texture;const body=node.children[0];if(body&&!this.reducedMotion()){body.y=-this.layout.tileSize*.06*Math.sin(Math.PI*progress);body.rotation=.05*Math.sin(Math.PI*progress);}}}
  for(const event of events)if(event.type==='bridge'){
   const body=this.nodes.get(event.bridgeId)?.children[0],texture=this.textures.campaign?.['bridge-charged'];if(body instanceof Sprite&&texture)body.texture=texture;
   if(event.phase==='opened')for(const [i,panel] of (this.bridgePanels.get(event.bridgeId)??[]).entries()){
    const local=this.reducedMotion()?progress:Math.min(1,Math.max(0,progress*1.3-i*.12));
    const texture=this.textures.campaign?.[local<.65?'bridge-unfolding':'bridge-open'];if(texture)panel.texture=texture;
    panel.alpha=local;panel.height=this.layout.tileSize*1.03*(this.reducedMotion()?1:.35+.65*local);
   }
  }
  for(const event of events)if(event.type==='portal'){
   for(const id of [event.portalId,`${event.portalId}:receiver`]){const sprite=this.nodes.get(id)?.children[0],texture=this.textures.campaign?.[event.phase==='transferred'?'portal-arrival':'portal-waiting'];if(sprite instanceof Sprite&&texture)sprite.texture=texture;}
  }
  for(const event of events)if(event.type==='pirate'){
   const node=this.nodes.get(event.actorId),body=node?.children[0];
   if(body instanceof Sprite){const texture=this.textures.campaign?.[event.phase==='returned'?'pirate-returned':event.phase==='distracted'?'pirate-distracted':'pirate-warning'];if(texture)body.texture=texture;}
   if(event.phase==='returned'){
    const dock=from.geometry.endpoints.find(e=>e.id===event.dockId);if(!dock)continue;
    let parcel=this.returningParcels.get(event.parcelId);if(!parcel){parcel=new Container();this.parcel(parcel,this.layout.tileSize);this.content.addChild(parcel);this.returningParcels.set(event.parcelId,parcel);}
    const a=this.cellCenter(event.at),b=this.cellCenter(dock.at);parcel.position.set(a.x+(b.x-a.x)*eased,a.y+(b.y-a.y)*eased-this.layout.tileSize*.18*Math.sin(Math.PI*progress));
    if(body&&!this.reducedMotion())body.y=-this.layout.tileSize*.25*eased;
   }
  }
  for(const event of events)if(event.type==='dock'){
   const body=this.nodes.get(event.actorId)?.children[0],texture=this.textures.campaign?.[event.phase==='boarded'?'dock-farewell':event.phase==='waiting'?'dock-waiting':'dock-cruising'];
   if(body instanceof Sprite&&texture)body.texture=texture;
  }
  for(const event of events)if(event.type==='current')for(const sprite of this.currentSprites.get(event.routeId)??[]){const texture=this.textures.campaign?.[event.phase==='waiting'?'current-waiting':'current-moving'];if(texture)sprite.texture=texture;sprite.alpha=this.reducedMotion()?1:.8+.2*Math.sin(progress*Math.PI);}
  // Crew spawn events share an arrival group. The final snapshot remains authoritative.
  for(const event of events)if(event.type==='arrival'){
   const wave=from.arrivals.find(a=>a.id===event.arrivalId);if(!wave)continue;const at=this.cellCenter(wave.entry),ts=this.layout.tileSize;
   const texture=this.textures.campaign?.['wave-arrival'];if(this.waveSprite&&texture){this.waveSprite.texture=texture;this.waveSprite.x=ts*.15*eased;this.waveSprite.y=-ts*.08*eased;this.waveSprite.alpha=1-progress;}
   for(const [i,id] of event.crewIds.entries()){
    let node=this.nodes.get(id);if(!node){node=this.entity(id,wave.entry,this.textures.survivor,event.crewIds.length>1?.43:.65);}
    node.position.set(at.x+(i-(event.crewIds.length-1)/2)*ts*.2,at.y-ts*.55*(1-eased));node.alpha=progress;
   }
   if(progress<=.05)this.routes.moveTo(at.x-ts*.22,at.y-ts*.35).quadraticCurveTo(at.x+ts*.4,at.y-ts*.8,at.x,at.y).stroke({color:0xa5fff0,width:2});
  }
  if(!this.reducedMotion()&&progress>.48&&events.some(e=>e.type==='merge')){
   for(const e of events)if(e.type==='spawn'&&e.piece.kind!=='cargo'){
    const p=e.piece,tex=p.kind==='tile'?this.textures.tile[p.tier]:p.kind==='station'?this.textures.dome:this.textures.pod;
    if(p.kind==='station'&&!to.crew.length&&!to.arrivals.length)continue;
    const node=this.nodes.get(p.id)??this.entity(p.id,p.at,tex,1);
    const t=(progress-.48)/.52;
    node.scale.set(1+(t-1)**2*(2.8*(t-1)+1.8));
   }
  }
  const shuffle=events.some(e=>e.type==='shuffle');
  const departures=events.filter(e=>e.type==='remove'&&e.reason==='departure');
  for(const event of departures)if(event.type==='remove'&&event.piece.kind==='cargo')this.exitFrame(event.piece.destinationId,'departure');
  for(const [id,node] of this.nodes){const a=from.entityPositions[id],b=to.entityPositions[id];if(a&&b&&shuffle&&(a.r!==b.r||a.c!==b.c)){
    // A shuffle changes layout in one beat. Never fly riders across unrelated tiles.
    const pos=this.cellCenter(progress<.5?a:b);
    node.position.set(pos.x,pos.y);
    if(!this.reducedMotion())node.alpha=Math.abs(2*progress-1);
   }else if(a&&b){const start=this.dragPositions?.get(id)??this.cellCenter(a),end=this.cellCenter(b);if(this.dragPositions?.has(id))node.scale.set(1+(node.scale.x-1)*(1-eased));node.position.set(start.x+(end.x-start.x)*eased,start.y+(end.y-start.y)*eased);}else if(a&&!b)node.alpha=1-progress;
   const homecoming=events.find(e=>e.type==='crew'&&e.crewId===id&&e.before?.status==='active'&&e.after?.status==='housed');
   if(homecoming?.type==='crew'&&a&&!this.reducedMotion()){
    // Celebrate at the actual landing cell. A distant station may belong
    // to another route and must never attract a rescued sprite.
    const start=this.cellCenter(a),hop=Math.sin(progress*Math.PI);
    node.position.set(start.x,start.y-this.layout.tileSize*.13*hop);
    node.scale.set(1+.14*hop);
    node.alpha=Math.min(1,(1-progress)*3);
    const body=node.children[0];
    if(body instanceof Sprite&&this.textures.survivorWave&&body.texture===this.textures.survivor)body.texture=this.textures.survivorWave;
    for(const label of node.children.slice(1))label.alpha=1-Math.min(1,progress*4);
   }
   const magnetic=events.find((e):e is Extract<CampaignEvent,{type:'magnet'}>=>e.type==='magnet'&&e.cargoId===id&&e.phase!=='waiting');
   if(magnetic){const start=this.cellCenter(magnetic.from),end=this.cellCenter(magnetic.to);node.position.set(start.x+(end.x-start.x)*eased,start.y+(end.y-start.y)*eased);}
   const collected=events.find((e):e is Extract<CampaignEvent,{type:'repair'}>=>e.type==='repair'&&e.phase==='collected'&&e.kitId===id);
   if(collected&&a){const start=this.cellCenter(a),end=this.cellCenter(collected.at);node.position.set(start.x+(end.x-start.x)*eased,start.y+(end.y-start.y)*eased-(this.reducedMotion()?0:this.layout.tileSize*.12*Math.sin(progress*Math.PI)));}
   const departingPod=from.pieces.find(p=>p.id===id&&p.kind==='pod');
   if(rendezvousDeparture&&a&&(rendezvousDeparture.passengerIds.includes(id)||(departingPod?.kind==='pod'&&departingPod.passengerIds.some(guest=>rendezvousDeparture.passengerIds.includes(guest))))){
    if(!this.reducedMotion())node.y=this.cellCenter(a).y-this.layout.tileSize*.35*eased;
    node.alpha=1-progress;
   }
   const portal=events.find(e=>e.type==='portal'&&e.phase==='transferred'&&(e.pieceId===id||e.passengerIds.includes(id)));
   if(portal?.type==='portal'){
    const at=this.cellCenter(progress<.5?portal.from:portal.to);node.position.set(at.x,at.y);
    if(!this.reducedMotion())node.scale.set(Math.max(.02,Math.abs(progress*2-1)));
    else node.alpha=progress<.5?1:Math.min(1,progress*2);
   }
   const pup=from.actors.find(actor=>actor.id===id&&actor.kind==='pup'),body=node.children[0];
   if(pup&&body instanceof Sprite){const walking=events.some(e=>e.type==='move'&&e.entityId===id),arriving=events.some(e=>e.type==='actor'&&e.actorId===id&&e.after===null);
    if(walking||arriving){const texture=this.textures.campaign?.[arriving?'pup-complete':'pup-walking'];if(texture)body.texture=texture;
    body.rotation=this.reducedMotion()?0:Math.sin(progress*Math.PI*4)*.035;
    body.y=this.reducedMotion()?0:-Math.abs(Math.sin(progress*Math.PI*2))*this.layout.tileSize*.04;
    if(arriving&&!this.reducedMotion())node.scale.set(1+Math.sin(progress*Math.PI)*.08);
    }
   }
   if(from.actors.some(actor=>actor.id===id&&actor.kind==='repair')&&body?.label==='repair-bot'&&events.some(e=>e.type==='move'&&e.entityId===id)){
    body.y=-this.layout.tileSize*.04-(this.reducedMotion()?0:Math.abs(Math.sin(progress*Math.PI*2))*this.layout.tileSize*.025);
    body.rotation=this.reducedMotion()?0:Math.sin(progress*Math.PI*2)*.025;
   }
   const hop=events.find(e=>e.type==='transfer'&&e.crewId===id&&from.actors.some(a=>a.id===e.fromCarrierId&&a.kind==='moonwhale'));
   if(hop?.type==='transfer'){
    const body=node.children[0];if(body){body.y=-this.layout.tileSize*(.35*(1-eased)+.2*Math.sin(Math.PI*progress));body.width=this.layout.tileSize*(.43+.22*eased);body.height=this.layout.tileSize*(.43+.22*eased);}
    for(const label of node.children.slice(1))label.alpha=1-progress;
    const whale=this.nodes.get(hop.fromCarrierId!)?.children[0],texture=this.textures.campaign?.['whale-ready'];if(whale instanceof Sprite&&texture)whale.texture=texture;
   }
   if(a&&!b&&!magnetic&&departures.some(e=>e.type==='remove'&&(e.piece.id===id||e.piece.kind==='cargo'&&e.piece.passengerIds.includes(id))))node.y=this.cellCenter(a).y+this.layout.tileSize*.22*eased;
   const merge=events.find(e=>e.type==='merge'&&e.pieceIds.includes(id));if(merge?.type==='merge'){const at=this.cellCenter(merge.at);const start=a?this.cellCenter(a):at;
    node.position.set(start.x+(at.x-start.x)*eased,start.y+(at.y-start.y)*eased);node.scale.set(1-.52*progress);node.alpha=Math.min(1,(1-progress)*3);}
   const label=this.cargoLabels.get(id);if(label){label.position.set(node.x+(label.label==='cargo-centered'?0:this.layout.tileSize*.3),node.y);label.alpha=node.alpha;}
  }
  for(const [id,marker] of this.dockMarkers){const a=from.actors.find((x):x is Extract<typeof x,{kind:'dock'}>=>x.id===id&&x.kind==='dock'),b=to.actors.find((x):x is Extract<typeof x,{kind:'dock'}>=>x.id===id&&x.kind==='dock');if(!a||!b)continue;
   const start=this.cellCenter(a.entrance),end=this.cellCenter(b.entrance);marker.position.set(start.x+(end.x-start.x)*eased,start.y+(end.y-start.y)*eased);
  }
 }
 hint(action:CampaignAction|null,departureExitIds:readonly string[]=[]):void {this.hints.clear();for(const id of this.exitSprites.keys())this.exitFrame(id,departureExitIds.includes(id)?'ready':exitVisualState(this.scene,id));if(!action||action.type==='booster')return;
  if(action.type==='translate'){
   const actor=this.scene.actors.find(a=>a.id===action.actorId);if(actor?.kind==='tether'){
    const ts=this.layout.tileSize;
    for(const cell of [actor.at,{r:actor.at.r+actor.offset.r,c:actor.at.c+actor.offset.c}]){
     const a=this.cellCenter(cell),b=this.cellCenter({r:cell.r+action.dr,c:cell.c+action.dc});
     this.hints.roundRect(a.x-ts*.46,a.y-ts*.46,ts*.92,ts*.92,8).stroke({color:0xe4ffce,width:3});
     this.hints.roundRect(b.x-ts*.46,b.y-ts*.46,ts*.92,ts*.92,8).fill({color:0xffe3a3,alpha:.13}).stroke({color:0xffe3a3,width:3});
    }return;
   }
  }
  const from=action.type==='swap'?action.from:this.scene.actors.find(a=>a.id===action.actorId)?.at;if(!from)return;
  const to=action.type==='swap'?action.to:{r:from.r+action.dr,c:from.c+action.dc},a=this.cellCenter(from),b=this.cellCenter(to),ts=this.layout.tileSize;
  this.focus([from,to]);
  const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
  this.hints.circle(x,y,ts*.115).fill(0x2a2467).stroke({color:0xfff5a9,width:2});
  const dx=(to.c-from.c)*ts*.05,dy=(to.r-from.r)*ts*.05;
  this.hints.moveTo(x-dx*.5+dy,y-dy*.5-dx).lineTo(x+dx*.55,y+dy*.55)
   .lineTo(x-dx*.5-dy,y-dy*.5+dx).stroke({color:0xfff5a9,width:Math.max(2,ts*.035),cap:'round',join:'round'});
 }
}
