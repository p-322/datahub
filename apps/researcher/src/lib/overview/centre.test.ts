import {placesBelow, weightedPoint} from './centre';

// Where a place's circle sits (spec of 2026-12-14): a place without places
// under it at its own point; a region at the object-weighted centre of what
// lies under it in this search, so "Asia" sits where the search's Asian
// objects are and not over India.

const counts = new Map([
  ['Asia', 100],
  ['Asia|South-eastern Asia', 90],
  ['Asia|Southern Asia', 10],
  ['Oceania|Polynesia', 2],
  ['Oceania|Polynesia|A', 1],
  ['Oceania|Polynesia|B', 1],
  ['Europe', 5],
]);
const points: Record<string, [number, number]> = {
  Asia: [26.1, 76.6],
  'Asia|South-eastern Asia': [0, 118],
  'Asia|Southern Asia': [22, 78],
  'Oceania|Polynesia': [-16, -164],
  'Oceania|Polynesia|A': [-15, 179],
  'Oceania|Polynesia|B': [-15, -179],
  Europe: [50, 10],
};

describe("a place's point", () => {
  it('is its own when nothing lies under it', () => {
    expect(
      weightedPoint('Europe', counts, points, placesBelow(counts.keys()))
    ).toEqual([50, 10]);
  });

  it('is the object-weighted centre of what lies under it', () => {
    const [lat, lon] = weightedPoint(
      'Asia',
      counts,
      points,
      placesBelow(counts.keys())
    )!;
    expect(lon).toBeGreaterThan(110);
    expect(lat).toBeLessThan(5);
    expect(lat).toBeGreaterThan(0);
  });

  // Every level counts: a region above regions follows the places at the
  // bottom, not the points its regions have on file.
  it('follows the places at the bottom, however many levels lie between', () => {
    const deep = new Map([
      ['Asia', 10],
      ['Asia|South-eastern Asia', 10],
      ['Asia|South-eastern Asia|Indonesia', 10],
      ['Asia|South-eastern Asia|Indonesia|Java', 10],
    ]);
    const onFile: Record<string, [number, number]> = {
      Asia: [26.1, 76.6],
      'Asia|South-eastern Asia': [0, 118],
      'Asia|South-eastern Asia|Indonesia': [-2, 118],
      'Asia|South-eastern Asia|Indonesia|Java': [-7.5, 110],
    };
    expect(
      weightedPoint('Asia', deep, onFile, placesBelow(deep.keys()))
    ).toEqual([-7.5, 110]);
  });

  it('crosses the date line rather than averaging to Greenwich', () => {
    const [, lon] = weightedPoint(
      'Oceania|Polynesia',
      counts,
      points,
      placesBelow(counts.keys())
    )!;
    expect(Math.abs(lon)).toBeGreaterThan(179);
  });

  it('skips what has no point, and falls back to its own', () => {
    const noPoints: Record<string, [number, number]> = {Asia: [26.1, 76.6]};
    expect(
      weightedPoint('Asia', counts, noPoints, placesBelow(counts.keys()))
    ).toEqual([26.1, 76.6]);
  });

  it('is unknown without any point', () => {
    expect(
      weightedPoint('Asia', counts, {}, placesBelow(counts.keys()))
    ).toBeUndefined();
  });
});
