import {buildDateScale, positionOfYear} from '@/lib/date-scale';
import type {Chip} from '@p-322/api/src/search-chips/chips';
import {
  accumulate,
  nearestStep,
  periodOf,
  stepDuration,
  stepTrack,
  timeSteps,
} from './steps';

// The slider's steps (spec of 2026-12-14, years added the same day): the
// date block's steps (years where the scale steps by year, decades where it
// steps by decade, centuries before that, the last cut off at the end year),
// within the period: the date chip's, or the whole scale. An object counts in the step of its start year. Empty steps stay:
// time runs on.

const scale = buildDateScale(
  [
    {year: -500, count: 30},
    {year: 1000, count: 100},
    {year: 1700, count: 100},
    {year: 1800, count: 1000},
    {year: 1900, count: 6000},
  ],
  {endYear: 2026}
);
const date = (from?: number, to?: number, negated = false): Chip => ({
  kind: 'date',
  ...(from === undefined ? {} : {from}),
  ...(to === undefined ? {} : {to}),
  within: 'partly',
  openDates: true,
  uncertainDates: true,
  join: 'and',
  negated,
});
const bucket = (year: number, count: number, extra = {}) => ({
  year,
  count,
  places: [{path: 'Asia', count}],
  museums: [{name: 'Wereldmuseum', count}],
  ...extra,
});

describe('the period', () => {
  it("is the date chip's", () => {
    expect(periodOf([date(1850, 1949)], scale)).toEqual({from: 1850, to: 1949});
  });

  it("runs to the scale's end where the chip is open", () => {
    expect(periodOf([date(1850)], scale)).toEqual({from: 1850, to: 2026});
    expect(periodOf([date(undefined, 1700)], scale)).toEqual({
      from: -500,
      to: 1700,
    });
  });

  it('is the whole scale without a date chip, or with only an "is not" one', () => {
    expect(periodOf([], scale)).toEqual({from: -500, to: 2026});
    expect(periodOf([date(1850, 1949, true)], scale)).toEqual({
      from: -500,
      to: 2026,
    });
  });
});

describe('the steps', () => {
  it('are decades within the period, empty ones too', () => {
    const steps = timeSteps({
      scale,
      period: {from: 1850, to: 1889},
      decades: [bucket(1850, 3), bucket(1870, 5)],
      centuries: [],
      years: [],
    });
    expect(steps.map(s => [s.from, s.to, s.count])).toEqual([
      [1850, 1859, 3],
      [1860, 1869, 0],
      [1870, 1879, 5],
      [1880, 1889, 0],
    ]);
    expect(steps[0].places).toEqual({Asia: 3});
    expect(steps[0].museums).toEqual({Wereldmuseum: 3});
    expect(steps[1].places).toEqual({});
  });

  it('are centuries where the scale steps by century, and cut off at the end year', () => {
    const steps = timeSteps({
      scale,
      period: {from: -500, to: 2026},
      decades: [],
      centuries: [bucket(-500, 2)],
      years: [bucket(2026, 7)],
    });
    expect(steps[0]).toMatchObject({from: -500, to: -401, count: 2});
    expect(steps[steps.length - 1]).toMatchObject({
      from: 2026,
      to: 2026,
      count: 7,
    });
    const centuryStretch = scale.find(s => s.step === 100)!;
    expect(
      steps
        .filter(s => s.from < centuryStretch.to)
        .every(s => s.to - s.from === 99)
    ).toBe(true);
  });
  it('are single years where the scale steps by year', () => {
    const steps = timeSteps({
      scale,
      period: {from: 1895, to: 1902},
      decades: [bucket(1890, 4)],
      centuries: [],
      years: [bucket(1900, 2), bucket(1902, 1)],
    });
    expect(steps.map(s => [s.from, s.to, s.count])).toEqual([
      [1890, 1899, 4],
      [1900, 1900, 2],
      [1901, 1901, 0],
      [1902, 1902, 1],
    ]);
  });
});

// The slider's track (2026-12-14): divided like the date block's, cut to the
// period; a mark where the step changes.
describe('the track', () => {
  const steps = () =>
    timeSteps({
      scale,
      period: {from: 1850, to: 1919},
      decades: [],
      centuries: [],
      years: [],
    });

  it('runs from the first step to the last', () => {
    const {positions} = stepTrack(steps(), scale);
    expect(positions).toHaveLength(5 + 20);
    expect(positions[0]).toBe(0);
    expect(positions[positions.length - 1]).toBe(1);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it('gives each kind of step the share the date block gives it', () => {
    const {positions} = stepTrack(steps(), scale);
    const at = (year: number) => positionOfYear(scale, year);
    expect(positions[5] / (1 - positions[5])).toBeCloseTo(
      (at(1900) - at(1850)) / (at(1919) - at(1900)),
      6
    );
    expect(positions[2] - positions[1]).toBeCloseTo(
      positions[1] - positions[0],
      6
    );
  });

  it('names its parts, each from the year its steps start', () => {
    const {positions, parts} = stepTrack(steps(), scale);
    expect(parts).toEqual([
      {step: 10, from: 1850, start: 0, end: positions[5]},
      {step: 1, from: 1900, start: positions[5], end: 1},
    ]);
  });

  it('has one part where the period has one kind of step', () => {
    const one = timeSteps({
      scale,
      period: {from: 1850, to: 1889},
      decades: [],
      centuries: [],
      years: [],
    });
    expect(stepTrack(one, scale).parts).toEqual([
      {step: 10, from: 1850, start: 0, end: 1},
    ]);
  });

  it('snaps a place on the track to the nearest step', () => {
    expect(nearestStep([0, 0.2, 0.6, 1], 0.35)).toBe(1);
    expect(nearestStep([0, 0.2, 0.6, 1], 0.45)).toBe(2);
    expect(nearestStep([0, 0.2, 0.6, 1], 1)).toBe(3);
  });
});

describe('what a step shows', () => {
  const steps = () =>
    timeSteps({
      scale,
      period: {from: 1850, to: 1879},
      decades: [
        bucket(1850, 3),
        bucket(1860, 4, {museums: [{name: 'Rijksmuseum Amsterdam', count: 4}]}),
        bucket(1870, 5),
      ],
      centuries: [],
      years: [],
    });

  it('is that step alone', () => {
    expect(accumulate(steps(), 1, 'step')).toEqual({
      count: 4,
      places: {Asia: 4},
      museums: {'Rijksmuseum Amsterdam': 4},
    });
  });

  it('or everything up to and including it', () => {
    expect(accumulate(steps(), 2, 'upTo')).toEqual({
      count: 12,
      places: {Asia: 12},
      museums: {Wereldmuseum: 8, 'Rijksmuseum Amsterdam': 4},
    });
  });
});

describe('how long a step plays', () => {
  it('is 0.7 s, less for long periods, so a whole play takes at most 30 s', () => {
    expect(stepDuration(20)).toBe(700);
    expect(stepDuration(100)).toBe(300);
    expect(stepDuration(150)).toBe(200);
  });
});
