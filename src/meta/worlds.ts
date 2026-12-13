import {chapterForLevel} from '../campaign/chapters';
// Sky, horizon, planet, terrain glaze, tonic, beat (ms), two-bar melody.
// A dash leaves space for the sounds of the board.
const scores=[
 [0x323479,0xaf79de,0xffbb7f,0xffffff,0,530,'024-75-4-202-4--'],
 [0x602858,0xf28866,0xffbd45,0xffe5d0,-3,415,'0724-702-457-4--'],
 [0x13486b,0x44bcb9,0xfca8b1,0xd6fff6,2,490,'42-047-9-74-20--'],
 [0x19346f,0x528ee4,0x88eaff,0xd1eaff,-5,640,'0--57-9-754-2---'],
 [0x513166,0xf799a1,0xffdaab,0xffdfed,4,390,'477-20-2479-74--'],
 [0x642f7f,0xb68add,0x70ffd4,0xf8deff,-1,570,'970-425-740-25--'],
 [0x393080,0xdc559a,0xfc925f,0xffdfce,1,365,'0-444-70-7225-4-'],
 [0x113879,0x32cacc,0xffe7a2,0xd5faff,5,580,'0-27-9-742-50---'],
 [0x483865,0xd69194,0xa4ffc7,0xffeddd,-4,470,'502-704-902-745-'],
 [0x482453,0xae535f,0xffdc83,0xffe9ca,-2,610,'4-572-0-2-474---'],
 [0x29366b,0xc684e9,0xffbace,0xffdbea,3,525,'0247-945-420-2--'],
 [0x263765,0xe7ac62,0xffde52,0xfff4d2,0,435,'7974-25-7420-40-'],
 [0x342a78,0x649cc7,0xbfffa0,0xdfe3ff,2,395,'042-907-240-759-'],
 [0x763749,0xffad63,0xffed94,0xffedc9,4,515,'579-754-025-42--'],
 [0x242e71,0x4ed4d2,0xfca5ff,0xd9ffff,-5,550,'20-427-549-2-0--'],
 [0x224764,0xd689c0,0xa3fbff,0xffe2fc,-2,455,'04-257-420-74-2-'],
 [0x422358,0xff7951,0xffc36e,0xffdcca,-3,585,'0-52-47-94-75---'],
 [0x513476,0xf079be,0x95ffee,0xfbd7ff,1,505,'42-074-295-742--'],
 [0x273856,0x5e9da8,0xff9566,0xd4f4f9,5,385,'024-024-797-542-'],
 [0x262674,0x9787f1,0xffda79,0xfff6df,0,555,'0479-752-420-0--']
] as const;
export function world(level:number){
 const {id,name}=chapterForLevel(level);
 const [sky,horizon,planet,glaze,tonic,beat,melody]=scores[id-1]!;
 return {id,name,sky,horizon,planet,glaze,tonic,beat,melody};
}
export function musicEnabled(){
 try{return localStorage.getItem('stars-score')!=='off';}catch{return true;}
}
export function setMusic(enabled:boolean){
 try{localStorage.setItem('stars-score',enabled?'on':'off');}catch{/* Optional setting. */}
}
