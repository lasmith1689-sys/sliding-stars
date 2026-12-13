import {readFileSync} from 'node:fs';
import type {CampaignState} from '../../../src/campaign/types';

/** Freeze the old board. The same prefix now wins before turn 13.
 * The historical hash assertion verifies all fields including the level. */
export function priorJellyWarningState():CampaignState {
 const {level}=JSON.parse(readFileSync(new URL('../../../validation/campaign/receipts/jelly/fix1-reauthored-711-adverse-state.json',import.meta.url),'utf8'));
 return {...JSON.parse(readFileSync(new URL('./jelly-turn13.json',import.meta.url),'utf8')),level};
}
