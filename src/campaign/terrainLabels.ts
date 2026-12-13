import type {Tier} from '../core/types';

const names:Record<Tier,string>={1:'Void',2:'Debris',3:'Platform',4:'Biosphere',5:'Habitat'};
export const terrainName=(tier:Tier):string=>names[tier];
export const terrainArtName=(tier:Tier):string=>`orbit-${tier}`;
