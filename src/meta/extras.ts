/** Small optional keepsakes kept beside the strict campaign save: best move
 * counts for Pepper's paw ratings and one-time presentation flags. Losing this
 * record never affects missions, rewards or the home station. */
export interface Extras {best:Record<string,number>;assistedBest:string[];soundDefaulted:boolean}
export const EXTRAS_KEY='sliding-stars-next-extras-v1';
type Store=Pick<Storage,'getItem'|'setItem'>;
const empty=():Extras=>({best:{},assistedBest:[],soundDefaulted:false});
const store=():Store|null=>{try{return typeof localStorage==='undefined'?null:localStorage;}catch{return null;}};
export function loadExtras(storage:Store|null=store()):Extras {
 try{
  const raw=storage?.getItem(EXTRAS_KEY);if(!raw)return empty();
  const p=JSON.parse(raw) as Partial<Extras>,best:Record<string,number>={};
  for(const [key,value] of Object.entries(p.best??{}))if(/^[1-9]\d{0,3}$/.test(key)&&Number.isInteger(value)&&value>0)best[key]=value;
  return {best,assistedBest:Array.isArray(p.assistedBest)?p.assistedBest.filter(id=>typeof id==='string'&&id in best):[],soundDefaulted:p.soundDefaulted===true};
 }catch{return empty();}
}
export function saveExtras(extras:Extras,storage:Store|null=store()):void {try{storage?.setItem(EXTRAS_KEY,JSON.stringify(extras));}catch{/* Keepsakes are optional. */}}
/** Keeps the better finish. A clean finish replaces a supply-assisted one with the same move count. */
export function recordFinish(extras:Extras,id:number,moves:number,assisted:boolean):Extras {
 const key=String(id),prior=extras.best[key],wasAssisted=extras.assistedBest.includes(key);
 if(prior!==undefined&&(moves>prior||moves===prior&&(assisted||!wasAssisted)))return extras;
 return {...extras,best:{...extras.best,[key]:moves},assistedBest:assisted?[...new Set([...extras.assistedBest,key])]:extras.assistedBest.filter(k=>k!==key)};
}
