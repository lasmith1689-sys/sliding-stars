import {it,expect} from 'vitest';
import {circuit,localDay,rotate,powered,dailyCount,prizes} from '../../src/meta/expeditions';
import {world} from '../../src/meta/worlds';
import {creditChain,earnedChain} from '../../src/meta/chain';
import {CampaignSession,createCampaignSave} from '../../src/session/campaignSession';
import {baseLevel,mergeSwap} from '../campaign/fixtures/base';
import {MemoryStorage} from '../session/fixtures/legacy';
import {loadSave} from '../../src/session/storage';

it('connects all 100 distinct charts and a full leap year of daily puzzles using only clockwise turns',()=>{
 const solutions=new Set<string>(),starts=new Set<string>();
 for(let i=0;i<466;i++){
  const {solution,grid}=circuit(i<100?(i+1)*10:0,20000+i);
  const count=solution.filter(Boolean).length;
  expect(count).toBeGreaterThan(36);
  if(i<100)solutions.add(solution.join(','));
  starts.add(grid.join(','));
  expect(powered(grid).size).toBeLessThan(count);
  for(let j=0;j<grid.length;j++){
   for(let turn=0;grid[j]!==solution[j]&&turn<3;turn++)grid[j]=rotate(grid[j]!);
  }
  expect(grid).toEqual(solution);
  expect(powered(grid).size).toBe(count);
 }
 expect(solutions.size).toBe(100);expect(starts.size).toBe(466);
});
it('changes daily puzzles at local midnight even across daylight saving transitions',()=>{
 const morning=localDay(new Date(2026,2,8,0,1)),evening=localDay(new Date(2026,2,8,23,59));
 expect(circuit(0,morning)).toEqual(circuit(0,evening));
 expect(localDay(new Date(2026,2,9))).toBe(morning+1);
 expect(circuit(0,morning+1).grid).not.toEqual(circuit(0,morning).grid);
});
it('keeps daily unlocks and challenge awards through reload without replacing an active rescue',()=>{
 const store=new MemoryStorage(),save=createCampaignSave(baseLevel());
 save.completedCampaignIds.push(10);
 const game=new CampaignSession(save,store);
 expect(game.claimExpedition('circuit/20')).toBe(false);
 expect(game.claimExpedition('circuit/10')).toBe(true);
 for(let i=0;i<prizes.length;i++)expect(game.claimExpedition('daily/'+(20000+i))).toBe(true);
 const loaded=new CampaignSession(loadSave(store)!,store);
 expect(dailyCount(loaded.save.rewardLedger)).toBe(8);
 expect(loaded.claimExpedition('daily/20000')).toBe(false);
 expect(loaded.claimExpedition('circuit/10')).toBe(false);
 expect(loaded.save.wallet.coins).toBe(save.wallet.coins+100);
 expect(loaded.claimExpedition('daily/20008')).toBe(true);
 expect(loaded.save.wallet.coins).toBe(save.wallet.coins+175);
 expect(loaded.save.active).toEqual(save.active);
 expect(loaded.save.completedCampaignIds).toEqual([10]);
});
it('pays each new chain depth once per level and reports earnings only on the paying attempt',()=>{
 const game=new CampaignSession(createCampaignSave(baseLevel()),new MemoryStorage());
 const merge=game.dispatch(mergeSwap)!.events.find(e=>e.type==='merge')!;
 const events=Array.from({length:7},(_,i)=>({...merge,timingGroup:i}));
 const ledger:string[]=[];
 creditChain(events.slice(0,3),ledger,1,1);
 expect(earnedChain(ledger,1,1)).toBe(60);
 expect(creditChain(events.slice(0,3),ledger,1,2)).toEqual([]);
 creditChain(events,ledger,1,2);
 expect(earnedChain(ledger,1,2)).toBe(60+80+100+100);
 expect(earnedChain(ledger,1,3)).toBe(0);
 expect(earnedChain(ledger,11,2)).toBe(0);
});
it('has a separate sky and score for each constellation',()=>{
 const themes=Array.from({length:20},(_,i)=>world(50*i+1));
 for(const key of ['sky','melody'] as const)expect(new Set(themes.map(t=>t[key])).size).toBe(20);
 expect(world(50)).toEqual(world(1));expect(world(1000)).toEqual(themes.at(-1));
});
