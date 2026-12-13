import {CHAPTERS} from '../campaign/chapters';
import {circuit,localDay,rotate,powered,dailyCount,milestones,outfit,wear,prizes,prizeName} from '../meta/expeditions';
import type {CampaignSession} from '../session/campaignSession';
import type {Sfx} from '../audio/sfx';
import './expeditions.css';

const path=['M24 24V0','M24 24H48','M24 24V48','M24 24H0'];
const colors=['#ffda68','#80f8de','#ffabcf','#94d5ff','#d1adff'];
function seal(id:number){
 return `<b class="seal" style="--metal:${colors[(id/10-1)%5]}">${String(id/10).padStart(3,'0')}</b>`;
}
export function expeditions(dialog:HTMLDialogElement,game:CampaignSession,chapter:number,sfx:Sfx,save:()=>Promise<void>,back:()=>void){
 const root=document.createElement('section');
 root.className='flight-panel expedition'+(game.save.preferences.reducedMotion?' still':'');
 dialog.replaceChildren(root);
 const ledger=()=>game.save.rewardLedger;
 // After 50, 100, ... the rescue board has already moved to the next sky.
 const previous=(chapter-1)*50;
 if(game.save.active.kind==='campaign'&&game.save.active.state.levelId===previous+1&&
    game.save.completedCampaignIds.includes(previous)&&!milestones(ledger()).includes(previous))chapter--;
 function head(title:string,go:()=>void){
  root.innerHTML=`<header><button class="return" aria-label="Back">‹</button><h1>${title}</h1><button class="close" aria-label="Close">×</button></header>`;
  root.querySelector('.return')!.addEventListener('click',go);
  root.querySelector('.close')!.addEventListener('click',()=>dialog.close());
  dialog.scrollTop=0;
 }
 function hub(){
  head('Expeditions',back);
  const list=ledger(),day=localDay(),done=list.includes('daily/'+day),count=dailyCount(list),earned=milestones(list);
  const options=(k:0|1)=>`<option value="-1">${k?'No ornament':'Classic'}</option>`+prizes.map((p,i)=>i%2===k&&i<count?`<option value="${i}" ${outfit(list,k)===i?'selected':''}>${p.name}</option>`:'').join('');
  root.insertAdjacentHTML('beforeend',`
  <button class="launch" data-chart="0"><img src="/optimized/astronaut-wave.webp" alt=""><span>Daily expedition<small>${done?'✓ Collected · Replay':prizeName(list,0)} · ${new Date().toLocaleDateString(undefined,{month:'short',day:'numeric'})}</small></span>›</button>
  <h2>Star circuits · ${earned.length} / 100</h2>
  <p>Finish each tenth mission to unlock a circuit. Light every tile to win its patch and 100 credits.</p>
  <div class="sector"><button aria-label="Previous sector" ${chapter===1?'disabled':''}>‹</button><span>${CHAPTERS[chapter-1]!.name}</span><button aria-label="Next sector" ${chapter===20?'disabled':''}>›</button></div>
  <div class="patches">${Array.from({length:5},(_,i)=>{
   const id=(chapter-1)*50+(i+1)*10,cleared=earned.includes(id),open=cleared||game.save.completedCampaignIds.includes(id);
   return `<button data-chart="${id}" aria-label="Circuit ${id}${open?'':', finish mission '+id+' first'}" ${open?'':'disabled'}>${cleared?seal(id):open?'✦':'<i></i>'}<small>${id}</small></button>`;
  }).join('')}</div>
  <h2>Daily collection · ${Math.min(8,count)} / 8</h2>
  <p>${count<8?'Earn a suit or a home ornament each day. Missing a day costs nothing.':'Collection complete! Each new daily puzzle earns 75 credits.'}</p>
  <div class="wardrobe">${['Crew suit','Home ornament'].map((name,k)=>`<label>${name}<select ${count<=k?'disabled':''}>${options(k as 0|1)}</select></label>`).join('')}</div>`);
  root.querySelectorAll('.sector button').forEach((el,i)=>el.addEventListener('click',()=>{chapter+=i?1:-1;hub();}));
  root.querySelectorAll('select').forEach((el,i)=>el.onchange=()=>wear(i as 0|1,Number(el.value)));
  root.querySelectorAll<HTMLButtonElement>('[data-chart]').forEach(el=>el.onclick=()=>play(Number(el.dataset.chart)));
 }
 function play(id:number){
  head(id?'Circuit '+id:'Daily expedition',hub);
  const {grid,solution,key}=circuit(id),total=grid.filter(Boolean).length;
  const prize=ledger().includes(key)?'Replay · Reward collected':prizeName(ledger(),id);
  const slot='stars-rotation/'+(id||'today');
  let turns=grid.map(()=>0);
  try{
   const last=JSON.parse(localStorage.getItem(slot)??'null');
   if(last?.key===key&&Array.isArray(last.turns)&&last.turns.length===49&&last.turns.every((v:number)=>Number.isInteger(v)&&v>=0&&v<4))turns=last.turns;
  }catch{/* A missing draft simply starts a new puzzle. */}
  const mask=(i:number)=>{let m=grid[i]!;for(let j=0;j<turns[i]!%4;j++)m=rotate(m);return m;};
  root.insertAdjacentHTML('beforeend',`<p>Tap to turn the paths. Light every tile from the golden star.</p>
   <div class="power"><span></span><strong></strong></div>
   <div class="circuit">${grid.map((m,i)=>m?`<button data-cell="${i}" ${i===24?'disabled':''}><svg viewBox="0 0 48 48"><path d="${path.filter((_,j)=>m&(1<<j)).join('')}"/>${i===24?'<polygon points="24,6 29,18 42,19 32,28 35,41 24,34 13,41 16,28 6,19 19,18"/>':'<circle cx="24" cy="24" r="5"/>'}</svg></button>`:'<span></span>').join('')}</div>
   <div class="circuit-foot"><button class="reset">Reset</button><button class="turn-hint">Show a turn</button></div>
   <div class="prize" role="status">${prize}</div>`);
  const cells=root.querySelectorAll<HTMLButtonElement>('[data-cell]'),foot=root.querySelector<HTMLElement>('.circuit-foot')!,message=root.querySelector<HTMLElement>('.prize')!;
  let lit=0;
  function update(sound=true){
   root.querySelector('.turn-next')?.classList.remove('turn-next');
   message.textContent=prize;
   const current=grid.map((_,i)=>mask(i)),live=powered(current),won=live.size===total;
   for(const el of cells){
    const i=Number(el.dataset.cell),on=live.has(i);
    el.classList.toggle('lit',on);el.disabled=won||grid[i]===15;
    el.querySelector('svg')!.style.transform='rotate('+turns[i]!*90+'deg)';
    const directions=['north','east','south','west'].filter((_,j)=>current[i]!&(1<<j));
    el.setAttribute('aria-label',`Row ${Math.floor(i/7)+1}, column ${i%7+1}, ${on?'lit':'unlit'}, ${directions.join(' ')}`);
   }
   root.querySelector<HTMLElement>('.power span')!.style.width=(100*live.size/total)+'%';
   root.querySelector('.power strong')!.textContent=live.size+' / '+total+' lit';
   if(sound)sfx.play(won?'win':live.size>lit?'merge':'tap',Math.floor(live.size/6));
   lit=live.size;
   if(!won){
    try{localStorage.setItem(slot,JSON.stringify({key,turns:turns.map(n=>n%4)}));}catch{/* Drafts are optional. */}
    return;
   }
   try{localStorage.removeItem(slot);}catch{/* No draft. */}
   const index=dailyCount(ledger()),newPrize=game.claimExpedition(key);
   if(!id&&newPrize&&index<prizes.length)wear(index%2 as 0|1,index);
   message.innerHTML=(id?seal(id):'✦')+' '+(newPrize?prize+' earned!':'All lit! Reward already collected.');
   foot.innerHTML='<button class="collect">Back to expeditions</button>';
   foot.querySelector('button')!.onclick=hub;
   if(newPrize)void save().catch(()=>{
    game.saveError='Reward save pending';
    message.textContent='Keep the game open. Use Guide to retry saving your reward.';
   });
  }
  for(const el of cells)el.onclick=()=>{const i=Number(el.dataset.cell);turns[i]=turns[i]!+1;update();};
  root.querySelector<HTMLButtonElement>('.turn-hint')!.onclick=()=>{
   const i=solution.findIndex((v,j)=>v!==mask(j));
   if(i>=0){
    let m=mask(i),count=0;while(m!==solution[i]){m=rotate(m);count++;}
    root.querySelector('[data-cell="'+i+'"]')!.classList.add('turn-next');
    message.textContent='Tap the outlined tile '+(count===1?'once':count+' times')+'.';
   }
  };
  root.querySelector<HTMLButtonElement>('.reset')!.onclick=()=>{turns.fill(0);update();};
  update(false);
 }
 hub();
}
