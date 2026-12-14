// The slider's steps (spec of 2026-12-14, years added the same day): the
// date block's steps (years where the scale steps by year, decades where it
// steps by decade, centuries before that, the last cut off at the end year),
// within the period: the date chip's, or the whole
// scale. An object counts in the step of its start year (the histogram's
// rule, decided by the owner on 2026-12-12). Empty steps stay: time runs on.
import type {Chip, DateChip} from '@p-322/api/src/search-chips/chips';
import {positionOfYear, type Stretch} from '@/lib/date-scale';

export interface StepBucket {
  year: number;
  count: number;
  places: {path: string; count: number}[];
  museums: {name: string; count: number}[];
}

export interface TimeStep {
  from: number;
  to: number;
  // Years, decades or centuries.
  size: 1 | 10 | 100;
  count: number;
  places: Record<string, number>;
  museums: Record<string, number>;
}

export function periodOf(
  chips: Chip[],
  scale: Stretch[]
): {from: number; to: number} {
  const first = scale[0]?.from ?? 0;
  const last = scale[scale.length - 1]?.to ?? 0;
  const chip = chips.find(
    (c): c is DateChip => c.kind === 'date' && !c.negated
  );
  return {from: chip?.from ?? first, to: chip?.to ?? last};
}

const toRecord = <K extends 'path' | 'name'>(
  list: ({count: number} & Record<K, string>)[],
  key: K
) => Object.fromEntries(list.map(x => [x[key], x.count]));

export function timeSteps({
  scale,
  period,
  decades,
  centuries,
  years = [],
}: {
  scale: Stretch[];
  period: {from: number; to: number};
  decades: StepBucket[];
  centuries: StepBucket[];
  years?: StepBucket[];
}): TimeStep[] {
  const end = scale[scale.length - 1]?.to ?? period.to;
  const sources = {
    1: new Map(years.map(b => [b.year, b])),
    10: new Map(decades.map(b => [b.year, b])),
    100: new Map(centuries.map(b => [b.year, b])),
  };
  const steps: TimeStep[] = [];
  for (const stretch of scale) {
    const width = stretch.step;
    const source = sources[width];
    const start = Math.floor(stretch.from / width) * width;
    // The last stretch ends at the end year, and holds it.
    const limit = stretch === scale[scale.length - 1] ? end + 1 : stretch.to;
    for (let year = start; year < limit; year += width) {
      const to = Math.min(year + width - 1, end);
      if (to < period.from || year > period.to) continue;
      const b = source.get(year);
      steps.push({
        from: year,
        to,
        size: width,
        count: b?.count ?? 0,
        places: b ? toRecord(b.places, 'path') : {},
        museums: b ? toRecord(b.museums, 'name') : {},
      });
    }
  }
  return steps;
}

const add = (into: Record<string, number>, from: Record<string, number>) => {
  for (const [k, v] of Object.entries(from)) into[k] = (into[k] ?? 0) + v;
};

export function accumulate(
  steps: TimeStep[],
  index: number,
  mode: 'step' | 'upTo'
): Omit<TimeStep, 'from' | 'to' | 'size'> {
  const chosen = mode === 'step' ? [steps[index]] : steps.slice(0, index + 1);
  const total = {count: 0, places: {}, museums: {}} as Omit<
    TimeStep,
    'from' | 'to' | 'size'
  >;
  for (const s of chosen) {
    if (!s) continue;
    total.count += s.count;
    add(total.places, s.places);
    add(total.museums, s.museums);
  }
  return total;
}

// 0.7 s a step; faster for long periods, so a whole play takes at most 30 s.
export function stepDuration(steps: number): number {
  return Math.min(700, Math.floor(30000 / Math.max(1, steps)));
}

// The slider's track (owner, 2026-12-14): divided like the date block's,
// cut to the period. Each step sits where its first year sits on the date
// block's scale, stretched so the first step is at 0 and the last at 1.
// The parts are the runs of steps of one size, for the captions and marks.
export interface TrackPart {
  step: 1 | 10 | 100;
  from: number;
  start: number;
  end: number;
}

export function stepTrack(
  steps: TimeStep[],
  scale: Stretch[]
): {positions: number[]; parts: TrackPart[]} {
  if (steps.length === 0) return {positions: [], parts: []};
  const raw = steps.map(s => positionOfYear(scale, s.from));
  const first = raw[0];
  const span = raw[raw.length - 1] - first;
  const positions = raw.map((r, i) =>
    span > 0
      ? (r - first) / span
      : steps.length > 1
        ? i / (steps.length - 1)
        : 0
  );
  const parts: TrackPart[] = [];
  steps.forEach((s, i) => {
    const step = s.size;
    const last = parts[parts.length - 1];
    if (last && last.step === step) return;
    if (last) last.end = positions[i];
    parts.push({step, from: s.from, start: positions[i], end: 1});
  });
  return {positions, parts};
}

// The step nearest a place on the track.
export function nearestStep(positions: number[], at: number): number {
  let best = 0;
  positions.forEach((p, i) => {
    if (Math.abs(p - at) < Math.abs(positions[best] - at)) best = i;
  });
  return best;
}
