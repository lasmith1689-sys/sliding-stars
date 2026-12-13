import {Container,FillGradient,Graphics} from 'pixi.js';
import {world} from '../meta/worlds';
/** A single replaceable scenic layer under the persistent parallax stars. */
export function worldSky(parent:Container,w:number,h:number){
 const art=new Container();parent.addChild(art);
 let current=0;
 return (level:number)=>{
  const {id,sky,horizon,planet,melody}=world(level);
  if(current===id)return;
  current=id;
  for(const child of art.removeChildren())child.destroy();
  if(id===1)return;
  const g=new Graphics();art.addChild(g);
  g.rect(0,0,w,h).fill(new FillGradient({type:'linear',start:{x:0,y:0},end:{x:0,y:1},textureSpace:'local',
   colorStops:[{offset:0,color:0x101334},{offset:.35,color:sky},{offset:.89,color:horizon},{offset:1,color:sky}]}));
  // Faint trails on the far side of the planets.
  for(let i=0;i<4;i++){
   const y=h*(.15+i*.047);
   g.moveTo(-4,y).bezierCurveTo(.35*w,y+h*.24,.65*w,y-h*(id%5)*.07,w+4,y).stroke({width:w*.04,color:horizon,alpha:.11});
  }
  const x=w*(.69+(id%4)*.048),y=h*.182,r=Math.min(h*.063,w*.115);
  for(let i=4;i>0;i--)g.circle(x,y,r*(1+.23*i)).fill({color:planet,alpha:.055});
  const body=new Graphics();art.addChild(body);body.position.set(x,y);body.rotation=-.5+id%6*.16;
  body.circle(0,0,r).fill(new FillGradient({type:'linear',start:{x:0,y:0},end:{x:.65,y:1},textureSpace:'local',
   colorStops:[{offset:0,color:0xfff7de},{offset:.46,color:planet},{offset:1,color:sky}]}));
  if(id%3===0){
   for(const [a,b,s] of [[-.45,-.22,.22],[.28,.22,.3],[.29,-.47,.11],[-.36,.48,.12]] as const)
    body.circle(a*r,b*r,s*r).fill({color:sky,alpha:.34}).circle(a*r,(b+.04)*r,s*r*.82).fill({color:planet,alpha:.45});
  }else{
   for(let i=-2;i<=2;i++)body.ellipse(0,i*r*.32,r*Math.sqrt(.93-(i*.32)**2),r*.065).fill({color:0xffffff,alpha:.23});
   if(id%3===1)body.ellipse(0,0,r*1.62,r*.33).stroke({width:r*.11,color:0xfff4c9,alpha:.83});
  }
  for(let i=0;i<1+id%3;i++)g.circle(x-r*(1.55+i*.56),y+Math.sin(id+i)*r*.74,r*(.18+i*.06)).fill(i===1?horizon:planet);
  // Each world traces the opening notes of its theme in the sky.
  let px=0,py=0;
  [...melody.replaceAll('-','').slice(0,6)].forEach((v,i)=>{
   const a=w*(.08+.07*i),b=h*(.228-Number(v)*.007);
   if(i)g.moveTo(px,py).lineTo(a,b).stroke({color:0xffffff,width:1,alpha:.32});
   g.star(a,b,4,i%2?4:2,1).fill(0xfff6cf);px=a;py=b;
  });
  for(let i=-1;i<9;i++){
   const k=.72+Math.sin(i+id)*.025;
   g.ellipse(i*w/7,h*(k+.22),w*.31,h*.17).fill({color:planet,alpha:.24});
   g.ellipse(i*w/7,h*(k+.29),w*.32,h*.2).fill({color:sky,alpha:.86});
  }
 };
}
