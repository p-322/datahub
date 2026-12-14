import type {Chip} from '@p-322/api/src/search-chips/chips';
import type {Part} from './divisions';
import {
  accumulate,
  nearestStep,
  periodOf,
  stepDuration,
  stepTrack,
  timeSteps,
} from './steps';

// The slider's steps (spec of 2026-12-14; divided by the search's own objects
// since that evening): the steps of each part the server sends, centuries,
// decades or years, cut to the part. An object counts in the step of its
// start year. Empty steps stay: time runs on.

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
const part = (
  step: 1 | 10 | 100,
  from: number,
  to: number,
  start = 0,
  end = 1
): Part => ({step, from, to, start, end});

describe('the period', () => {
  const bounds = {from: -500, to: 2026};

  it("is the date chip's", () => {
    expect(periodOf([date(1850, 1949)], bounds)).toEqual({
      from: 1850,
      to: 1949,
    });
  });

  it("runs to the search's first or last year where the chip is open", () => {
    expect(periodOf([date(1850)], bounds)).toEqual({from: 1850, to: 2026});
    expect(periodOf([date(undefined, 1700)], bounds)).toEqual({
      from: -500,
      to: 1700,
    });
  });

  it('is the whole search without a date chip, or with only an "is not" one', () => {
    expect(periodOf([], bounds)).toEqual(bounds);
    expect(periodOf([date(1850, 1949, true)], bounds)).toEqual(bounds);
  });
});

describe('the steps', () => {
  it('are the steps of each part, empty ones too, cut to the part', () => {
    const steps = timeSteps({
      parts: [
        part(100, 1710, 1799, 0, 0.12),
        part(10, 1800, 1819, 0.12, 0.5),
        part(1, 1820, 1822, 0.5, 1),
      ],
      centuries: [bucket(1700, 2)],
      decades: [bucket(1800, 3), bucket(1820, 9)],
      years: [bucket(1821, 4)],
    });
    expect(steps.map(s => [s.size, s.from, s.to, s.count])).toEqual([
      [100, 1710, 1799, 2],
      [10, 1800, 1809, 3],
      [10, 1810, 1819, 0],
      [1, 1820, 1820, 0],
      [1, 1821, 1821, 4],
      [1, 1822, 1822, 0],
    ]);
    expect(steps[0].places).toEqual({Asia: 2});
    expect(steps[0].museums).toEqual({Wereldmuseum: 2});
    expect(steps[2].places).toEqual({});
  });
});

describe('the steps by millennium', () => {
  it('are millennia, counted from the millennia the server sends', () => {
    const steps = timeSteps({
      parts: [part(1000 as 1, -8000, -1, 0, 0.2), part(100, 0, 99, 0.2, 1)],
      millennia: [bucket(-8000, 25), bucket(-1000, 967)],
      centuries: [bucket(0, 9)],
      decades: [],
      years: [],
    });
    expect(steps.map(s => [s.size, s.from, s.to, s.count])).toEqual([
      [1000, -8000, -7001, 25],
      [1000, -7000, -6001, 0],
      [1000, -6000, -5001, 0],
      [1000, -5000, -4001, 0],
      [1000, -4000, -3001, 0],
      [1000, -3000, -2001, 0],
      [1000, -2000, -1001, 0],
      [1000, -1000, -1, 967],
      [100, 0, 99, 9],
    ]);
  });
});

describe('the track', () => {
  const parts = [part(10, 1850, 1899, 0, 0.4), part(1, 1900, 1919, 0.4, 1)];
  const steps = () => timeSteps({parts, centuries: [], decades: [], years: []});

  it('puts each step in the middle of its slot, evenly within a part', () => {
    const {positions} = stepTrack(steps(), parts);
    expect(positions).toHaveLength(5 + 20);
    expect(positions[0]).toBeCloseTo(0.04, 9);
    expect(positions[4]).toBeCloseTo(0.36, 9);
    expect(positions[5]).toBeCloseTo(0.415, 9);
    expect(positions[24]).toBeCloseTo(0.985, 9);
  });

  it('keeps the parts as the server divided them', () => {
    expect(stepTrack(steps(), parts).parts).toEqual([
      {step: 10, from: 1850, start: 0, end: 0.4},
      {step: 1, from: 1900, start: 0.4, end: 1},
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
      parts: [part(10, 1850, 1879)],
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
