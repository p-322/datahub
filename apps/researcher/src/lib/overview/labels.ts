// Which circles carry their name (spec of 2026-12-14): the largest first, at
// most nine, none overlapping another or the edge of the map; every circle
// still names itself on hover and on keyboard focus.

export interface Circle {
  name: string;
  x: number;
  y: number;
  r: number;
}

const lineHeight = 14;
const gap = 3;

export function chooseLabels<C extends Circle>(
  circles: C[],
  options: {max: number; width: number; height: number; charWidth: number}
): (C & {labelX: number; labelY: number})[] {
  const placed: {box: [number, number, number, number]}[] = [];
  const chosen: (C & {labelX: number; labelY: number})[] = [];
  for (const c of [...circles].sort((a, b) => b.r - a.r)) {
    if (chosen.length >= options.max) break;
    const w = c.name.length * options.charWidth + 6;
    const bottom = c.y - c.r - gap;
    const box: [number, number, number, number] = [
      c.x - w / 2,
      bottom - lineHeight,
      c.x + w / 2,
      bottom,
    ];
    if (box[0] < 0 || box[2] > options.width || box[1] < 0) continue;
    const overlaps = placed.some(
      p =>
        !(
          box[2] + gap < p.box[0] ||
          box[0] > p.box[2] + gap ||
          box[3] < p.box[1] ||
          box[1] > p.box[3]
        )
    );
    if (overlaps) continue;
    placed.push({box});
    chosen.push({...c, labelX: c.x, labelY: bottom - 2});
  }
  return chosen;
}
