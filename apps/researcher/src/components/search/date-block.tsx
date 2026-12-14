'use client';

// The date block in the facet column (spec of 2026-12-12, "Search by
// date"): a histogram of the search without its date chip, a slider with
// two handles on the collection's scale, and two year fields. It sets the
// search's date chip, as typing 1850..1900 in the search field does; every
// option of a date stays in the chip.
import type {Chip, DateChip} from '@p-322/api/src/search-chips/chips';
import {useFormatter, useTranslations} from 'next-intl';
import {FacetTitle, FacetWrapper} from '@p-322/ui/list/base-facet';
import {KeyboardEvent, useEffect, useState} from 'react';
import {
  Stretch,
  YearCount,
  positionOfYear,
  stepAt,
  yearAtPosition,
} from '@/lib/date-scale';

export interface DateHistogram {
  decades: YearCount[];
  centuries: YearCount[];
  undated: number;
}

type T = (key: string, values?: Record<string, string | number>) => string;

// The slider's value: a position on the track in thousandths.
const track = 1000;

const isOurs = (chip: Chip): chip is DateChip =>
  chip.kind === 'date' && !chip.negated;

function formatYear(year: number, t: T) {
  return year < 0 ? t('bce', {year: -year}) : String(year);
}

// "-500", "500 BCE", "500 BC", "500 v.Chr.", "500 v.C." or "1755".
function parseYear(text: string): number | undefined {
  const typed = text.trim().toLowerCase();
  const before = /^(\d{1,4})\s*(bce|bc|v\.?\s*chr\.?|v\.?\s*c\.?)$/.exec(typed);
  if (before) return -Number(before[1]);
  if (/^-?\d{1,4}$/.test(typed)) return Number(typed);
  return undefined;
}

interface Bar {
  from: number;
  to: number;
  count: number;
  perDecade: number;
}

function barsFor(scale: Stretch[], histogram: DateHistogram): Bar[] {
  const end = scale[scale.length - 1].to;
  return scale.flatMap(stretch => {
    // A bar per millennium: the sum of its centuries, cut to the stretch
    // (millennia added by the owner on 2026-12-14).
    if (stretch.step === 1000) {
      const sums = new Map<number, number>();
      for (const c of histogram.centuries) {
        if (c.year < stretch.from || c.year >= stretch.to || c.count <= 0)
          continue;
        const m = Math.floor(c.year / 1000) * 1000;
        sums.set(m, (sums.get(m) ?? 0) + c.count);
      }
      return [...sums.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([m, count]) => ({
          from: Math.max(m, stretch.from),
          to: Math.min(m + 999, stretch.to - 1, end),
          count,
          perDecade: count / 100,
        }));
    }
    const centuries = stretch.step === 100;
    const width = centuries ? 100 : 10;
    return (centuries ? histogram.centuries : histogram.decades)
      .filter(c => c.year >= stretch.from && c.year < stretch.to && c.count > 0)
      .map(c => ({
        from: c.year,
        to: Math.min(c.year + width - 1, end),
        count: c.count,
        perDecade: centuries ? c.count / 10 : c.count,
      }));
  });
}

