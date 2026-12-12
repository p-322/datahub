'use client';

// The date block in the facet column (spec of 2026-12-12, "Search by
// date"): a histogram of the search without its date chip, a slider with
// two handles on the collection's scale, and two year fields. It sets the
// search's date chip, as typing 1850..1900 in the search field does; every
// option of a date stays in the chip.
import type {Chip, DateChip} from '@p-322/api/src/search-chips/chips';
import {useFormatter, useTranslations} from 'next-intl';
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
  const ticks = [1000, 1500, 1800, 1900, 2000].filter(
    y => y > first + 1 && y < last - 15
  );

  return (
    <div className="w-full flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-ink-800">{t('title')}</h3>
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
              className={selected ? 'fill-ink-800' : 'fill-neutral-300'}
            >
              <title>{`${formatYear(bar.from, t)}–${formatYear(
                bar.to,
                t
              )}: ${format.number(bar.count)}`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="relative h-7">
        <div className="absolute inset-x-0 top-3 h-[3px] rounded bg-neutral-300" />
        <div
          className="absolute top-3 h-[3px] rounded bg-ink-800"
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
            className="absolute inset-x-0 top-0.5 w-full h-6 appearance-none bg-transparent pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-[18px] [&::-webkit-slider-thumb]:w-[18px] [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-ink-800 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:cursor-grab [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-ink-800 [&::-moz-range-thumb]:bg-white focus-visible:outline-none focus-visible:[&::-webkit-slider-thumb]:ring-2 focus-visible:[&::-webkit-slider-thumb]:ring-sky-600"
          />
        ))}
      </div>
      <div
        className="relative h-4 text-[11px] text-neutral-600"
        aria-hidden="true"
      >
        {ticks.map(y => (
          <span
            key={y}
            className="absolute -translate-x-1/2"
            style={{left: `${at(y)}%`}}
          >
            {y}
          </span>
        ))}
      </div>
      <div className="flex items-center gap-2 text-sm">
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
                if (texts[side] !== formatYear(years[side], t)) confirmTyped();
              }}
              className="w-24 h-8 rounded border border-neutral-300 px-2 text-sm"
            />
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
      <p className="text-xs leading-relaxed text-neutral-600">
        {t('undated', {count: histogram.undated})}
      </p>
    </div>
  );
}
