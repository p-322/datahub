'use client';

// The time-and-place card in band 3 (spec of 2026-12-14; canvas screens 13
// and 14): a map of where the objects of the search were made, the museums
// that hold them, and a slider through the period that drives both, with
// play and pause and a toggle between one step and everything up to it.
// The slider steps through the parts the server divided the period into,
// by the search's own objects, with a caption per part and a mark where
// the step changes (owner, 2026-12-14).
import {useEffect, useMemo, useRef, useState} from 'react';
import {useFormatter, useTranslations} from 'next-intl';
import type {Chip, TermChip} from '@p-322/api/src/search-chips/chips';
import type {Part} from '@/lib/overview/divisions';
import {formatYear} from '@/lib/chip-label';
import {
  StepBucket,
  accumulate,
  nearestStep,
  stepDuration,
  stepTrack,
  timeSteps,
} from '@/lib/overview/steps';
import {museumRows} from '@/lib/overview/museums';
import {PlaceTimeMap} from './place-time-map';

export interface PlaceTimeData {
  available: true;
  level: string | null;
  trail: {path: string; name: string}[];
  total: number;
  located: number;
  notOnMap: number;
  // With a place chosen: how many objects were also made outside it.
  elsewhere?: {count: number; name: string} | null;
  places: {
    path: string;
    name: string;
    point: [number, number];
    hasChildren: boolean;
  }[];
  decades: StepBucket[];
  centuries: StepBucket[];
  years?: StepBucket[];
  millennia?: StepBucket[];
  // The search's objects whose year (start, or else end: owner,
  // 2026-12-16) is off the period, or who have none: in the search, not on
  // the timeline (owner, 2026-12-15).
  outsidePeriod?: {before: number; after: number; noYear: number};
  period: {from: number; to: number};
  parts: Part[];
}

const buttonClass =
  'inline-flex items-center justify-center h-9 w-9 shrink-0 rounded-md border border-neutral-300 bg-white text-ink-800 hover:bg-neutral-50 max-sm:h-11 max-sm:w-11';

const isLocationChip = (c: Chip): c is TermChip =>
  c.kind === 'term' && c.facet === 'locations' && !c.negated;
const term = (id: string, name: string) => ({id, name, excluded: []});
const newChip = (
  facet: TermChip['facet'],
  id: string,
  name: string
): TermChip => ({
  kind: 'term',
  facet,
  terms: [term(id, name)],
  match: 'any',
  join: 'and',
  negated: false,
});

// The location chip set to one place, or taken away.
function withPlace(chips: Chip[], place?: {path: string; name: string}) {
  const index = chips.findIndex(isLocationChip);
  if (!place) return chips.filter(c => !isLocationChip(c));
  if (index === -1)
    return [...chips, newChip('locations', place.path, place.name)];
  return chips.map((c, i) =>
    i === index
      ? {...(c as TermChip), terms: [term(place.path, place.name)]}
      : c
  );
}

function withMuseum(chips: Chip[], name: string) {
  const index = chips.findIndex(
    c => c.kind === 'term' && c.facet === 'publishers' && !c.negated
  );
  if (index === -1) return [...chips, newChip('publishers', name, name)];
  const chip = chips[index] as TermChip;
  if (chip.terms.some(t => t.id === name)) return chips;
  return chips.map((c, i) =>
    i === index ? {...chip, terms: [...chip.terms, term(name, name)]} : c
  );
}

function usePeriod(data: PlaceTimeData) {
  return useMemo(() => {
    const steps = timeSteps({
      parts: data.parts,
      decades: data.decades,
      centuries: data.centuries,
      years: data.years ?? [],
      millennia: data.millennia ?? [],
    });
    return {
      period: data.period,
      steps,
      track: stepTrack(steps, data.parts),
    };
  }, [data]);
}

