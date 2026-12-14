// The slider's steps (spec of 2026-12-14; divided by the search's own
// objects since that evening, see divisions.ts): the steps of each part the
// server sends, centuries, decades or years, cut to the part. An object
// counts in the step of its start year (the histogram's rule, decided by the
// owner on 2026-12-12). Empty steps stay: time runs on.
import type {Chip, DateChip} from '@p-322/api/src/search-chips/chips';
import type {Part} from './divisions';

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
  size: 1 | 10 | 100 | 1000;
  count: number;
  places: Record<string, number>;
  museums: Record<string, number>;
}

// The period: the date chip's, or where it is open, the search's own first
// or last dated year.
export function periodOf(
  chips: Chip[],
  bounds: {from: number; to: number}
): {from: number; to: number} {
  const chip = chips.find(
    (c): c is DateChip => c.kind === 'date' && !c.negated
  );
  return {from: chip?.from ?? bounds.from, to: chip?.to ?? bounds.to};
}

const toRecord = <K extends 'path' | 'name'>(
  list: ({count: number} & Record<K, string>)[],
  key: K
) => Object.fromEntries(list.map(x => [x[key], x.count]));

export function timeSteps({
  parts,
  decades,
  centuries,
  years = [],
  millennia = [],
}: {
  parts: Part[];
  decades: StepBucket[];
  centuries: StepBucket[];
  years?: StepBucket[];
  millennia?: StepBucket[];
}): TimeStep[] {
  const sources = {
    1000: new Map(millennia.map(b => [b.year, b])),
    1: new Map(years.map(b => [b.year, b])),
    10: new Map(decades.map(b => [b.year, b])),
    100: new Map(centuries.map(b => [b.year, b])),
  };
  const steps: TimeStep[] = [];
  for (const part of parts) {
    const width = part.step;
    for (let year = part.from; year <= part.to; ) {
      const bucketYear = Math.floor(year / width) * width;
      const to = Math.min(bucketYear + width - 1, part.to);
      const b = sources[width].get(bucketYear);
      steps.push({
        from: year,
        to,
        size: width,
        count: b?.count ?? 0,
        places: b ? toRecord(b.places, 'path') : {},
        museums: b ? toRecord(b.museums, 'name') : {},
      });
      year = bucketYear + width;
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

// The slider's track (owner, 2026-12-14): the parts as the server divided
// them, each part's steps evenly over it, each step in the middle of its
// slot. Not stretched to the ends: a part of one step would shrink to a
// point at the end of the track.
export interface TrackPart {
  step: 1 | 10 | 100 | 1000;
  from: number;
  start: number;
  end: number;
}

export function stepTrack(
  steps: TimeStep[],
  parts: Part[]
): {
  positions: number[];
  slots: {start: number; end: number}[];
  parts: TrackPart[];
} {
  if (steps.length === 0) return {positions: [], slots: [], parts: []};
  const partOf = (s: TimeStep) =>
    parts.find(p => s.from >= p.from && s.from <= p.to) ?? parts[0];
  // Each step's slot on the track: its part, divided evenly.
  const slots = steps.map(s => {
    const part = partOf(s);
    const own = steps.filter(x => partOf(x) === part);
    const width = (part.end - part.start) / own.length;
    const start = part.start + width * own.indexOf(s);
    return {start, end: start + width};
  });
  const positions = slots.map(x => (x.start + x.end) / 2);
  return {
    positions,
    slots,
    parts: parts.map(p => ({
      step: p.step,
      from: p.from,
      start: p.start,
      end: p.end,
    })),
  };
}

// The step nearest a place on the track.
export function nearestStep(positions: number[], at: number): number {
  let best = 0;
  positions.forEach((p, i) => {
    if (Math.abs(p - at) < Math.abs(positions[best] - at)) best = i;
  });
  return best;
}
