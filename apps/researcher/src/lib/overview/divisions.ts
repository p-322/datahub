// How the slider divides the period (owner, 2026-12-14, evening): by the
// search's own objects, not by the collection's date scale.
// - At most 100 steps (stepBudget).
// - 30 years or less: all years.
// - Longer than 200 years: centuries outside the core, the shortest run of
//   centuries holding 80% of the objects. Otherwise the whole period is the
//   core.
// - Decades in the core; years in the shortest run of decades holding 50%
//   of the core, cut down around its busiest decade to stay within the
//   budget, and left out when not even one decade of years fits.
// - Longer than 2,000 years: millennia before the earliest millennium
//   holding 1% of the objects, never after it (owner, 2026-12-14); the rules
//   above from there on.
// - Each part as wide as its share of the objects, at least 12%.
// Ties go to the run with more objects, then to the earlier one.
// The owner agreed "300 years" for "no centuries"; built as 200 so that his
// example of 1710–1945 (236 years) gets the century step he was shown.

export interface YearCount {
  year: number;
  count: number;
}

export interface Part {
  step: 1 | 10 | 100 | 1000;
  // First and last year, both inclusive.
  from: number;
  to: number;
  // Where the part starts and ends on the track, from 0 to 1.
  start: number;
  end: number;
}

export const stepBudget = 100;
const minShare = 0.12;
const yearsOnly = 30;
const noCenturies = 200;
const coreShare = 0.8;
const millenniaAfter = 2000;
const millenniumShare = 0.01;
const yearShare = 0.5;

const floorTo = (year: number, step: number) => Math.floor(year / step) * step;

// The steps from `from` to `to`, each cut at a multiple of `step`.
export function stepsBetween(step: number, from: number, to: number): number {
  let n = 0;
  for (let y = from; y <= to; y = floorTo(y, step) + step) n++;
  return n;
}

// The shortest run of buckets holding `share` of their total; ties go to the
// run with more, then the earlier one. Indexes, inclusive.
function shortestRun(counts: number[], share: number): [number, number] {
  const total = counts.reduce((a, b) => a + b, 0);
  for (let length = 1; length <= counts.length; length++) {
    let best: [number, number] | null = null;
    let bestSum = -1;
    for (let i = 0; i + length <= counts.length; i++) {
      let sum = 0;
      for (let k = i; k < i + length; k++) sum += counts[k];
      if (sum >= share * total && sum > bestSum) {
        best = [i, i + length - 1];
        bestSum = sum;
      }
    }
    if (best) return best;
  }
  return [0, counts.length - 1];
}

function bucketsOf(
  decades: YearCount[],
  step: number,
  from: number,
  to: number
): {year: number; count: number}[] {
  const buckets: {year: number; count: number}[] = [];
  for (let y = floorTo(from, step); y <= to; y += step) {
    buckets.push({year: y, count: 0});
  }
  for (const d of decades) {
    const b = buckets.find(x => d.year >= x.year && d.year < x.year + step);
    if (b) b.count += d.count;
  }
  return buckets;
}