export function DateBlock({
  scale,
  histogram,
  chips,
  onChipsChange,
}: {
  scale: Stretch[];
  histogram: DateHistogram;
  chips: Chip[];
  onChipsChange: (chips: Chip[]) => void;
}) {
  const t = useTranslations('DateBlock') as unknown as T;
  const format = useFormatter();
  const first = scale[0].from;
  const last = scale[scale.length - 1].to;

  const index = chips.findIndex(isOurs);
  const chip = index === -1 ? undefined : (chips[index] as DateChip);
  const [years, setYears] = useState({
    from: chip?.from ?? first,
    to: chip?.to ?? last,
  });
  const [texts, setTexts] = useState({
    from: formatYear(chip?.from ?? first, t),
    to: formatYear(chip?.to ?? last, t),
  });
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    setYears({from: chip?.from ?? first, to: chip?.to ?? last});
    setTexts({
      from: formatYear(chip?.from ?? first, t),
      to: formatYear(chip?.to ?? last, t),
    });
    // The chip decides; t and the ends do not change between renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chip?.from, chip?.to]);

  function commit(from: number, to: number) {
    const open = {
      from: from <= first ? undefined : from,
      to: to >= last ? undefined : to,
    };
    if (open.from === chip?.from && open.to === chip?.to) return;
    if (open.from === undefined && open.to === undefined) {
      if (chip) onChipsChange(chips.filter((_, i) => i !== index));
      return;
    }
    if (chip) {
      const {around, ...rest} = chip;
      void around;
      const edited: DateChip = {...rest, ...open};
      if (open.from === undefined) delete edited.from;
      if (open.to === undefined) delete edited.to;
      onChipsChange(chips.map((c, i) => (i === index ? edited : c)));
      return;
    }
    const added: DateChip = {
      kind: 'date',
      ...(open.from === undefined ? {} : {from: open.from}),
      ...(open.to === undefined ? {} : {to: open.to}),
      within: 'partly',
      openDates: true,
      uncertainDates: true,
      join: 'and',
      negated: false,
    } as DateChip;
    onChipsChange([...chips, added]);
  }

  function slide(side: 'from' | 'to', value: number) {
    const year = yearAtPosition(scale, value / track);
    const next =
      side === 'from'
        ? {from: Math.min(year, years.to), to: years.to}
        : {from: years.from, to: Math.max(year, years.from)};
    setYears(next);
    setTexts({from: formatYear(next.from, t), to: formatYear(next.to, t)});
    setError(undefined);
  }

  // The arrow keys move one step of the stretch the handle is in.
  function onKey(side: 'from' | 'to', e: KeyboardEvent<HTMLInputElement>) {
    const direction =
      e.key === 'ArrowRight' || e.key === 'ArrowUp'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
          ? -1
          : 0;
    if (direction === 0) return;
    e.preventDefault();
    const year = years[side];
    const step = stepAt(scale, direction > 0 ? year : year - 1);
    const moved = Math.min(last, Math.max(first, year + direction * step));
    const next =
      side === 'from'
        ? {from: Math.min(moved, years.to), to: years.to}
        : {from: years.from, to: Math.max(moved, years.from)};
    setYears(next);
    setTexts({from: formatYear(next.from, t), to: formatYear(next.to, t)});
    commit(next.from, next.to);
  }

  function confirmTyped() {
    const from = parseYear(texts.from);
    const to = parseYear(texts.to);
    if (from === undefined || to === undefined) {
      setError(t('invalid'));
      return;
    }
    if (from > to) {
      setError(t('order'));
      return;
    }
    setError(undefined);
    setYears({from, to});
    commit(from, to);
  }

  const bars = barsFor(scale, histogram);
  const highest = Math.max(1, ...bars.map(b => b.perDecade));
  const at = (year: number) => positionOfYear(scale, year) * 100;
  const fromAt = Math.round(positionOfYear(scale, years.from) * track);
  const toAt = Math.round(positionOfYear(scale, years.to) * track);
  // Axis labels, by priority: where the scale changes step, then its start,
  // then the centuries of the stretch by year. A label is left out where it
  // would touch one already placed; widths are estimated at 2.2% of the
  // track per character, the narrowest the column gets.
  const labelSpan = (year: number) => {
    const width = formatYear(year, t).length * 2.2;
    const x = at(year);
    return year === first ? [x, x + width] : [x - width / 2, x + width / 2];
  };
  const candidates = [
    ...scale.slice(1).map(stretch => stretch.from),
    first,
    ...scale
      .filter(stretch => stretch.step === 1)
      .flatMap(stretch => {
        const start = Math.ceil(stretch.from / 100);
        const end = Math.floor((stretch.to - 1) / 100);
        return Array.from(
          {length: end - start + 1},
          (_, k) => (start + k) * 100
        );
      }),
  ];
  const ticks: number[] = [];
  for (const year of candidates) {
    const [left, right] = labelSpan(year);
    const fits =
      left >= 0 &&
      right <= 100 &&
      ticks.every(placed => {
        const [l, r] = labelSpan(placed);
        return right + 3 <= l || left >= r + 3;
      });
    if (fits && !ticks.includes(year)) ticks.push(year);
  }

  return (
    <FacetWrapper title={t('title')} testId="datingFilter">
      <FacetTitle />
      <div className="flex flex-col gap-2 mt-2">
        <svg
          viewBox="0 0 100 40"
          preserveAspectRatio="none"
          className="w-full h-16"
          role="img"
          aria-label={t('bars')}
        >
          {bars.map(bar => {
            const selected = bar.from >= years.from && bar.to <= years.to;
            const x0 = at(bar.from);
            const x1 = at(bar.to + 1);
            const height = Math.max(1, Math.sqrt(bar.perDecade / highest) * 38);
            return (
              <rect
                key={bar.from}
                data-testid="date-bar"
                data-selected={selected}
                data-per-decade={String(Math.round(bar.perDecade * 10) / 10)}
                aria-label={`${formatYear(bar.from, t)}–${formatYear(
                  bar.to,
                  t
                )}: ${format.number(bar.count)}`}
                x={x0 + 0.05}
                width={Math.max(0.15, x1 - x0 - 0.1)}
                y={40 - height}
                height={height}
                className={selected ? 'fill-accent-600' : 'fill-ink-300'}
              >
                <title>{`${formatYear(bar.from, t)}–${formatYear(
                  bar.to,
                  t
                )}: ${format.number(bar.count)}`}</title>
              </rect>
            );
          })}
        </svg>
        <div className="relative h-6">
          <div className="absolute inset-x-0 top-[11px] h-0.5 rounded bg-ink-300" />
          <div
            className="absolute top-[11px] h-0.5 rounded bg-accent-600"
            style={{left: `${fromAt / 10}%`, width: `${(toAt - fromAt) / 10}%`}}
          />
          {(['from', 'to'] as const).map(side => (
            <input
              key={side}
              type="range"
              min={0}
              max={track}
              step={1}
              value={side === 'from' ? fromAt : toAt}
              aria-label={t(side === 'from' ? 'sliderFrom' : 'sliderTo')}
              aria-valuetext={formatYear(years[side], t)}
              onChange={e => slide(side, Number(e.target.value))}
              onPointerUp={() => commit(years.from, years.to)}
              onKeyDown={e => onKey(side, e)}
              className="date-handle"
            />
          ))}
        </div>
        <div className="relative h-4 text-xs text-ink-600" aria-hidden="true">
          {ticks.map(y => (
            <span
              key={y}
              className={`absolute whitespace-nowrap ${
                y === first ? '' : '-translate-x-1/2'
              }`}
              style={{left: `${at(y)}%`}}
            >
              {formatYear(y, t)}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {(['from', 'to'] as const).map(side => (
            <label key={side} className="flex items-center gap-2">
              {t(side)}
              <input
                type="text"
                inputMode="text"
                value={texts[side]}
                onChange={e => {
                  setTexts({...texts, [side]: e.target.value});
                  setError(undefined);
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    confirmTyped();
                  }
                }}
                onBlur={() => {
                  if (texts[side] !== formatYear(years[side], t))
                    confirmTyped();
                }}
                className="w-24 rounded-md border-ink-300 px-2 py-1 text-sm text-ink-800 focus:border-sky-700 focus:ring-sky-700"
              />
            </label>
          ))}
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-800">
            {error}
          </p>
        )}
        <p className="text-sm text-ink-600">
          {t('undated', {count: histogram.undated})}
        </p>
      </div>
    </FacetWrapper>
  );
}
