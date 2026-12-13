import type { Pos } from './types';

export const stationSides=({r,c}:Pos):Pos[]=>[{r:r-1,c},{r:r+1,c},{r,c:c-1},{r,c:c+1}];

/** Is (r, c+side) an in-bounds, in-mask cell? */
function sideOpen(mask: boolean[][], rows: number, cols: number, r: number, c: number, side: -1 | 1): boolean {
  const cc = c + side;
  return r >= 0 && r < rows && cc >= 0 && cc < cols && mask[r]?.[cc] === true;
}

/** Cosmetic orientation retained for save and RNG compatibility. */
export function chooseFacing(
  mask: boolean[][], rows: number, cols: number, r: number, c: number, randBit: number,
  blockedAt?: (r: number, c: number) => boolean,
): 'left' | 'right' {
  const left = sideOpen(mask, rows, cols, r, c, -1);
  const right = sideOpen(mask, rows, cols, r, c, 1);
  if (left && !right) return 'left';
  if (right && !left) return 'right';
  if (!left && !right) return 'right';
  if (blockedAt) {
    const leftClear = !blockedAt(r, c - 1);
    const rightClear = !blockedAt(r, c + 1);
    if (leftClear && !rightClear) return 'left';
    if (rightClear && !leftClear) return 'right';
  }
  return randBit < 0.5 ? 'left' : 'right';
}