export function divisions({
  period,
  decades,
}: {
  period: {from: number; to: number};
  decades: YearCount[];
}): Part[] {
  const {from, to} = period;
  const dated = decades.filter(
    d => d.count > 0 && d.year + 9 >= from && d.year <= to
  );
  const total = dated.reduce((a, d) => a + d.count, 0);
  const raw: {step: 1 | 10 | 100 | 1000; from: number; to: number}[] = [];

  if (to - from + 1 <= yearsOnly) {
    raw.push({step: 1, from, to});
  } else if (total === 0) {
    raw.push({step: to - from + 1 > noCenturies ? 100 : 10, from, to});
  } else {
    // Millennia first, where the period is long enough: up to the earliest
    // millennium with 1% of the objects.
    let lo = from;
    if (to - from + 1 > millenniaAfter) {
      const dense = bucketsOf(dated, 1000, from, to).find(
        m => m.count >= millenniumShare * total
      );
      if (dense && dense.year > from) {
        raw.push({step: 1000, from, to: dense.year - 1});
        lo = dense.year;
      }
    }
    let coreFrom = lo;
    let coreTo = to;
    if (to - lo + 1 > noCenturies) {
      const centuries = bucketsOf(dated, 100, lo, to);
      const [i, j] = shortestRun(
        centuries.map(c => c.count),
        coreShare
      );
      coreFrom = Math.max(lo, centuries[i].year);
      coreTo = Math.min(to, centuries[j].year + 99);
    }
    const outside =
      (lo > from ? stepsBetween(1000, from, lo - 1) : 0) +
      (coreFrom > lo ? stepsBetween(100, lo, coreFrom - 1) : 0) +
      (coreTo < to ? stepsBetween(100, coreTo + 1, to) : 0);
    const inCore = bucketsOf(dated, 10, coreFrom, coreTo);
    const yearsOf = (i: number, j: number) => ({
      from: Math.max(coreFrom, inCore[i].year),
      to: Math.min(coreTo, inCore[j].year + 9),
    });
    const stepsWith = (i: number, j: number) => {
      const y = yearsOf(i, j);
      return (
        outside +
        (y.from > coreFrom ? stepsBetween(10, coreFrom, y.from - 1) : 0) +
        (y.to - y.from + 1) +
        (y.to < coreTo ? stepsBetween(10, y.to + 1, coreTo) : 0)
      );
    };
    let [i, j] = shortestRun(
      inCore.map(d => d.count),
      yearShare
    );
    if (stepsWith(i, j) > stepBudget) {
      // Around the busiest decade of the run, towards the busier side.
      const [runFrom, runTo] = [i, j];
      let busiest = runFrom;
      for (let k = runFrom; k <= runTo; k++) {
        if (inCore[k].count > inCore[busiest].count) busiest = k;
      }
      i = busiest;
      j = busiest;
      for (;;) {
        const left = i > runFrom ? inCore[i - 1].count : -1;
        const right = j < runTo ? inCore[j + 1].count : -1;
        if (left < 0 && right < 0) break;
        const [ni, nj] = left >= right ? [i - 1, j] : [i, j + 1];
        if (stepsWith(ni, nj) > stepBudget) break;
        [i, j] = [ni, nj];
      }
    }
    const fits = stepsWith(i, j) <= stepBudget;
    const years = fits ? yearsOf(i, j) : null;
    if (coreFrom > lo) raw.push({step: 100, from: lo, to: coreFrom - 1});
    if (years) {
      if (years.from > coreFrom)
        raw.push({step: 10, from: coreFrom, to: years.from - 1});
      raw.push({step: 1, ...years});
      if (years.to < coreTo)
        raw.push({step: 10, from: years.to + 1, to: coreTo});
    } else {
      raw.push({step: 10, from: coreFrom, to: coreTo});
    }
    if (coreTo < to) raw.push({step: 100, from: coreTo + 1, to});
  }

  // The shares: each part's objects, at least 12%; without objects, by
  // the number of steps.
  const weights = raw.map(part =>
    total === 0
      ? stepsBetween(part.step, part.from, part.to)
      : dated
          .filter(d => {
            const y = Math.max(d.year, from);
            return y >= part.from && y <= part.to;
          })
          .reduce((a, d) => a + d.count, 0)
  );
  const widths = shares(weights);
  let start = 0;
  return raw.map((part, k) => {
    const end = k === raw.length - 1 ? 1 : start + widths[k];
    const out = {...part, start, end};
    start = end;
    return out;
  });
}

function shares(weights: number[]): number[] {
  if (weights.length === 1) return [1];
  const fixed = new Set<number>();
  for (;;) {
    const free = weights
      .map((w, k) => (fixed.has(k) ? 0 : w))
      .reduce((a, b) => a + b, 0);
    const left = 1 - minShare * fixed.size;
    const widths = weights.map((w, k) =>
      fixed.has(k) ? minShare : free > 0 ? (left * w) / free : 0
    );
    const under = widths.findIndex((w, k) => !fixed.has(k) && w < minShare);
    if (under === -1) return widths;
    fixed.add(under);
  }
}
