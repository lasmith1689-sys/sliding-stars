import {expect,it} from 'vitest';
import {getAuthoredLessonLevel} from '../../src/campaign/lessons';
import {lessonTeachingActions} from '../../src/campaign/content/lesson-solutions.dev';
import {loadCampaignLevel} from '../../src/campaign/engine/load';
import {transition,createCampaignEngine} from '../../src/campaign/engine/turn';
import {campaignModules} from '../../src/campaign/mechanics/registry';
import {CampaignSession,createCampaignSave} from '../../src/session/campaignSession';
import {loadSave} from '../../src/session/storage';
import {MemoryStorage} from '../session/fixtures/legacy';
it('276 delivers by current before the recovery shuffle can move the guest',()=>{
 const l=getAuthoredLessonLevel(276)!,action=lessonTeachingActions[276]![0]!;
 const result=transition(loadCampaignLevel(l),action);
 expect(result.state.status).toBe('won');
 const shift=result.events.findIndex(e=>e.type==='current'&&e.phase==='shifted');
 const pickup=result.events.findIndex(e=>e.type==='crew'&&e.after?.status==='housed');
 expect(shift).toBeGreaterThanOrEqual(0);
 expect(pickup).toBeGreaterThan(shift);
 expect(result.state.crew[0]!.at).toEqual({r:2,c:1});
});
it.each([277,278,279,280])('lesson %i wins with its current but the same actual trace cannot win without its transport',id=>{
 const l=getAuthoredLessonLevel(id)!,disabled=createCampaignEngine(campaignModules.map(m=>m.id==='currents'?{...m,environment:()=>{}}:m));let s=loadCampaignLevel(l),off=loadCampaignLevel(l),shifts=0;
 for(const action of lessonTeachingActions[id]!){const r=transition(s,action);expect(r.accepted).toBe(true);shifts+=r.events.filter(e=>e.type==='current'&&e.phase==='shifted').length;s=r.state;off=disabled.transition(off,action).state;}
 expect(shifts).toBeGreaterThan(0);expect(s.status).toBe('won');expect(off.status).not.toBe('won');
});
it('saves and reloads a waiting cycle without changing the next whale/current decisions',()=>{
 const store=new MemoryStorage(),session=new CampaignSession(createCampaignSave(getAuthoredLessonLevel(280)!),store),actions=lessonTeachingActions[280]!;
 for(const action of actions.slice(0,2)){expect(session.dispatch(action)!.accepted).toBe(true);session.finishPresentation();}
 const reload=new CampaignSession(loadSave(store)!,store);reload.finishPresentation();
 for(const action of actions.slice(2)){expect(reload.dispatch(action)).toEqual(session.dispatch(action));session.finishPresentation();reload.finishPresentation();}
 if(reload.save.active.kind!=='campaign')throw Error();expect(reload.save.active.state.status).toBe('won');
});