export function PlaceTimeCard({
  data,
  chips,
  onChipsChange,
  autoPlay = false,
}: {
  data: PlaceTimeData;
  chips: Chip[];
  onChipsChange: (chips: Chip[]) => void;
  autoPlay?: boolean;
}) {
  const t = useTranslations('PlaceTime');
  const tc = useTranslations('SearchChips') as unknown as Parameters<
    typeof formatYear
  >[1];
  const format = useFormatter();
  const {period, steps, track} = usePeriod(data);
  const last = Math.max(0, steps.length - 1);
  const [index, setIndexState] = useState(0);
  // The bar under the pointer, previewed under the slider (owner,
  // 2026-12-15).
  const [preview, setPreview] = useState<number | null>(null);
  const [mode, setMode] = useState<'step' | 'upTo'>('step');
  const [playing, setPlayingState] = useState(autoPlay);
  // The step and whether it plays, read by the timer and the buttons as they
  // are now, not as they were at the last render.
  const indexRef = useRef(0);
  const playingRef = useRef(autoPlay);
  const setIndex = (i: number) => {
    indexRef.current = i;
    setIndexState(i);
  };
  const setPlaying = (on: boolean) => {
    playingRef.current = on;
    setPlayingState(on);
  };

  useEffect(() => {
    if (indexRef.current > last) setIndex(last);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last]);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      if (!playingRef.current) return;
      if (indexRef.current >= last) {
        setPlaying(false);
        return;
      }
      setIndex(indexRef.current + 1);
      if (indexRef.current >= last) setPlaying(false);
    }, stepDuration(steps.length));
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, last, steps.length]);

  const year = (y: number) => formatYear(y, tc);
  const span = (from: number, to: number) =>
    from === to ? year(from) : `${year(from)}–${year(to)}`;
  const shown = accumulate(steps, index, mode);
  const whole = accumulate(steps, last, 'upTo');

  // One scale for the whole period, for circles and bars alike.
  const placeMax =
    mode === 'upTo'
      ? Math.max(1, ...Object.values(whole.places))
      : Math.max(1, ...steps.flatMap(s => Object.values(s.places)));
  const rows = museumRows(whole.museums, shown.museums);
  const rowMax =
    mode === 'upTo'
      ? Math.max(
          1,
          ...museumRows(whole.museums, whole.museums).map(r => r.count)
        )
      : Math.max(
          1,
          ...steps.flatMap(s =>
            museumRows(whole.museums, s.museums).map(r => r.count)
          )
        );

  // With "this period only", the counts one and two steps back, drawn
  // fading under each circle (owner, 2026-12-14).
  const passed =
    mode === 'step' ? [steps[index - 1], steps[index - 2]].filter(Boolean) : [];
  const places = data.places.map(p => ({
    ...p,
    count: shown.places[p.path] ?? 0,
    trail: passed.map(s => s.places[p.path] ?? 0),
  }));

  // The bars over the slider: each step's objects per year, the busiest step
  // 40 px high, on a square-root scale (canvas screens 15 and 16).
  const perYear = steps.map(s => s.count / (s.to - s.from + 1));
  const barMax = Math.max(1e-9, ...perYear);
  const barState = (i: number) =>
    i === index
      ? 'current'
      : mode === 'upTo' && i < index
        ? 'counted'
        : mode === 'step' && i === index - 1
          ? 'trail-1'
          : mode === 'step' && i === index - 2
            ? 'trail-2'
            : 'ahead';
  // Green for the current step only; the rest in the blue-greys (owner,
  // 2026-12-15).
  const barClass = {
    current: 'bg-accent-600',
    counted: 'bg-ink-400',
    'trail-1': 'bg-ink-500',
    'trail-2': 'bg-ink-400',
    ahead: 'bg-ink-300',
  };
  const onMap = places.reduce((sum, p) => sum + p.count, 0);
  const inPeriod = steps.reduce((sum, s) => sum + s.count, 0);
  const offTimeline = data.outsidePeriod
    ? data.outsidePeriod.before +
      data.outsidePeriod.after +
      data.outsidePeriod.noYear
    : 0;
  const current = steps[index];
  const stepLabel = current
    ? mode === 'step'
      ? span(current.from, current.to)
      : span(steps[0].from, current.to)
    : '';
  const previewed = preview === null ? undefined : steps[preview];
  const labelled = previewed
    ? {
        preview: true,
        at: track.positions[preview!] ?? 0,
        text: span(previewed.from, previewed.to),
      }
    : {preview: false, at: track.positions[index] ?? 0, text: stepLabel};
  const n = (x: number) => format.number(x);

  // Every circle with objects in this step narrows the location chip to its
  // place, whether or not places lie below it (owner, 2026-12-15).
  const pick = (path: string) => {
    const place = places.find(p => p.path === path);
    if (!place || place.count <= 0) return;
    onChipsChange(withPlace(chips, place));
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-xs font-semibold text-neutral-700">
          {t('title')}
        </span>
        <nav
          aria-label={t('trail')}
          className="ml-auto text-xs text-neutral-600"
        >
          {data.level === null ? (
            <span>{t('world')}</span>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onChipsChange(withPlace(chips))}
                className="text-sky-800 underline"
              >
                {t('world')}
              </button>
              {data.trail.map((step, i) =>
                i < data.trail.length - 1 ? (
                  <span key={step.path}>
                    {' › '}
                    <button
                      type="button"
                      onClick={() => onChipsChange(withPlace(chips, step))}
                      className="text-sky-800 underline"
                    >
                      {step.name}
                    </button>
                  </span>
                ) : (
                  <span key={step.path}>
                    {' › '}
                    <span aria-current="location">{step.name}</span>
                  </span>
                )
              )}
            </>
          )}
        </nav>
      </div>

      <div className="flex flex-col gap-4 md:flex-row md:items-start">
        <div className="md:w-[62%] md:shrink-0">
          {data.places.length === 0 ? (
            <p className="text-sm text-ink-800">
              {t('nothingToPlace', {total: data.total})}
            </p>
          ) : (
            <PlaceTimeMap
              places={places}
              max={placeMax}
              onPick={pick}
              zoomed={data.level !== null}
              label={t('mapLabel', {
                count: onMap,
                places: places.length,
                period: stepLabel,
              })}
              describe={p => t('place', {name: p.name, count: p.count})}
            />
          )}
        </div>
        <div className="flex min-w-0 grow flex-col gap-2.5">
          <span className="text-xs font-semibold text-neutral-700">
            {t('museums')}
          </span>
          {rows.map(row => (
            <div
              key={row.name ?? '…'}
              data-museum
              data-testid="museum"
              className="flex flex-col gap-1"
            >
              <div className="flex justify-between gap-2 text-xs text-ink-700">
                {row.others ? (
                  <span>{t('otherMuseums')}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onChipsChange(withMuseum(chips, row.name!))}
                    className="text-left hover:underline"
                  >
                    {row.name}
                  </button>
                )}
                <span className="text-neutral-600">{n(row.count)}</span>
              </div>
              <span
                className="block h-1.5 rounded-sm bg-neutral-200"
                aria-hidden="true"
              >
                <span
                  data-testid="museum-bar"
                  className="block h-1.5 rounded-sm bg-accent-600 motion-safe:transition-[width] motion-safe:duration-300"
                  style={{width: `${(row.count / rowMax) * 100}%`}}
                />
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* The play button level with the track, under the 40 px of bars. */}
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          aria-label={playing ? t('pause') : t('play')}
          onClick={() => {
            if (playingRef.current) return setPlaying(false);
            if (indexRef.current >= last) setIndex(0);
            setPlaying(true);
          }}
          className={`${buttonClass} mt-[34px] max-sm:mt-[30px]`}
        >
          {playing ? (
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <rect x="6" y="5" width="4" height="14" />
              <rect x="14" y="5" width="4" height="14" />
            </svg>
          ) : (
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M7 5v14l12-7z" />
            </svg>
          )}
        </button>
        <div className="relative grow">
          <div className="relative mx-[9px] h-10" aria-hidden="true">
            {steps.map((step, i) => {
              const state = barState(i);
              // Square-root heights, as the circles' areas: a few spikes
              // no longer flatten the rest (owner, 2026-12-14). A step with
              // objects at least 2 px, the current one at least 4.
              const scaled = 40 * Math.sqrt(perYear[i] / barMax);
              const floor = state === 'current' ? 4 : perYear[i] > 0 ? 2 : 0;
              const height = Math.max(floor, Math.round(scaled * 10) / 10);
              const slot = track.slots[i];
              // The whole slot, 40 px high, is the target, however low the
              // bar; pointing previews its period, a click moves there.
              return (
                <span
                  key={step.from}
                  className="absolute inset-y-0 cursor-pointer"
                  style={{
                    left: `${(slot.start * 100).toFixed(3)}%`,
                    width: `${((slot.end - slot.start) * 100).toFixed(3)}%`,
                  }}
                  onMouseEnter={() => setPreview(i)}
                  onMouseLeave={() => setPreview(p => (p === i ? null : p))}
                  onClick={() => {
                    setPlaying(false);
                    setIndex(i);
                    setPreview(null);
                  }}
                >
                  <span
                    data-testid="step-bar"
                    data-state={state}
                    className={`absolute inset-x-[0.5px] bottom-0 ${barClass[state]} motion-safe:transition-[opacity,background-color] motion-safe:duration-300`}
                    style={{height: `${height}px`}}
                  />
                </span>
              );
            })}
          </div>
          <input
            type="range"
            min={0}
            max={1000}
            step={1}
            value={Math.round((track.positions[index] ?? 0) * 1000)}
            aria-label={t('period')}
            aria-valuetext={stepLabel}
            onChange={e => {
              setPlaying(false);
              setIndex(
                nearestStep(track.positions, Number(e.target.value) / 1000)
              );
            }}
            onKeyDown={e => {
              const to =
                e.key === 'ArrowRight' || e.key === 'ArrowUp'
                  ? Math.min(last, indexRef.current + 1)
                  : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
                    ? Math.max(0, indexRef.current - 1)
                    : e.key === 'Home'
                      ? 0
                      : e.key === 'End'
                        ? last
                        : undefined;
              if (to === undefined) return;
              e.preventDefault();
              setPlaying(false);
              setIndex(to);
            }}
            className="step-handle block w-full"
          />
          {/* The step travels under the handle (canvas screen 15); at the
              ends it aligns to the edge. */}
          <div className="relative mx-[9px] h-5" aria-hidden="true">
            <span
              data-testid="step-label"
              data-preview={labelled.preview}
              className={`absolute top-0 whitespace-nowrap text-sm font-semibold leading-5 ${
                labelled.preview ? 'text-ink-500' : 'text-ink-800'
              }`}
              style={{
                left: `${(labelled.at * 100).toFixed(2)}%`,
                transform: `translateX(${
                  labelled.at > 0.92
                    ? '-100%'
                    : labelled.at < 0.08
                      ? '0%'
                      : '-50%'
                })`,
              }}
            >
              {labelled.text}
            </span>
          </div>
          {/* The parts of the track: the year where the step changes,
              with a mark, and under it the part's caption, cut to the
              part's width. The handle's centre runs 9px in from either
              end, so the rows do too. */}
          <div
            className="relative mx-[9px] h-8 text-[11px] leading-4 text-neutral-500"
            aria-hidden="true"
          >
            {track.parts.map((part, i) => {
              const left = `${(part.start * 100).toFixed(2)}%`;
              const nextFrom = track.parts[i + 1]?.from;
              const here =
                current !== undefined &&
                current.from >= part.from &&
                (nextFrom === undefined || current.from < nextFrom);
              const width = `${((part.end - part.start) * 100).toFixed(2)}%`;
              return (
                <span key={part.from}>
                  {i > 0 && (
                    <span
                      data-testid="step-change"
                      className="absolute top-0 h-8 whitespace-nowrap border-l border-ink-300 pl-1 font-medium text-ink-700"
                      style={{left}}
                    >
                      {year(part.from)}
                    </span>
                  )}
                  <span
                    data-testid="part-caption"
                    data-current={here}
                    className={`absolute top-4 truncate pl-1 ${
                      here ? 'font-semibold text-ink-800' : ''
                    }`}
                    style={{left, width}}
                  >
                    {t(
                      part.step === 1
                        ? 'perYear'
                        : part.step === 10
                          ? 'perDecade'
                          : part.step === 100
                            ? 'perCentury'
                            : 'perMillennium'
                    )}
                  </span>
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <span
          role="group"
          className="inline-flex overflow-hidden rounded-md border border-neutral-300 max-sm:w-full"
        >
          {(['step', 'upTo'] as const).map(m => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={`h-7 px-2.5 text-xs font-medium max-sm:h-9 max-sm:flex-1 ${
                m === 'upTo' ? 'border-l border-neutral-300' : ''
              } ${
                mode === m
                  ? 'bg-ink-800 text-white'
                  : 'bg-white text-ink-800 hover:bg-neutral-50'
              }`}
            >
              {m === 'step' ? t('stepOnly') : t('upTo')}
            </button>
          ))}
        </span>
        <span className="ml-auto text-xs text-neutral-600">
          {t('onMap', {count: onMap, period: stepLabel})}
        </span>
      </div>

      <div className="flex flex-col gap-0.5 border-t border-neutral-200 pt-2 text-xs leading-relaxed">
        <p className="text-ink-700">
          {t.rich('inPeriod', {
            inPeriod,
            total: data.total,
            period: span(period.from, period.to),
            b: chunks => <b className="font-semibold">{chunks}</b>,
          })}
        </p>
        {offTimeline > 0 && (
          <p className="text-neutral-600">
            {t('offTimeline', {
              count: offTimeline,
              reasons: [
                ['begunEarlier', data.outsidePeriod!.before],
                ['begunLater', data.outsidePeriod!.after],
                ['noYear', data.outsidePeriod!.noYear],
              ]
                .filter(([, n]) => (n as number) > 0)
                .map(([key, n]) =>
                  t(key as 'begunEarlier', {count: n as number})
                )
                .join(', '),
            })}
          </p>
        )}
        {data.places.length > 0 && (
          <p className="text-neutral-600">
            {t('notOnMap', {count: data.notOnMap})}
          </p>
        )}
        {data.elsewhere && data.elsewhere.count > 0 && (
          <p className="text-neutral-600">
            {t('elsewhere', {
              count: data.elsewhere.count,
              place: data.elsewhere.name,
            })}
          </p>
        )}
      </div>
    </div>
  );
}

// The card while band 3 is folded (decided by the owner on 2026-12-14): a
// small map of the search's circles, the title, the period and its count,
// and a play button; any of them opens the band, play also starts playing.
export function FoldedPlaceTime({
  data,
  onOpen,
  onPlay,
}: {
  data: PlaceTimeData;
  onOpen: () => void;
  onPlay: () => void;
}) {
  const t = useTranslations('PlaceTime');
  const tc = useTranslations('SearchChips') as unknown as Parameters<
    typeof formatYear
  >[1];
  const {period, steps} = usePeriod(data);
  const whole = accumulate(steps, Math.max(0, steps.length - 1), 'upTo');
  const places = data.places.map(p => ({
    ...p,
    count: whole.places[p.path] ?? 0,
  }));
  const onMap = places.reduce((sum, p) => sum + p.count, 0);
  const periodText = `${formatYear(period.from, tc)}–${formatYear(
    period.to,
    tc
  )}`;

  return (
    <div className="flex items-center gap-3.5">
      <button
        type="button"
        aria-label={t('open')}
        onClick={onOpen}
        className="flex min-w-0 items-center gap-3.5 text-left"
      >
        <span className="block w-[132px] shrink-0 overflow-hidden rounded border border-ink-200 bg-white">
          <PlaceTimeMap
            places={places}
            max={Math.max(1, ...places.map(p => p.count))}
            onPick={onOpen}
            label=""
            size="mini"
          />
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-sm font-semibold text-ink-800">
            {t('title')}
          </span>
          <span className="text-xs text-neutral-600">
            {t('folded', {period: periodText, count: onMap})}
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-label={t('openAndPlay')}
        onClick={onPlay}
        className={`ml-auto ${buttonClass}`}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M7 5v14l12-7z" />
        </svg>
      </button>
    </div>
  );
}
