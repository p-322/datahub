import {buildDateScale} from '@/lib/date-scale';
import type {Chip} from '@p-322/api/src/search-chips/chips';
import {accumulate, periodOf, stepDuration, timeSteps} from './steps';

// The slider's steps (spec of 2026-12-14): the date block's bars (decades
// where the scale steps by year or decade, centuries before that, the last
// cut off at the end year), within the period: the date chip's, or the whole
// scale. An object counts in the step of its start year. Empty steps stay:
// time runs on.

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
      decades: [bucket(2020, 7)],
      centuries: [bucket(-500, 2)],
    });
    expect(steps[0]).toMatchObject({from: -500, to: -401, count: 2});
    expect(steps[steps.length - 1]).toMatchObject({
      from: 2020,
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
