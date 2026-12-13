import {expect,it} from 'vitest';
import {EXTRAS_KEY,loadExtras,recordFinish,saveExtras} from '../../src/meta/extras';
import {homeProgress} from '../../src/meta/stationProgress';
import {emptyStation} from '../../src/meta/station';
const memory=()=>{const m=new Map<string,string>();return {getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v);}};};
it('keeps the best finish and prefers a clean one at equal moves',()=>{
 let e=loadExtras(memory());
 e=recordFinish(e,7,5,true);expect(e.best['7']).toBe(5);expect(e.assistedBest).toEqual(['7']);
 e=recordFinish(e,7,6,false);expect(e.best['7']).toBe(5);
 e=recordFinish(e,7,5,false);expect(e.assistedBest).toEqual([]);
 e=recordFinish(e,7,3,false);expect(e.best['7']).toBe(3);
});
it('round-trips and survives damaged or missing storage',()=>{
 const store=memory();saveExtras(recordFinish({best:{},assistedBest:[],soundDefaulted:true},2,2,false),store);
 expect(loadExtras(store)).toEqual({best:{'2':2},assistedBest:[],soundDefaulted:true});
 store.setItem(EXTRAS_KEY,'{bad');expect(loadExtras(store).best).toEqual({});
 store.setItem(EXTRAS_KEY,JSON.stringify({best:{x:1,'3':-2,'4':2}}));expect(loadExtras(store).best).toEqual({'4':2});
 expect(loadExtras(null).soundDefaulted).toBe(false);
});
it('describes the next home-station step',()=>{
 const s=emptyStation();
 expect(homeProgress(s)).toMatchObject({ready:false,chip:'0/3'});
 expect(homeProgress({...s,stationRescued:2}).line).toBe('1 more rescue until your next room at home.');
 expect(homeProgress({...s,stationRescued:3}).chip).toBe('★ VIP');
 expect(homeProgress({...s,stationRescued:3,collectedVips:['botanist']})).toMatchObject({ready:true,chip:'Build!'});
});
