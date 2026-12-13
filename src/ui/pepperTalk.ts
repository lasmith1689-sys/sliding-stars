/** Pepper and Commander Zena's little reactions. Chosen by mission number so a
 * replay reads the same and nothing depends on random state. */
const PERFECT=['Perfect route! Pepper is doing zoomies.','Three paws! Pepper howled at the stars for you.','Flawless, Commander Zena. Pepper approves.','Pepper has never wagged this hard.','Textbook rescue. Extra treats tonight.'];
const GOOD=['Lovely work, Commander Zena!','Pepper thumped her tail the whole time.','So close to perfect. Pepper noticed.','Smooth flying. Pepper kept your seat warm.','Nicely done. Pepper wants a victory walk.'];
const DONE=['Everyone is home. That is what counts.','Pepper thinks every rescue is a good rescue.','Safe and sound. Pepper is proud of you.','Home at last. Pepper brought a blanket.','A cozy ending. Pepper saved you the comfy spot.'];
const HEADLINES=['Mission complete!','Everyone’s home!','Rescue complete!','Welcome home!'];
export const winLine=(levelId:number,paws:1|2|3):string=>{const pool=paws===3?PERFECT:paws===2?GOOD:DONE;return pool[levelId%pool.length]!;};
export const winHeadline=(levelId:number):string=>HEADLINES[levelId%HEADLINES.length]!;
