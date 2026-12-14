import {describe, expect, it} from '@jest/globals';
import {buildDateScale, positionOfYear, yearAtPosition} from './date-scale';

// The scale of the date slider (spec of 2026-12-12, "Search by date"), fixed
// for the collection and computed from its counts per century: by year for
// the most recent centuries that together hold 80% of the dated objects; by
// decade back to the earliest century holding at least 1%; by century before
// that, back to the earliest millennium holding at least 1%; by millennium
// before that, where it would otherwise run by century for more than 2,000
// years (millennia added by the owner on 2026-12-14). Each stretch as wide as its share of the objects, but at least 16% of
// the track and one pixel per step on a 300-pixel track; the busiest stretch
// takes the rest. It ends at the current year.

// Version 2's counts per century, measured on 2026-12-12.
const v2 = [
  [-3500, 9],
  [-3100, 1],
  [-3000, 2],
  [-2900, 1],
  [-2600, 1],
  [-2500, 3],
  [-2400, 5],
  [-2300, 9],
  [-2200, 16],
  [-2100, 6],
  [-2000, 18],
  [-1900, 4],
  [-1800, 5],
  [-1700, 1],
  [-1600, 1],
  [-1500, 13],
  [-1400, 13],
  [-1300, 15],
  [-1200, 31],
  [-1100, 23],
  [-1000, 92],
  [-900, 22],
  [-800, 35],
  [-700, 67],
  [-600, 57],
  [-500, 111],
  [-400, 82],
  [-300, 226],
  [-200, 235],
  [-100, 257],
  [0, 234],
  [100, 282],
  [200, 555],
  [300, 753],
  [400, 907],
  [500, 1161],
  [600, 1225],
  [700, 1119],
  [800, 1322],
  [900, 1514],
  [1000, 2943],
  [1100, 2594],
  [1200, 3029],
  [1300, 3497],
  [1400, 3365],
  [1500, 2461],
  [1600, 3075],
  [1700, 12237],
  [1800, 58190],
  [1900, 129807],
  [2000, 7315],
].map(([year, count]) => ({year, count}));

const steps = (scale: ReturnType<typeof buildDateScale>) =>
  scale.map(({from, to, step}) => ({from, to, step}));

describe('the scale on version 2', () => {
  const scale = buildDateScale(v2, {endYear: 2026});

  it('by millennium from 3500 BCE, by century from 0, by decade from 1000, by year from 1800 to this year', () => {
    expect(steps(scale)).toEqual([
      {from: -3500, to: 0, step: 1000},
      {from: 0, to: 1000, step: 100},
      {from: 1000, to: 1800, step: 10},
      {from: 1800, to: 2026, step: 1},
    ]);
  });

  it('16% each for the millennia and the centuries, a pixel per decade for the decades, the rest for the years', () => {
    expect(scale.map(s => Math.round((s.end - s.start) * 1000) / 10)).toEqual([
      16, 16, 26.7, 41.3,
    ]);
    expect(scale[0].start).toBe(0);
    expect(scale[3].end).toBe(1);
  });
});

describe('other collections', () => {
  it('dense all the way back: one stretch by year', () => {
    const scale = buildDateScale(
      [
        {year: 1800, count: 500},
        {year: 1900, count: 500},
      ],
      {endYear: 1960}
    );
    expect(steps(scale)).toEqual([{from: 1800, to: 1960, step: 1}]);
    expect([scale[0].start, scale[0].end]).toEqual([0, 1]);
  });

  it('no century below 1% before the years: no stretch by century', () => {
    const scale = buildDateScale(
      [
        {year: 1700, count: 150},
        {year: 1800, count: 400},
        {year: 1900, count: 450},
      ],
      {endYear: 2026}
    );
    expect(steps(scale)).toEqual([
      {from: 1700, to: 1800, step: 10},
      {from: 1800, to: 2026, step: 1},
    ]);
  });

  // Version 2's counts per millennium, measured by the owner on 2026-12-14,
  // each put in the millennium's first century (the first millennium CE
  // spread over its centuries).
  it('back to 8000 BCE: by millennium before year 0', () => {
    const scale = buildDateScale(
      [
        [-8000, 25],
        [-7000, 14],
        [-6000, 59],
        [-5000, 11],
        [-4000, 12],
        [-3000, 37],
        [-2000, 170],
        [-1000, 967],
        ...[0, 100, 200, 300, 400, 500, 600, 700, 800, 900].map(y => [y, 660]),
        [1600, 3000],
        [1700, 31580],
        [1800, 60000],
        [1900, 100000],
        [2000, 4587],
      ].map(([year, count]) => ({year, count})),
      {endYear: 2026}
    );
    expect(steps(scale)[0]).toEqual({from: -8000, to: 0, step: 1000});
    expect(steps(scale)[1]).toMatchObject({from: 0, step: 100});
  });

  it('centuries for 2,000 years or less before them: no millennia', () => {
    const scale = buildDateScale(
      [
        {year: -500, count: 30},
        {year: 1000, count: 100},
        {year: 1700, count: 100},
        {year: 1800, count: 2000},
        {year: 1900, count: 4000},
      ],
      {endYear: 2026}
    );
    expect(steps(scale)[0]).toEqual({from: -500, to: 1000, step: 100});
  });

  it('no dated objects: no scale', () => {
    expect(buildDateScale([], {endYear: 2026})).toEqual([]);
  });
});

describe('positions on the track', () => {
  const scale = buildDateScale(v2, {endYear: 2026});

  it('run from 0 to 1, in order of the years', () => {
    expect(positionOfYear(scale, -3500)).toBe(0);
    expect(positionOfYear(scale, 2026)).toBe(1);
    expect(positionOfYear(scale, 0)).toBeCloseTo(0.16);
    expect(positionOfYear(scale, 1000)).toBeCloseTo(0.32);
    expect(positionOfYear(scale, 1800)).toBeCloseTo(0.5867, 3);
  });

  it('a year beyond the scale sits at its end', () => {
    expect(positionOfYear(scale, -5000)).toBe(0);
    expect(positionOfYear(scale, 2050)).toBe(1);
  });

  it('dragging snaps to the step of the stretch: years, decades, centuries, millennia', () => {
    expect(yearAtPosition(scale, positionOfYear(scale, 1873) + 0.0001)).toBe(
      1873
    );
    expect(yearAtPosition(scale, positionOfYear(scale, 1754))).toBe(1750);
    expect(yearAtPosition(scale, positionOfYear(scale, 260))).toBe(300);
    // From the stretch's start, 3500 BCE, a thousand years at a time.
    expect(yearAtPosition(scale, positionOfYear(scale, -2400))).toBe(-2500);
  });

  it('the ends of the track are the ends of the scale', () => {
    expect(yearAtPosition(scale, 0)).toBe(-3500);
    expect(yearAtPosition(scale, 1)).toBe(2026);
  });
});
