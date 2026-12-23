// Where a place's circle sits (spec of 2026-12-14): a place without places
// under it at its own point; a region at the object-weighted centre of what
// lies under it in this search, worked out on the sphere, so it crosses the
// date line correctly.

const rad = Math.PI / 180;

// Which places lie directly below which. Made once per answer: looking for
// them in the whole list again at every place took seconds for the whole
// collection, and held up every other visitor meanwhile (2026-12-23).
export function placesBelow(paths: Iterable<string>): Map<string, string[]> {
  const below = new Map<string, string[]>();
  for (const path of paths) {
    const end = path.lastIndexOf('|');
    if (end === -1) continue;
    const parent = path.slice(0, end);
    const siblings = below.get(parent);
    if (siblings) siblings.push(path);
    else below.set(parent, [path]);
  }
  return below;
}

export function weightedPoint(
  path: string,
  counts: Map<string, number>,
  points: Record<string, [number, number]>,
  below: Map<string, string[]>
): [number, number] | undefined {
  let x = 0;
  let y = 0;
  let z = 0;
  let weight = 0;
  for (const child of below.get(path) ?? []) {
    const point = weightedPoint(child, counts, points, below);
    const w = counts.get(child) ?? 0;
    if (!point || w <= 0) continue;
    const [lat, lon] = point;
    x += w * Math.cos(lat * rad) * Math.cos(lon * rad);
    y += w * Math.cos(lat * rad) * Math.sin(lon * rad);
    z += w * Math.sin(lat * rad);
    weight += w;
  }
  if (weight === 0) return points[path];
  // Four decimals: about ten metres, and no floating-point tails.
  const round = (n: number) => Math.round(n * 1e4) / 1e4;
  return [
    round(Math.atan2(z, Math.hypot(x, y)) / rad),
    round(Math.atan2(y, x) / rad),
  ];
}
