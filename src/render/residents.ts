import {Container,Graphics,Sprite,Text,type Application} from 'pixi.js';
import type {TextureSet} from './textures';
import {milestones,outfit,prizes} from '../meta/expeditions';
import type {StationState} from '../meta/station';

export function uniform(sprite:Sprite,index:number){
 const style=prizes[index];if(!style)return;
 sprite.tint=style.color;
 // Suit insignia in texture space follows the body through walking and boarding.
 const patch=new Graphics(),s=sprite.texture.width;
 patch.star(s*.12,s*.145,4+index/2,s*.103,s*.055).fill(0xffffff).stroke({color:0x332669,width:s*.025});
 sprite.addChild(patch);
}
const activities:Record<string,string>={
 greenhouse:'New sprouts!',galley:'Soup’s ready!',observatory:'A comet!',petbay:'Fetch!',
 recdeck:'Dance break!',medbay:'Feeling better!',arcade:'High score!',diner:'Milkshakes!',
 cinema:'Movie time!',bakery:'Fresh bread!',library:'Story time!',gym:'One more lap!'
};
function ornament(root:Container,index:number,x:number,y:number,r:number){
 const prize=prizes[index];if(!prize)return;
 const g=new Graphics(),c=prize.color;
 g.circle(0,0,1.4).fill({color:c,alpha:.16}).circle(0,0,1.12).fill({color:c,alpha:.2});
 if(index===1)g.roundRect(-.32,-1.2,.64,2.4,.14).fill(0xffcb62).roundRect(-.79,-.89,1.58,1.78,.53).fill(c).star(0,0,4,.6,.27).fill(0xfffaab);
 if(index===3)g.circle(0,0,.79).fill(c).ellipse(0,0,1.44,.36).stroke({color:0xffea96,width:.15});
 if(index===5)g.poly([-.4,.4,1.65,-1.5,.4,.5]).fill(0xffe3b9).star(-.28,.28,5,.78,.5).fill(c);
 if(index===7){for(let a=0;a<6.2;a+=Math.PI/3)g.circle(.65*Math.cos(a),.65*Math.sin(a),.45).fill(c);g.circle(0,0,.48).fill(0xff819d);}
 g.rotation=-.32;g.scale.set(r);g.position.set(x,y);root.addChild(g);
}
export function residents(app:Application,root:Container,textures:TextureSet,station:StationState,
 rooms:{x:number;y:number;id:string}[],cx:number,cy:number,r:number,ledger:string[],still:boolean){
 ornament(root,outfit(ledger,1),cx,cy-r*.58,r*.15);
 const stamps=milestones(ledger);
 if(stamps.length){
  const sign=new Text({text:'✦  '+stamps.length+' / 100 patches',style:{fontFamily:'Fredoka',fontWeight:'600',fontSize:r*.118,fill:0xffedab,stroke:{color:0x191949,width:4}}});
  sign.anchor.set(.5);sign.position.set(cx,cy+r*1.26);root.addChild(sign);
 }
 if(!station.totalRescued)return ()=>{};
 const suit=outfit(ledger,0);
 const crew=Array.from({length:Math.min(station.totalRescued,Math.max(2,rooms.length),6)},()=>{
  const body=new Sprite(textures.survivor);body.anchor.set(.5);body.width=body.height=r*.255;
  uniform(body,suit);root.addChild(body);return body;
 });
 const chat=new Text({text:'',style:{fontFamily:'Fredoka',fontWeight:'600',fontSize:Math.max(12,r*.12),fill:0xfff9ce,stroke:{color:0x1d144e,width:4}}});
 chat.anchor.set(.5,1);root.addChild(chat);
 let time=0;
 const walk=()=>{
  chat.visible=false;
  crew.forEach((body,i)=>{
   const cycle=time/9+i*.43+.26,p=cycle%1;
   const room=rooms.length?rooms[(Math.floor(cycle)+i)%rooms.length]:undefined;
   const visiting=p>=.35&&p<=.65;
   const distance=.75*Math.min(1,p/.35,(1-p)/.35);
   body.alpha=room?Math.min(1,distance*4):1;
   const offset=(i%2?1:-1)*r*.105;
   const x=room?cx+(room.x-cx)*distance:cx+r*.44*Math.cos(cycle*6.28);
   const y=room?cy+(room.y-cy)*distance+offset:cy+r*.35*Math.sin(cycle*6.28);
   const wave=visiting||crew.some((other,j)=>j<i&&other.alpha>.75&&Math.hypot(other.x-x,other.y-y)<r*.23);
   body.texture=wave&&textures.survivorWave?textures.survivorWave:textures.survivor;
   body.position.set(x,y-(still?0:Math.abs(Math.sin(time*9+i))*r*(wave?.043:.024)));
   body.rotation=still?0:Math.sin(time*9+i)*.09;
   if(!chat.visible&&room&&visiting){
    chat.visible=true;chat.text=activities[room.id]??'Hello!';
    chat.position.set(Math.min(2*cx-chat.width/2-6,Math.max(chat.width/2+6,x)),y-r*.17);
   }
  });
 };
 walk();
 const tick=()=>{time+=Math.min(60,app.ticker.deltaMS)/1000;walk();};
 if(!still)app.ticker.add(tick);
 return ()=>{app.ticker.remove(tick);};
}
