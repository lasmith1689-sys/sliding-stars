import {it,expect} from 'vitest';
import {getCampaignChapter,getCampaignLevel} from '../../src/campaign/catalog';
import {loadCampaignLevel} from '../../src/campaign/engine/load';
import {transition} from '../../src/campaign/engine/turn';
import {matchesFilter,missionLabel} from '../../src/ui/releaseNavigation';
import {contact,previewHits} from '../../src/meta/shootingStars';
import {createCampaignSave} from '../../src/session/campaignSession';
import {migrateRetiredBetaMission} from '../../src/session/adapter';
import {MemoryStorage} from '../session/fixtures/legacy';

it('varies the first orbit and keeps mixed boards discoverable',async()=>{
 const chapter=await getCampaignChapter(1);
 const open=chapter.slice(8,15);
 expect(new Set(open.map(l=>JSON.stringify(l.geometry.mask))).size).toBe(7);
 expect(new Set(open.map(l=>l.geometry.cols+'x'+l.geometry.rows)).size).toBeGreaterThanOrEqual(6);
 const completed=new Set([22]);
 const combos=chapter.filter(l=>matchesFilter(l,'Combos',completed));
 expect(combos.filter(l=>missionLabel(l)==='Ice + Crates').length).toBeGreaterThanOrEqual(5);
 expect(combos.some(l=>l.id===15)).toBe(true);
 const level=chapter[21]!;
 expect(matchesFilter(level,'Unfinished',completed)).toBe(false);
 expect(matchesFilter(level,'All',completed)).toBe(true);
 expect(level).toEqual(await getCampaignLevel(22));
});

it('shows both impacts on the Mission 22 swipe and then removes the ice and one crate hit',async()=>{
 const state=loadCampaignLevel(await getCampaignLevel(22));
 const action={type:'swap' as const,from:{r:2,c:2},to:{r:2,c:3}};
 const hits=previewHits(state,contact(state,action.from,action.to));
 expect(hits.cells).toHaveLength(2);
 expect(hits.message).toMatch(/ice.*crate|crate.*ice/);
 const next=transition(state,action);
 expect(next.accepted).toBe(true);
 expect(next.state.fixtures).toMatchObject([{kind:'crate',hp:2}]);
 expect(state.fixtures).toHaveLength(2);
});

it('refreshes only untouched opening layouts and never charges another attempt',async()=>{
 const board=await getCampaignLevel(22);
 board.metadata.purposeTags=board.metadata.purposeTags.filter(t=>t!=='constellation-layout-v1');
 const save=createCampaignSave(board),storage=new MemoryStorage();
 const revised=await migrateRetiredBetaMission(save,storage);
 expect(revised.attempts).toEqual(save.attempts);
 expect(revised.wallet).toEqual(save.wallet);
 expect(revised.active).toMatchObject({state:{level:await getCampaignLevel(22)}});
 expect(await migrateRetiredBetaMission(revised,storage)).toBe(revised);
 const assisted={...save,activeAssisted:true};
 expect(await migrateRetiredBetaMission(assisted,storage)).toBe(assisted);
 if(save.active.kind!=='campaign')throw Error('Campaign expected');
 save.active.state=transition(save.active.state,{type:'swap',from:{r:2,c:2},to:{r:2,c:3}}).state;
 expect(await migrateRetiredBetaMission(save,storage)).toBe(save);
});
