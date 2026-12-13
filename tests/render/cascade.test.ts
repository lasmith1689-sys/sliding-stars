import {expect,it} from 'vitest';
import {getAuthoredLessonLevel} from '../../src/campaign/lessons';
import {loadCampaignLevel} from '../../src/campaign/engine/load';
import {transition} from '../../src/campaign/engine/turn';
import {lessonSolutionTraces} from '../../src/campaign/content/lesson-solutions.dev';
import {animationGroups} from '../../src/render/campaign/animator';
import {applySceneEvents,makeScene} from '../../src/render/campaign/snapshot';

it('animates a merge with its replacement, then fills multiple vacancies at once',()=>{
 const state=loadCampaignLevel(getAuthoredLessonLevel(1)!);
 const {events}=transition(state,{type:'swap',from:{r:2,c:0},to:{r:2,c:1}});
 const beats=animationGroups(events);
 expect(beats[0]!.filter(e=>e.type==='move')).toHaveLength(2);
 expect(beats[1]!.map(e=>e.type)).toEqual(expect.arrayContaining(['merge','remove','spawn','points']));
 expect(beats[2]!.filter(e=>e.type==='refill')).toHaveLength(2);
 expect(beats.flat()).toEqual(events);
});
it('preserves ordered events and final entity positions over a sequence of moves and cascades',()=>{
 for(const trace of lessonSolutionTraces.slice(0,6)){
  let state=loadCampaignLevel(getAuthoredLessonLevel(trace.levelId)!);
  for(const action of trace.actions){
   const result=transition(state,action);
   const groups=animationGroups(result.events);
   expect(groups.flat()).toEqual(result.events);
   const after=groups.reduce(applySceneEvents,makeScene(state));
   expect(after.entityPositions).toEqual(makeScene(result.state).entityPositions);
   state=result.state;
  }
 }
});
