import {expect,it} from 'vitest';
import proofs from '../../validation/campaign/generated/proofs.json';
import {PAR_TABLE,missionPar,pawsFor} from '../../src/campaign/par';
it('keeps Pepper\'s par equal to every verified winning route',()=>{
 expect(PAR_TABLE).toHaveLength(1000);
 for(const proof of proofs as {levelId:number;actions:unknown[]}[])expect(missionPar(proof.levelId),`mission ${proof.levelId}`).toBe(proof.actions.length);
});
it('awards three paws at par, two within two moves, one otherwise, and caps supplies at two',()=>{
 const par=missionPar(3)!;
 expect(pawsFor(3,par)).toBe(3);expect(pawsFor(3,par-1)).toBe(3);expect(pawsFor(3,par+2)).toBe(2);expect(pawsFor(3,par+3)).toBe(1);expect(pawsFor(3,par,true)).toBe(2);
});
