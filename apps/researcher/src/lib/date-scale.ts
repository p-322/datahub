// The scale of the date slider (spec of 2026-12-12, "Search by date"),
// fixed for the collection and computed from its counts per century: by
// year for the most recent centuries that together hold 80% of the dated
// objects; by decade back to the earliest century holding at least 1%; by
// century before that, back to the earliest millennium holding at least 1%,
// and by millennium before that where the centuries would otherwise run for
// more than 2,000 years (millennia added by the owner on 2026-12-14). Each
// stretch as wide as its share of the objects,
// but at least 16% of the track and one pixel per step on a 300-pixel
// track; the busiest stretch takes the rest. It ends at the current year.
// Plain functions, used on the server and in the browser.
export interface YearCount {
  year: number;
  count: number;
}

export interface Stretch {
  from: number;
  // The first year after the stretch; the last stretch ends at the end year.
  to: number;
  step: 1 | 10 | 100 | 1000;
  // Where the stretch starts and ends on the track, from 0 to 1.
  start: number;
  end: number;
}

const yearsShare = 0.8;
const decadesShare = 0.01;
const centuriesShare = 0.01;
const millenniaAfter = 2000;
const minimumWidth = 0.16;
const trackPixels = 300;

export function buildDateScale(
  centuries: YearCount[],
  options: {endYear: number}
): Stretch[] {
  const sorted = centuries
    .filter(c => c.count > 0 && c.year <= options.endYear)
    .sort((a, b) => a.year - b.year);
  const total = sorted.reduce((sum, c) => sum + c.count, 0);
  if (total === 0) return [];

  // By year: the most recent centuries that together hold 80%.
  let yearsFrom = sorted[sorted.length - 1].year;
  let held = 0;
  for (let i = sorted.length - 1; i >= 0; i--) {
    held += sorted[i].count;
    yearsFrom = sorted[i].year;
    if (held / total >= yearsShare) break;
  }
  // By decade: back to the earliest century before them holding 1%.
  const dense = sorted.find(
    c => c.year < yearsFrom && c.count / total >= decadesShare
  );
  const decadesFrom = dense ? dense.year : yearsFrom;
  const first = sorted[0].year;

  // By millennium: before the earliest millennium holding 1%, where the
  // centuries would run for more than 2,000 years.
  const millennia = new Map<number, number>();
  for (const c of sorted) {
    const m = Math.floor(c.year / 1000) * 1000;
    millennia.set(m, (millennia.get(m) ?? 0) + c.count);
  }
  const denseMillennium = [...millennia.entries()]
    .sort((a, b) => a[0] - b[0])
    .find(([, count]) => count / total >= centuriesShare)?.[0];
  const centuriesFrom =
    decadesFrom - first > millenniaAfter &&
    denseMillennium !== undefined &&
    denseMillennium > first
      ? Math.min(denseMillennium, decadesFrom)
      : first;

  const parts: {from: number; to: number; step: 1 | 10 | 100 | 1000}[] = [];
  if (first < centuriesFrom)
    parts.push({from: first, to: centuriesFrom, step: 1000});
  if (centuriesFrom < decadesFrom)
    parts.push({from: centuriesFrom, to: decadesFrom, step: 100});
  if (decadesFrom < yearsFrom)
    parts.push({from: decadesFrom, to: yearsFrom, step: 10});
  parts.push({from: yearsFrom, to: options.endYear, step: 1});

  const countIn = (from: number, to: number) =>
    sorted
      .filter(c => c.year >= from && c.year < to)
      .reduce((sum, c) => sum + c.count, 0);
  const busiest = parts.reduce(
    (best, part, i) =>
      countIn(part.from, part.to) > countIn(parts[best].from, parts[best].to)
        ? i
        : best,
    0
  );
  const widths = parts.map((part, i) =>
    i === busiest
      ? 0
      : Math.max(
          countIn(part.from, part.to) / total,
          minimumWidth,
          (part.to - part.from) / part.step / trackPixels
        )
  );
  widths[busiest] =
    parts.length === 1 ? 1 : 1 - widths.reduce((a, b) => a + b, 0);

  let start = 0;
  return parts.map((part, i) => {
    const stretch = {
      ...part,
      start,
      end: i === parts.length - 1 ? 1 : start + widths[i],
    };
    start = stretch.end;
    return stretch;
  });
}

const endYearOf = (scale: Stretch[]) => scale[scale.length - 1].to;

export function positionOfYear(scale: Stretch[], year: number): number {
  if (scale.length === 0) return 0;
  if (year <= scale[0].from) return 0;
  if (year >= endYearOf(scale)) return 1;
  const s = scale.find(x => year < x.to) ?? scale[scale.length - 1];
  return s.start + ((year - s.from) / (s.to - s.from)) * (s.end - s.start);
}

// The year under a position on the track, snapped to the step of its
// stretch; the ends of the track are the ends of the scale.
export function yearAtPosition(scale: Stretch[], position: number): number {
  if (scale.length === 0) return 0;
  if (position <= 0) return scale[0].from;
  if (position >= 1) return endYearOf(scale);
  const s = scale.find(x => position < x.end) ?? scale[scale.length - 1];
  const raw =
    s.from + ((position - s.start) / (s.end - s.start)) * (s.to - s.from);
  const snapped = s.from + Math.round((raw - s.from) / s.step) * s.step;
  return Math.min(endYearOf(scale), Math.max(scale[0].from, snapped));
}

// The stretch a year is in: its step is what the arrow keys move by.
export function stepAt(scale: Stretch[], year: number): number {
  const s = scale.find(x => year < x.to) ?? scale[scale.length - 1];
  return s ? s.step : 1;
}
