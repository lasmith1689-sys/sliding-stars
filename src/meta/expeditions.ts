// Four hand-drawn branches per chart, clockwise from NW. Digits trace
// adjacent cells on a 3x3 keypad (top left = 1). Cell 6 joins the spine.
const branches:Record<string,string>={
 A:'6541 52 58', B:'632147 25', C:'65874 52 69', D:'654789 52',
 E:'63258 54 21', F:'698741 45', G:'65412 58 63', H:'69852 54 23',
 I:'63214789 45', J:'654789 523 41', K:'69874123 85', L:'632541 587 89',
 M:'65412 4789 63', N:'698523 214 87', O:'632147 2589', P:'658741 89 523',
 Q:'63214785 69', R:'69874125 63', S:'654123 587 89', T:'6325874 21 69'
};
const charts=[
 'ABAB ACBD BDAE CEFA GBDH','EAFC DBGH FBHG AHIE DJKC',
 'IEAH LGCB BGJM FHJN OHDI','CNEP QDBO EJRG MSHF TIAK',
 'JOKB GIPQ LSHT PANO EKMR','HRIT JMSB QPCO LNEJ TFKO',
 'IJKL MPOR NSTQ RILP TKJS','QTOG NKLS JPMI RSOJ KTLN',
 'SLQH TNMP KORL PQJI MTNS','ILOS NQMT JSKR OPLI TRQN',
 'IPTK RMLJ QKOS NLTI SPJR','MSQL KNTJ ORIP SJMN LTKQ',
 'PQRS OTKI LPMJ QNSO RIKT','NJTP SOKQ RPLM TINJ KMSO',
 'LKQT ORNS PMJI QTSL NIPR','TOPM MQSK JRLN IKPO SNTQ',
 'QJLT RMNS KPOI TSQL OIMR','PTSN LIQR MJKO NSPL RQTM',
 'KJTS POMQ NLRI TSPK OQJM','SILP RNKQ JTOM PKLS TQRS'
].join(' ').split(' ');
export const steps=[-7,1,7,-1];
export function rotate(mask:number){return ((mask<<1)&15)|(mask>>3);}
export function powered(grid:readonly number[]){
 const live=new Set([24]);
 for(const i of live)steps.forEach((d,j)=>{
  if((j===1&&i%7===6)||(j===3&&i%7===0))return;
  if((grid[i]!&(1<<j))&&(grid[i+d]!&(1<<((j+2)%4))))live.add(i+d);
 });
 return live;
}
export function localDay(now=new Date()){
 return Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000);
}
export function circuit(milestone:number,day=localDay()){
 const daily=milestone===0;
 if(!daily&&(!Number.isInteger(milestone/10)||milestone<10||milestone>1000))throw Error('Invalid milestone');
 let n=daily?day:milestone/10;
 const rand=(bound:number)=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return Math.floor(n*bound/4294967296);};
 const chart=daily?Array.from({length:4},()=>Object.keys(branches)[rand(20)]!).join(''):charts[milestone/10-1]!;
 const solution=Array<number>(49).fill(0);
 function join(a:number,b:number){
  const j=steps.indexOf(b-a);
  if(j<0)throw Error('Broken star path');
  solution[a]=solution[a]!|(1<<j);solution[b]=solution[b]!|(1<<((j+2)%4));
 }
 [...chart].forEach((letter,q)=>{
  function at(row:number,col:number){
   for(let r=0;r<q;r++)[row,col]=[col,6-row];
   return row*7+col;
  }
  join(24,at(2,3));join(at(2,3),at(1,3));join(at(1,3),at(0,3));join(at(1,3),at(1,2));
  for(const path of branches[letter]!.split(' ')){
   const cells=[...path].map(d=>at(Math.floor((+d-1)/3),(+d-1)%3));
   cells.slice(1).forEach((b,i)=>join(cells[i]!,b));
  }
 });
 const choices=solution.flatMap((v,i)=>v&&v!==15?[i]:[]);
 const grid=solution.slice();
 const count=daily?14:Math.min(28,6+Math.floor(milestone/40));
 for(let k=0;k<count;k++){
  const [i]=choices.splice(rand(choices.length),1);
  for(let r=rand(3)+1;r>0;r--)grid[i!]=rotate(grid[i!]!);
  if(grid[i!]===solution[i!])grid[i!]=rotate(grid[i!]!);
 }
 return {grid,solution,key:daily?'daily/'+day:'circuit/'+milestone};
}
export const prizes=[
 {name:'Mint pilot',color:0x71ffcc},{name:'Rose lantern',color:0xff8ebe},
 {name:'Sunbeam pilot',color:0xffce64},{name:'Ocean planet',color:0x62e6ff},
 {name:'Orchid pilot',color:0xe49aff},{name:'Sunset comet',color:0xff995f},
 {name:'Lagoon pilot',color:0x73daff},{name:'Starlight bloom',color:0xffeb80}
];
export const dailyCount=(ledger:string[])=>ledger.filter(k=>k.startsWith('daily/')).length;
export const milestones=(ledger:string[])=>ledger.filter(k=>k.startsWith('circuit/')).map(k=>Number(k.slice(8)));
export function prizeName(ledger:string[],milestone:number){
 return milestone?'Patch '+String(milestone/10).padStart(3,'0')+' · 100 credits':prizes[dailyCount(ledger)]?.name??'75 credits';
}
export function award(ledger:string[],key:string){
 if(ledger.includes(key))return 0;
 const coins=key.startsWith('circuit/')?100:dailyCount(ledger)>=prizes.length?75:0;
 ledger.push(key);return coins;
}
export function outfit(ledger:string[],kind:0|1){
 const unlocked=Math.min(prizes.length,dailyCount(ledger));
 let selected=-1;
 for(let i=kind;i<unlocked;i+=2)selected=i;
 try{
  const saved=localStorage.getItem('stars-style-'+kind);
  if(saved!==null&&(+saved===-1||(+saved<unlocked&&+saved%2===kind)))selected=+saved;
 }catch{/* Newest unlocked style is the offline default. */}
 return selected;
}
export function wear(kind:0|1,index:number){
 try{localStorage.setItem('stars-style-'+kind,String(index));}catch{/* Keep the default. */}
}
