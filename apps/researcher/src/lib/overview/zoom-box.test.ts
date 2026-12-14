import {zoomBox} from './zoom-box';

// The box the zoomed map fits (owner, 2026-12-14, evening): the places'
// spread plus 15% on each side, at least half a degree, the whole box at
// least 3 by 2 degrees. Points are [latitude, longitude].

const suriname: [number, number][] = [
  [4.0, -56.0],
  [5.867, -55.167],
  [5.583, -54.333],
  [3.3, -54.1],
  [5.667, -56.833],
  [5.955, -57.079],
];

describe('the box the zoomed map fits', () => {
  it('keeps Suriname to Suriname', () => {
    const box = zoomBox(suriname);
    const width = box.east - box.west;
    const height = box.north - box.south;
    expect(width).toBeGreaterThan(3.8);
    expect(width).toBeLessThan(4.0);
    // 2.66 degrees of spread; 15% is under half a degree, so half a degree.
    expect(height).toBeGreaterThan(3.6);
    expect(height).toBeLessThan(3.7);
    for (const [lat, lon] of suriname) {
      expect(lon).toBeGreaterThan(box.west);
      expect(lon).toBeLessThan(box.east);
      expect(lat).toBeGreaterThan(box.south);
      expect(lat).toBeLessThan(box.north);
    }
  });

  it('adds 15% of the spread for a large area', () => {
    const box = zoomBox([
      [5.5, 95],
      [-10, 141],
    ]);
    expect(box.west).toBeCloseTo(95 - 6.9, 6);
    expect(box.east).toBeCloseTo(141 + 6.9, 6);
    expect(box.south).toBeCloseTo(-10 - 2.325, 6);
    expect(box.north).toBeCloseTo(5.5 + 2.325, 6);
    expect(box.middle).toBeCloseTo(118, 6);
  });

  it('is at least 3 by 2 degrees around a single place', () => {
    const box = zoomBox([[5.867, -55.167]]);
    expect(box.east - box.west).toBeCloseTo(3, 6);
    expect(box.north - box.south).toBeCloseTo(2, 6);
    expect(box.middle).toBeCloseTo(-55.167, 6);
  });

  it('crosses the 180th meridian rather than spanning the world', () => {
    const box = zoomBox([
      [-17, 178.5],
      [-14, -178.5],
    ]);
    // Longitudes past 180 continue, so the box is narrow.
    expect(box.east - box.west).toBeLessThan(5);
    expect(Math.abs(Math.abs(box.middle) - 180)).toBeLessThan(0.01);
  });
});
