// Offline pass over the shipped catalog. Every change must preserve a concrete,
// booster-free solution. Run without --publish first to inspect the distribution.
import {rolldown} from 'rolldown';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const bundle=await rolldown({input:'scripts/campaign/physics-runtime.ts'});
const built=await bundle.generate({format:'esm'});await bundle.close();
const api=await import('data:text/javascript;base64,'+Buffer.from(built.output[0].code).toString('base64'));
const folder='src/campaign/content/',out='validation/campaign/generated/';
const read=async path=>JSON.parse(await readFile(path,'utf8'));
const suffix=i=>String(i+1).padStart(2,'0')+'.json';
const chapters=await Promise.all(Array.from({length:20},(_,i)=>read(folder+'chapter-'+suffix(i))));
const levels=chapters.flat(),proofs=await read(out+'proofs.json'),manifest=await read(out+'manifest.json');
const tag='constellation-layout-v1';
const key=p=>p.r+','+p.c;
const size=g=>g.rows+'x'+g.cols;
const mask=g=>g.mask.map(row=>row.map(Number).join('')).join('/');
const touches=(merge,p)=>merge.cells.some(q=>Math.abs(p.r-q.r)+Math.abs(p.c-q.c)===1);
const seeded=id=>{let seed=id*317+943;return n=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor(n*seed/4294967296)}};
const stats=()=>{
 const sizes={},pairs={},masks=new Set();let together=0,repeats=0;
 levels.forEach((l,i)=>{
  const g=l.geometry,s=size(g);masks.add(mask(g));sizes[s]=(sizes[s]??0)+1;
  if(i&&size(levels[i-1].geometry)===s)repeats++;
  if(l.mechanics.length>=2){together++;const p=l.mechanics.map(m=>m.id).sort().join('+');pairs[p]=(pairs[p]??0)+1;}
 });
 return {sizes,repeats,masks:masks.size,together,pairs};
};
const existing=levels.some(l=>l.metadata.purposeTags.includes(tag))?await read(out+'variety.json'):null;
const before=existing?.before??stats();
// Share the core of a puzzle across silhouettes. Preserve every non-terrain
// layer, including incoming tracks. Only a ring may cut a cell in the original board.
const profiles=[
 ['cross',1,1,0,0],['wide-shelf',0,0,1,1],['diamond',1,1,1,1],
 ['t',1,0,1,1],['u',1,0,0,1],['stepped-terraces',1,0,1,0],
 ['ring',0,1,1,1],['linked-lobes',0,0,1,1],['offset-chambers',1,1,0,1],
 ['tall-corridor',1,1,0,0],['l',0,1,1,0],['cross',1,1,1,1],
 ['wide-shelf',0,0,1,0],['diamond',1,0,1,0],['ring',1,1,0,0],
 ['stepped-terraces',0,0,1,1],['t',1,0,1,1],['linked-lobes',1,0,0,1],
 ['wide-shelf',0,0,0,2],['offset-chambers',0,0,1,1],['u',2,0,0,1],
 ['cross',0,0,1,1],['tall-corridor',2,0,0,0],
 ['wide-shelf',0,0,0,1],['diamond',1,1,1,0],

];
function shift(o,y,x){
 if(!o||typeof o!=='object')return;
 if(Number.isInteger(o.r)&&Number.isInteger(o.c)){o.r+=y;o.c+=x;return;}
 for(const [k,v] of Object.entries(o))if(k!=='offset')shift(v,y,x);
}
function expand(source,route,profile,rand){
 const [family,top,bottom,left,right]=profile,g=source.geometry;
 const h=g.rows+top+bottom,w=g.cols+left+right;
 if(h>8||w>7||h*w>48)return null;
 const level=structuredClone(source),actions=structuredClone(route);
 const geom=level.geometry;
 geom.chambers[0].cells=[];geom.gravitySegments=[];geom.refillSources=[];
 const {mask:old}=geom;geom.mask=[];
 shift(level,top,left);shift(actions,top,left);
 const silhouette=(r,c)=>{
  const y=Math.min(r,h-1-r),x=Math.min(c,w-1-c);
  switch(family){
   case 'cross':return x>=1&&y>=1||x===0&&Math.abs(r-(h-1)/2)<=1||y===0&&Math.abs(c-(w-1)/2)<=1;
   case 'wide-shelf':return x>0||y>0;
   case 'diamond':return x+y>=Math.min(2,Math.floor((w-1)/2));
   case 't':return r<2||x>0;
   case 'u':return r>=2||x<Math.floor((w-1)/2);
   case 'l':return r>=h-2||c<w-1;
   case 'ring':return r!==Math.floor(h/2)||c!==Math.floor(w/2);
   case 'linked-lobes':return y>0||Math.abs(c-(w-1)/2)>1;
   case 'stepped-terraces':return r+c>=2&&r+c<h+w-3;
   case 'offset-chambers':return r<h/2?c!==w-1:c!==0;
   case 'tall-corridor':return y>0||x>0;
  }
 };
 // Retain original terrain and holes. A ring may trim ordinary interior
 // terrain if no protected layer or solution action needs that cell.
 const protectedCells=new Set();
 function protect(o){
  if(!o||typeof o!=='object')return;
  if(Number.isInteger(o.r)&&Number.isInteger(o.c)){protectedCells.add(key(o));return;}
  for(const v of Object.values(o))protect(v);
 }
 protect([level.actors,level.crew,level.arrivals,level.fixtures,geom.routes,geom.endpoints,geom.connections,actions,level.pieces.filter(p=>p.kind!=='tile')]);
 const cells=geom.chambers[0].cells,added=[];
 geom.rows=h;geom.cols=w;
 geom.mask=Array.from({length:h},(_,r)=>Array.from({length:w},(_,c)=>{
  const at={r,c},inside=old[r-top]?.[c-left];
  const hole=family==='ring'&&r===Math.floor(h/2)&&c===Math.floor(w/2);
  if(inside===false||!silhouette(r,c)&&!inside&&!protectedCells.has(key(at)))return false;
  if(hole)return false;
  cells.push(at);if(!inside)added.push(at);
  return true;
 }));
 if(added.length<2||cells.length>42||geom.mask.some(row=>!row.some(Boolean)))return null;
 const present=(r,c)=>geom.mask[r]?.[c];
 for(let c=0;c<w;c++){
  if(!geom.mask.some(row=>row[c]))return null;
  for(let r=0;r<h;r++){
   if(!present(r,c)||present(r-1,c))continue;
   const run=[];for(let i=r;present(i,c);i++)run.push({r:i,c});
   const id='lane-'+r+'-'+c;
   geom.gravitySegments.push({id,cells:run,direction:'down',chamberId:geom.chambers[0].id});
   geom.refillSources.push({id:'refill-'+r+'-'+c,at:{r,c},segmentId:id});
  }
 }
 const seen=new Set(),todo=[cells[0]];
 for(const at of todo){
  if(seen.has(key(at)))continue;seen.add(key(at));
  const {r,c}=at;
  for(const n of [{r:r-1,c},{r:r+1,c},{r,c:c-1},{r,c:c+1}])if(present(n.r,n.c)&&!seen.has(key(n)))todo.push(n);
 }
 if(seen.size!==cells.length||[...protectedCells].some(k=>!seen.has(k)))return null;
 level.pieces=level.pieces.filter(p=>seen.has(key(p.at)));
 const terrain=new Map(level.pieces.filter(p=>p.kind==='tile').map(p=>[key(p.at),p.tier]));
 for(const at of added){
  const {r,c}=at,first=rand(3);
  const tier=[0,1,2,3].map(i=>i===3?4:1+(first+i)%3).find(t=>[[0,1],[1,0]].every(([dr,dc])=>
    [-2,-1,0].every(d=>![d,d+1,d+2].every(j=>!j||terrain.get((r+j*dr)+','+(c+j*dc))===t))));
  if(!tier)return null;
  terrain.set(key(at),tier);level.pieces.push({kind:'tile',id:'wing-'+r+'-'+c,at,tier});
 }
 level.metadata.shapeFamily=family;
 return {level,actions};
}
function verify(level,actions){
 try{
  const initial=api.loadCampaignLevel(level);
  if(initial.status!=='playing'||initial.points||initial.nextEntityId!==1||initial.rngState!==level.seed||
    initial.pieces.some((p,i)=>key(p.at)!==key(level.pieces[i].at)))return;
  let state=initial;const merges=[],events=[];
  for(const action of actions){
   if(state.status!=='playing')return;
   const next=api.transition(state,action);if(!next.accepted)return;
   events.push(...next.events);merges.push(...next.events.filter(e=>e.type==='merge'));
   state=next.state;
  }
  if(state.status!=='won')return;
  return {initial,state,merges,events,level,actions};
 }catch{return;}
}
function mix(base,kind,rand){
 const {level,actions,merges}=base;
 const blocked=new Set();
 function protect(o){
  if(!o||typeof o!=='object')return;
  if(Number.isInteger(o.r)&&Number.isInteger(o.c)){blocked.add(key(o));return;}
  for(const v of Object.values(o))protect(v);
 }
 protect([level.actors,level.crew,level.arrivals,level.fixtures,level.geometry.routes,level.geometry.endpoints,actions[0]]);
 const options=level.pieces.filter(p=>p.kind==='tile'&&!blocked.has(key(p.at))).map(p=>{
  const hits=merges.filter(e=>touches(e,p.at));
  const shared=hits.some(e=>level.fixtures.some(f=>touches(e,f.at)));
  const reused=actions.slice(1).some(a=>a.type==='swap'&&[a.from,a.to].some(at=>key(at)===key(p.at)));
  return {at:p.at,hits:hits.length,score:rand(10)+(shared?36:0)+(reused?25:0)+hits.length*6};
 }).filter(o=>o.hits).sort((a,b)=>b.score-a.score);
 for(const {at,hits} of options.slice(0,5)){
  if(kind==='reactors'&&hits<2)continue;
  const next=structuredClone(level),crate=kind==='crates',id='bonus-'+kind;
  if(crate){
   next.pieces=next.pieces.filter(p=>key(p.at)!==key(at));
   next.goals.push({id:'extra-supplies',type:'recoverSupplies',eligible:{type:'ids',ids:[id]}});
  }
  if(kind==='reactors')next.fixtures.push({id,at,kind:'reactor',hp:2,fuse:4,period:4});
  else next.fixtures.push({id,at,kind:crate?'crate':'ice',hp:crate?Math.min(2,hits):1});
  next.mechanics.push({id:kind,fixtureIds:[id]});
  const result=verify(next,actions);
  if(result&&result.events.some(e=>e.type==='fixture'&&e.fixtureId===id&&!e.after))return result;
 }
}
const fingerprints=new Set(manifest.map(m=>m.contentFingerprint)),changed=existing?.changed??[];
for(const [i,source] of levels.entries()){
 const entry=manifest[i],id=source.id,proof=proofs[i],g=source.geometry;
 if(existing||entry.source==='authored')continue;
 const rand=seeded(id),prev=levels[i-1]?.geometry,following=levels[i+1]?.geometry;
 const simple=g.chambers.length===1&&g.chambers[0].directions.join()==='down'&&!g.inactiveCells.length;
 let candidate;
 if(simple&&(id<16||id%4!==1||size(g)===size(prev)||following&&mask(g)===mask(following))){
  const start=rand(profiles.length);
  for(let attempt=0;attempt<18;attempt++){
   const profile=profiles[(start+attempt*7)%profiles.length];
   if(levels.slice(Math.max(0,i-2),i).some(l=>l.metadata.shapeFamily===profile[0]))continue;
   const shape=expand(source,proof.actions,profile,rand);
   if(!shape||size(shape.level.geometry)===size(prev)||following&&size(shape.level.geometry)===size(following))continue;
   const result=verify(shape.level,shape.actions);
   if(result){candidate=result;break;}
  }
 }
 const original=source.mechanics.map(m=>m.id);
 const extraCrate=[12,15,23].includes(id);
 const blend=extraCrate||id>21&&original.length===1&&(original.includes('ice')||original.includes('crates')?id%4!==0:id%7<4);
 if(blend){
  const base=candidate??verify(source,proof.actions);
  if(base){
   const crate=extraCrate||original.includes('ice')||!original.includes('crates')&&id%2===0&&['rovers','comets','reactors','currents','waves','shelter','phase'].includes(original[0]);
   const reactor=id>60&&!original.includes('reactors')&&id%3===0&&proof.actions.length>2;
   candidate=(reactor?mix(base,'reactors',rand):null)??mix(base,crate?'crates':'ice',rand)??candidate;
  }
 }
 if(!candidate)continue;
 const {level,actions}=candidate;
 level.metadata.purposeTags.push(tag);
 const final=verify(level,actions);
 if(!final)throw Error('Metadata changed replay '+id);
 const fingerprint=api.puzzleFingerprint(final.initial);
 if(fingerprints.has(fingerprint))continue;
 const trace={...proof,actions,initialHash:api.hashState(final.initial),finalHash:api.hashState(final.state)};
 const replay=api.replayTrace(level,trace);if(!replay.won)throw Error(JSON.stringify(replay.issues));
 fingerprints.add(fingerprint);changed.push(id);levels[i]=chapters[level.chapter-1][i%50]=level;proofs[i]=trace;
 Object.assign(entry,{shape:level.metadata.shapeFamily,rows:level.geometry.rows,cols:level.geometry.cols,
  activeCells:level.geometry.mask.flat().filter(Boolean).length,mechanics:level.mechanics.map(m=>m.id),contentFingerprint:fingerprint});
}
// First orbit gets hand-shaped silhouettes and specific solution beats.
// Digits encode row and column. X is the supply crate and S the fixed moon.
const designs=[
 [11,'cross',['.212.','12312','31213','23123','.132.'],[22],[],['0203','1112']],
 [13,'diamond',['...3...','..213..','.33221.','3212312','.21323.','..312..','...3...'],[32],[],['2212','2122']],
 [15,'t',['123121','213212','.1213.','.3132.','.2X31.','.1312.'],[22],[42],['0001','1314','2122']],
 [22,'linked-lobes',['213212','3X1233','.2312.','3112S1','212313'],[],[11,2],['2223','0304','0212']],
 [23,'diamond',['.3121.','331322','213231','132123','.11X2.','..54..'],[13,33],[43],['1213','2333','0102','2333']],
 [26,'ring',['.2121.','121312','23..33','31..12','212113','.3212.'],[14],[],['5354','3444']],
 [30,'stepped-terraces',['..3..','.121.','.232.','12231','23123','33212','.212.'],[22,43],[],['1222','4243']],
];
const pos=n=>({r:Math.floor(n/10),c:n%10});
for(const [id,family,grid,crew,fx,moves] of designs){
 const l=levels[id-1],g=l.geometry;
 if(!changed.includes(id))throw Error("Base catalog changed. Recheck hand layout "+id);
 const rows=grid.length,cols=grid[0].length,mask=grid.map(row=>[...row].map(c=>c!=='.'));
 const cells=[],pieces=[],gravitySegments=[],refillSources=[];
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
  const ch=grid[r][c];if(ch==='.')continue;
  const at={r,c};cells.push(at);
  if(ch!=='X')pieces.push({id:'tile-'+r+'-'+c,at,...(ch==='S'?{kind:'station',facing:'left'}:{kind:'tile',tier:+ch})});
 }
 for(let c=0;c<cols;c++)for(let r=0;r<rows;r++){
  if(!mask[r][c]||mask[r-1]?.[c])continue;
  const run=[];for(let rr=r;mask[rr]?.[c];rr++)run.push({r:rr,c});
  const id='column-'+c+'-'+r;gravitySegments.push({id,cells:run,direction:'down',chamberId:'room'});
  refillSources.push({id:'source-'+c+'-'+r,at:{r,c},segmentId:id});
 }
 Object.assign(g,{rows,cols,mask,gravitySegments,refillSources,chambers:[{id:'room',cells,directions:['down']}]});
 l.metadata.shapeFamily=family;
 l.pieces=pieces;l.crew.forEach((c,i)=>c.at=pos(crew[i]));l.fixtures.forEach((f,i)=>f.at=pos(fx[i]));
 if(id===15)l.fixtures[0].hp=2;
 const actions=moves.map(m=>({type:'swap',from:pos(Number(m.slice(0,2))),to:pos(Number(m.slice(2)))}));
 const final=verify(l,actions);
 if(!final)throw Error('Invalid hand layout '+id);
 const proof={...proofs[id-1],actions,initialHash:api.hashState(final.initial),finalHash:api.hashState(final.state)};
 if(!api.replayTrace(l,proof).won)throw Error('Replay failed '+id);
 proofs[id-1]=proof;
 Object.assign(manifest[id-1],{shape:family,rows,cols,activeCells:cells.length,proofLength:actions.length,contentFingerprint:api.puzzleFingerprint(final.initial)});
}
if(new Set(manifest.map(m=>m.contentFingerprint)).size!==levels.length)throw Error('Duplicate opening');
const after=stats();
console.log(JSON.stringify({changed:changed.length,before,after,early:manifest.slice(8,30).map(m=>[m.id,m.rows+'x'+m.cols,m.shape,m.mechanics.join('+')])},null,1));
if(process.argv.includes('--publish')&&changed.length){
 const hints=api.buildHintRoutes(levels,proofs);
 const parPath='src/campaign/par.ts',par=await readFile(parPath,'utf8');
 const table=proofs.map(p=>p.actions.length.toString(36)).join('');
 if(table.length!==1000)throw Error('Invalid par table');
 await writeFile(parPath,par.replace(/PAR_TABLE='[a-z0-9]+'/,`PAR_TABLE='${table}'`));
 for(const [i,chapter] of chapters.entries()){
  await writeFile(folder+'chapter-'+suffix(i),JSON.stringify(chapter)+'\n');
  await writeFile(folder+'hints-'+suffix(i),JSON.stringify(hints[i])+'\n');
 }
 for(const id of changed)await writeFile('validation/campaign/traces/level-'+String(id).padStart(4,'0')+'.json',JSON.stringify(proofs[id-1],null,2)+'\n');
 await writeFile(out+'manifest.json',JSON.stringify(manifest,null,2)+'\n');
 await writeFile(out+'proofs.json',JSON.stringify(proofs)+'\n');
 await writeFile(out+'variety.json',JSON.stringify({tag,changed,before,after,sha256:createHash('sha256').update(JSON.stringify(levels)).digest('hex')},null,2)+'\n');
}
