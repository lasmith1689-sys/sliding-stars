import {expect,it} from 'vitest';
import {getCampaignLevel} from '../../src/campaign/catalog';
import {transition} from '../../src/campaign/engine/turn';
import {loadCampaignLevel} from '../../src/campaign/engine/load';
import {swipeFrame} from '../../src/input/campaignDrag';
import {campaignCellAt,computeCampaignLayout} from '../../src/render/layout';
import {recoverStationPickups,recoverEmptyShuttles} from '../../src/session/campaignRecovery';
import {createCampaignSave} from '../../src/session/campaignSession';
import {parseSaveV2} from '../../src/session/storage';
import {baseLevel,baseState,mergeSwap} from './fixtures/base';

it.each([0,1])('building a station finishes mission one in either direction, starting in column %i',async c=>{
 const state=loadCampaignLevel((await getCampaignLevel(1))!);
 const result=transition(state,{type:'swap',from:{r:2,c},to:{r:2,c:1-c}});
 expect(result.state).toMatchObject({turn:1,status:'won',points:350});
 expect(result.events.filter(e=>e.type==='crew'&&e.after?.status==='housed')).toHaveLength(1);
});

it.each([1,9])('credits the old mission one screenshot at turn %i exactly once',async turn=>{
 const save=createCampaignSave((await getCampaignLevel(1))!);
 if(save.active.kind!=='campaign')throw Error('Expected campaign');
 const s=save.active.state;
 s.turn=turn;s.points=turn===1?150:410;save.wallet.coins+=s.points;
 const grid=turn===1?'124121S32':'412422S23';
 s.pieces=s.pieces.map(({id,at})=>{
  const cell=grid[at.r*3+at.c]!;
  return cell==='S'?{id:'entity-1',at,kind:'station',facing:'right'}:{id,at,kind:'tile',tier:Number(cell) as 1|2|3|4};
 });
 s.nextEntityId=2;
 Object.assign(s.crew[0]!,turn===1?{at:{r:2,c:1},rescueMoves:19}:{at:{r:0,c:0},rescueMoves:null});
 const fixed=recoverStationPickups(parseSaveV2(save));
 expect(fixed.active).toMatchObject({state:{turn,status:'won'}});
 expect(fixed.wallet.coins).toBe(save.wallet.coins+200);
 expect(fixed.completedCampaignIds).toEqual([1]);
 expect(recoverStationPickups(parseSaveV2(fixed))).toEqual(fixed);
});

it.each([[0,1],[0,2],[2,1],[2,2]])('accepts a short swipe on photo two at %i,%i after vertical drift',(r,c)=>{
 const level=baseLevel([[4,1,2],[4,2,2],['S',2,3]]);
 Object.assign(level.crew[0]!,{at:{r:0,c:0},rescueMoves:null});
 const s=baseState(level);s.turn=9;
 const from={r,c},sign=c===1?1:-1;
 const start=swipeFrame(s,from,1,8,114,null);
 expect(start.ready).toBe(false);
 for(const dy of [8,r===0?23:-23]){
  const f=swipeFrame(s,from,21*sign,dy,114,start.axis);
  expect(f.ready).toBe(true);
  expect(f.to).toEqual({r,c:3-c});
  const result=transition(s,{type:'swap',from,to:f.to});
  expect(result.accepted).toBe(true);
  expect(result.events.some(e=>e.type==='merge'&&e.before===2&&e.cells.length===3)).toBe(true);
 }
});

it('keeps clear vertical motion vertical and makes the small seams touchable',()=>{
 const s=baseState(),layout=computeCampaignLayout(4,4,390,664);
 const {originX:x,originY:y,tileSize:t,gap}=layout;
 expect(campaignCellAt(layout,s.geometry.mask,[],x+t+gap*.25,y+t/2)).toEqual({r:0,c:0});
 expect(campaignCellAt(layout,s.geometry.mask,[],x+t+gap*.75,y+t/2)).toEqual({r:0,c:1});
 expect(campaignCellAt(layout,s.geometry.mask,[],x-.01,y+t/2)).toBeNull();
 expect(swipeFrame(s,{r:0,c:0},10,30,88,'h').axis).toBe('v');
});

