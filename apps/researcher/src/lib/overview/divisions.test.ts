import {divisions, stepBudget} from './divisions';

// How the slider divides the period (owner, 2026-12-14, evening): by the
// search's own objects, not by the collection's date scale. At most 100
// steps. Centuries outside the core, the shortest run of centuries holding
// 80% of the objects; decades inside it; years in the shortest run of
// decades holding 50% of the core, cut down around its busiest decade to
// stay within the budget. 30 years or less: all years; 300 or less: no
// centuries. Each part as wide as its share of the objects, at least 12%.

const d = (year: number, count: number) => ({year, count});
const kinds = (parts: ReturnType<typeof divisions>) =>
  parts.map(p => [p.step, p.from, p.to]);
const stepsIn = (parts: ReturnType<typeof divisions>) =>
  parts.reduce((n, p) => {
    let k = 0;
    for (
      let y = p.from;
      y <= p.to;
      y = Math.floor(y / p.step) * p.step + p.step
    )
      k++;
    return n + k;
  }, 0);

describe('the divisions of the slider', () => {
  it('are all years for 30 years or less', () => {
    expect(
      kinds(divisions({period: {from: 1901, to: 1930}, decades: [d(1900, 5)]}))
    ).toEqual([[1, 1901, 1930]]);
  });

  it('are decades, with years where half the objects are, for 300 years or less', () => {
    const decades = [
      ...[1800, 1810, 1820, 1830, 1840, 1850].map(y => d(y, 40)),
      d(1860, 120),
      d(1870, 120),
      d(1880, 120),
      d(1890, 20),
      d(1900, 5),
    ];
    expect(kinds(divisions({period: {from: 1801, to: 1901}, decades}))).toEqual(
      [
        [10, 1801, 1859],
        [1, 1860, 1889],
        [10, 1890, 1901],
      ]
    );
  });

  // The Indonesia search of 1710–1945, as an example.
  const indonesia = [
    d(1750, 50),
    ...[1800, 1810, 1820, 1830, 1840, 1850, 1860].map(y => d(y, 100)),
    d(1870, 1000),
    d(1880, 1200),
    d(1890, 1300),
    d(1900, 1300),
    d(1910, 1300),
    d(1920, 1000),
    d(1930, 1000),
    d(1940, 200),
  ];

  it('are centuries outside the core, decades in it, years where it is busiest', () => {
    const parts = divisions({
      period: {from: 1710, to: 1945},
      decades: indonesia,
    });
    expect(kinds(parts)).toEqual([
      [100, 1710, 1799],
      [10, 1800, 1879],
      [1, 1880, 1919],
      [10, 1920, 1945],
    ]);
  });

  it('give each part its share of the objects, but at least 12%', () => {
    const parts = divisions({
      period: {from: 1710, to: 1945},
      decades: indonesia,
    });
    const width = (i: number) => parts[i].end - parts[i].start;
    const all = parts.reduce((sum, _, i) => sum + width(i), 0);
    expect(width(0) / all).toBeCloseTo(0.12, 2);
    expect(width(1) / width(2)).toBeCloseTo(1700 / 5100, 6);
    expect(width(3) / width(2)).toBeCloseTo(2200 / 5100, 6);
    expect(parts[0].start).toBe(0);
    expect(parts[parts.length - 1].end).toBe(1);
    parts.slice(1).forEach((p, i) => expect(p.start).toBe(parts[i].end));
  });

  it('cut the years down around the busiest decade to stay within 100 steps', () => {
    const flat = [];
    for (let y = 1000; y < 1800; y += 100) flat.push(d(y, 10));
    for (let y = 1800; y < 2000; y += 10) flat.push(d(y, 100));
    const parts = divisions({period: {from: 1000, to: 2026}, decades: flat});
    expect(kinds(parts)).toEqual([
      [100, 1000, 1799],
      [1, 1800, 1869],
      [10, 1870, 1999],
      [100, 2000, 2026],
    ]);
    expect(stepsIn(parts)).toBeLessThanOrEqual(stepBudget);
  });

  it('have no years when not even one decade of them fits', () => {
    const flat = [];
    for (let y = -6000; y < 1800; y += 100) flat.push(d(y, 1));
    for (let y = 1800; y < 2000; y += 10) flat.push(d(y, 100));
    const parts = divisions({period: {from: -6000, to: 2026}, decades: flat});
    expect(parts.some(p => p.step === 1)).toBe(false);
    expect(parts.some(p => p.step === 10)).toBe(true);
  });

  it('are plain decades or centuries when nothing is dated', () => {
    expect(
      kinds(divisions({period: {from: 1800, to: 1949}, decades: []}))
    ).toEqual([[10, 1800, 1949]]);
    expect(
      kinds(divisions({period: {from: 1000, to: 1949}, decades: []}))
    ).toEqual([[100, 1000, 1949]]);
  });
});
