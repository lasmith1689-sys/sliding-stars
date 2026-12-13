import {expect,it} from 'vitest';
import {getAuthoredLessonLevel} from '../../src/campaign/lessons';
import {loadCampaignLevel} from '../../src/campaign/engine/load';
import {legalActions} from '../../src/campaign/engine/actions';
import {transition} from '../../src/campaign/engine/turn';
import {contact,firstMerge,shootingStar,starClaim,starCount} from '../../src/meta/shootingStars';
import {CampaignSession,createCampaignSave} from '../../src/session/campaignSession';
import {loadSave} from '../../src/session/storage';
import {MemoryStorage} from '../session/fixtures/legacy';

it('offers a real, catchable tile without changing pieces or the random stream',()=>{
 expect(shootingStar(loadCampaignLevel(getAuthoredLessonLevel(1)!),[])).toBeNull();
 for(const id of [2,3,4,5]){
  const state=loadCampaignLevel(getAuthoredLessonLevel(id)!);
  const before=structuredClone(state),star=shootingStar(state,[]);
  expect(star).toBeTruthy();
  expect(shootingStar(structuredClone(state),[])).toBe(star);
  expect(shootingStar(state,[starClaim(id)])).toBeNull();
  expect(legalActions(state).some(action=>action.type==='swap'&&
   contact(state,action.from,action.to).length>0&&
   transition(state,action).events.some(e=>e.type==='merge'&&e.pieceIds.includes(star!)))).toBe(true);
  expect(state).toEqual(before);
 }
});
it('banks the third star and tractor in the same save, exactly once through restart and reload',()=>{
 const store=new MemoryStorage(),save=createCampaignSave(getAuthoredLessonLevel(3)!);
 if(save.active.kind!=='campaign')throw Error();
 const state=save.active.state,star=shootingStar(state,[]);
 save.rewardLedger.push(starClaim(2),starClaim(4));
 const action=legalActions(state).find(a=>transition(state,a).events.some(e=>e.type==='merge'&&e.pieceIds.includes(star!)))!;
 const game=new CampaignSession(save,store);
 expect(game.dispatch({type:'swap',from:{r:0,c:1},to:{r:0,c:1}})?.accepted).toBe(false);
 expect(starCount(game.save.rewardLedger)).toBe(2);
 expect(game.dispatch(action)?.accepted).toBe(true);
 expect(game.save.wallet.inventory.tractor).toBe(1);
 const resume=new CampaignSession(loadSave(store)!,store);
 resume.restart();
 expect(resume.dispatch(action)?.accepted).toBe(true);
 const saved=loadSave(store)!;
 expect(starCount(saved.rewardLedger)).toBe(3);
 expect(saved.wallet.inventory.tractor).toBe(1);
 expect(saved.activeAssisted).toBe(false);
});

it('previews the real first merge and its directional anchor for both swipe directions',()=>{
 let count=0;
 for(const id of [1,2,3,4,5]){
  const state=loadCampaignLevel(getAuthoredLessonLevel(id)!);
  for(const action of legalActions(state)){
   if(action.type!=='swap')continue;
   const hit=firstMerge(contact(state,action.from,action.to),action.to);
   const merge=transition(state,action).events.find(e=>e.type==='merge');
   expect(hit).toEqual(merge?{at:merge.at,result:merge.after,large:merge.cells.length>=4}:null);
   count++;
  }
 }
 expect(count).toBeGreaterThan(10);
});