it('a distant match on move five cannot rescue a rider on unsafe terrain',()=>{
 const level=baseLevel();
 level.crew.push({...level.crew[0]!,id:'rider',at:{r:0,c:0}});
 const s=baseState(level);
 s.turn=3;
 expect(transition(s,mergeSwap).state.crew[1]!.status).toBe('active');
 s.turn=4;
 expect(transition(s,mergeSwap).state.crew.map(c=>c.status)).toEqual(['active','active']);
});

it('records one local landing per astronaut on Mission 3 and wins on the second',async()=>{
 const initial=loadCampaignLevel(await getCampaignLevel(3));
 const first=transition(initial,{type:'swap',from:{r:2,c:1},to:{r:3,c:1}});
 expect(first.state.crew.map(c=>c.status)).toEqual(['housed','active']);
 expect(first.state.goalProgress[0]!.completedIds).toHaveLength(1);
 const second=transition(first.state,{type:'swap',from:{r:5,c:1},to:{r:5,c:2}});
 expect(second.state.status).toBe('won');
 expect(second.state.goalProgress[0]!.completedIds).toHaveLength(2);
 for(const state of [first.state,second.state]){
  const c=state.crew.filter(c=>c.status==='housed').at(-1)!;
  expect(state.pieces.find(p=>p.at.r===c.at.r&&p.at.c===c.at.c)).toMatchObject({kind:'tile',tier:4});
 }
});
it('turns the Mission 5 four-match into terrain and repairs the old empty ship once',async()=>{
 const save=createCampaignSave(await getCampaignLevel(5));
 if(save.active.kind!=='campaign')throw Error();
 const first=transition(save.active.state,{type:'swap',from:{r:1,c:2},to:{r:2,c:2}});
 const second=transition(first.state,{type:'swap',from:{r:2,c:3},to:{r:2,c:4}});
 expect(second.state.turn).toBe(2);
 expect(second.state.pieces.some(p=>p.kind==='pod')).toBe(false);
 expect(second.events.some(e=>e.type==='merge'&&e.before===1&&e.after===3&&e.cells.length===4)).toBe(true);
 const state=structuredClone(second.state);
 const grid='12121'+'212_1'+'12P12'+'132S1';
 for(const p of state.pieces)if(p.kind==='tile'&&grid[p.at.r*5+p.at.c]!=='P')p.tier=Number(grid[p.at.r*5+p.at.c]) as 1|2|3;
 save.wallet.coins=2570;
 const i=state.pieces.findIndex(p=>p.at.r===2&&p.at.c===2);
 const p=state.pieces[i]!;
 state.pieces[i]={kind:'pod',id:p.id,at:p.at,passengerIds:[]};
 save.active={kind:'campaign',state,events:[]};
 const fixed=recoverEmptyShuttles(parseSaveV2(save));
 if(fixed.active.kind!=='campaign')throw Error();
 expect(fixed.active.state.pieces.some(p=>p.kind==='pod')).toBe(false);
 expect(fixed.active.state.turn).toBe(2);expect(fixed.wallet).toEqual(save.wallet);
 expect(fixed.active.state.fixtures).toEqual(state.fixtures);
 expect(recoverEmptyShuttles(fixed)).toBe(fixed);
 expect(transition(fixed.active.state,{type:'swap',from:{r:0,c:1},to:{r:1,c:1}}).state.status).toBe('won');
});

it('finishes an old Mission 3 with both guests already landed and no station, exactly once',async()=>{
 const save=createCampaignSave(await getCampaignLevel(3));
 if(save.active.kind!=='campaign')throw Error();
 const state=save.active.state;
 state.turn=2;
 state.crew.forEach((c,i)=>{c.at={r:4,c:i?3:1};c.rescueMoves=null;});
 const fixed=recoverStationPickups(parseSaveV2(save));
 expect(fixed.active).toMatchObject({state:{turn:2,status:'won'}});
 expect(fixed.station.totalRescued).toBe(2);
 expect(fixed.station.collectedVips).toContain('botanist');
 expect(fixed.wallet.coins).toBe(save.wallet.coins+400);
 expect(recoverStationPickups(parseSaveV2(fixed))).toEqual(fixed);
});
