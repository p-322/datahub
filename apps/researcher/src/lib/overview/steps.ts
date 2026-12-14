// The slider's steps (spec of 2026-12-14): the date block's bars (decades
// where the scale steps by year or decade, centuries before that, the last
// cut off at the end year), within the period: the date chip's, or the whole
// scale. An object counts in the step of its start year (the histogram's
// rule, decided by the owner on 2026-12-12). Empty steps stay: time runs on.
import type {Chip, DateChip} from '@p-322/api/src/search-chips/chips';
import type {Stretch} from '@/lib/date-scale';

export interface StepBucket {
  year: number;
  count: number;
  places: {path: string; count: number}[];
  museums: {name: string; count: number}[];
}

export interface TimeStep {
  from: number;
  to: number;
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
}: {
  scale: Stretch[];
  period: {from: number; to: number};
  decades: StepBucket[];
  centuries: StepBucket[];
}): TimeStep[] {
  const end = scale[scale.length - 1]?.to ?? period.to;
  const byDecade = new Map(decades.map(b => [b.year, b]));
  const byCentury = new Map(centuries.map(b => [b.year, b]));
  const steps: TimeStep[] = [];
  for (const stretch of scale) {
    const width = stretch.step === 100 ? 100 : 10;
    const source = width === 100 ? byCentury : byDecade;
    const start = Math.floor(stretch.from / width) * width;
    for (let year = start; year < stretch.to; year += width) {
      const to = Math.min(year + width - 1, end);
      if (to < period.from || year > period.to) continue;
      const b = source.get(year);
      steps.push({
        from: year,
        to,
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
): Omit<TimeStep, 'from' | 'to'> {
  const chosen = mode === 'step' ? [steps[index]] : steps.slice(0, index + 1);
  const total = {count: 0, places: {}, museums: {}} as Omit<
    TimeStep,
    'from' | 'to'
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
