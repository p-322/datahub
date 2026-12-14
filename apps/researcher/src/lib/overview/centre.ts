// Where a place's circle sits (spec of 2026-12-14): a place without places
// under it at its own point; a region at the object-weighted centre of what
// lies under it in this search, worked out on the sphere, so it crosses the
// date line correctly.

const rad = Math.PI / 180;

export function weightedPoint(
  path: string,
  counts: Map<string, number>,
  points: Record<string, [number, number]>
): [number, number] | undefined {
  const depth = path.split('|').length;
  const children = [...counts.keys()].filter(
    p => p.startsWith(`${path}|`) && p.split('|').length === depth + 1
  );
  let x = 0;
  let y = 0;
  let z = 0;
  let weight = 0;
  for (const child of children) {
    const point = weightedPoint(child, counts, points);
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
