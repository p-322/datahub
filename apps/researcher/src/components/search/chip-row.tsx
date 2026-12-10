'use client';

// The row "Searching for:" (decided by the owner on 2026-12-08): one chip
// per part of the search, read left to right. A chip opens to choose its
// join, "is" or "is not", the terms below it, or a date's settings; chips can
// be dragged, or moved with the buttons in an opened chip.
import {
  Chip,
  ChipFacet,
  ChipTerm,
  ChipTermEntry,
  DateChip,
  TermChip,
  moveChip,
} from '@p-322/api/src/search-chips/chips';
import {useTranslations} from 'next-intl';
import {DragEvent, useEffect, useRef, useState} from 'react';

export interface ChipRowProps {
  chips: Chip[];
  onChipsChange: (chips: Chip[]) => void;
  // The terms directly below one term of a chip, with their counts in the
  // current results.
  narrower: (
    facet: ChipFacet,
    termId: string
  ) => {term: ChipTerm; count: number}[];
}

type T = (key: string, values?: Record<string, string | number>) => string;

function termName(facet: ChipFacet, term: ChipTerm, tf: T) {
  switch (facet) {
    case 'centuries': {
      const year = Number(term.id);
      const ordinal = Math.floor(Math.abs(year) / 100) + 1;
      return tf(year < 0 ? 'centuryBeforeCommonEra' : 'century', {
        century: ordinal,
      });
    }
    case 'decades':
      return tf('decade', {decade: term.id});
    case 'datePrecision':
      return tf(`datePrecisionValue.${term.id}`);
    case 'dateOpenness':
      return tf(`dateOpennessValue.${term.id}`);
    default:
      return term.name;
  }
}

function dateLabel(chip: DateChip, t: T) {
  if (chip.around !== undefined) {
    return t('madeAround', {
      around: chip.around,
      from: chip.from ?? '',
      to: chip.to ?? '',
    });
  }
  if (chip.from !== undefined && chip.to !== undefined) {
    return t('made', {from: chip.from, to: chip.to});
  }
  if (chip.to !== undefined) return t('madeBefore', {to: chip.to});
  return t('madeFrom', {from: chip.from ?? ''});
}

const excludedNames = (excluded: ChipTerm[]) =>
  excluded.map(e => e.name).join(', ');

// A term chip in words: "Place made: Botswana, without Kalahari Desert",
// "Place made: Suriname or Indonesia", "Material: wood and silver".
export function chipLabel(chip: Chip, t: T, tf: T) {
  switch (chip.kind) {
    case 'text':
      return chip.text;
    case 'term': {
      const facet = t(`facet.${chip.facet}`);
      if (chip.terms.length === 1) {
        const [only] = chip.terms;
        const label = `${facet}: ${termName(chip.facet, only, tf)}`;
        return only.excluded.length === 0
          ? label
          : t('without', {label, excluded: excludedNames(only.excluded)});
      }
      const word = t(chip.match === 'all' ? 'matchAllWord' : 'matchAnyWord');
      const names = chip.terms.map(entry => {
        const name = termName(chip.facet, entry, tf);
        return entry.excluded.length === 0
          ? name
          : t('termWithout', {name, excluded: excludedNames(entry.excluded)});
      });
      return `${facet}: ${names.join(` ${word} `)}`;
    }
    case 'date':
      return dateLabel(chip, t);
    case 'inventoryRange':
      return t('inventoryRange', {from: chip.from, to: chip.to});
  }
}

const segment = (active: boolean) =>
  `px-3 py-1 border border-ink-800 font-semibold disabled:opacity-40 ${
    active ? 'bg-ink-800 text-white' : 'bg-white text-ink-800'
  }`;

function YearBox({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number | undefined;
  onCommit: (year: number | undefined) => void;
}) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  useEffect(() => setText(value === undefined ? '' : String(value)), [value]);
  const id = `year-${label}`;
  return (
    <>
      <label htmlFor={id} className="text-neutral-600">
        {label}
      </label>
      <input
        id={id}
        inputMode="numeric"
        className="w-20 px-2 py-1 border border-neutral-400 rounded"
        value={text}
        onChange={e => setText(e.target.value)}
        onBlur={() => {
          const year = text.trim() === '' ? undefined : Number(text);
          if (year === undefined || Number.isInteger(year)) onCommit(year);
        }}
      />
    </>
  );
}

export function ChipRow({chips, onChipsChange, narrower}: ChipRowProps) {
  const t = useTranslations('SearchChips') as unknown as T;
  const tf = useTranslations('Filters') as unknown as T;
  const [open, setOpen] = useState<number | undefined>();
  const [dragged, setDragged] = useState<number | undefined>();
  const opened = useRef<HTMLDivElement>(null);

  // An opened chip closes on a click anywhere outside it, or on Escape
  // (reported by the owner on 2026-12-10).
  useEffect(() => {
    if (open === undefined) return;
    const onMouseDown = (e: MouseEvent) => {
      if (!opened.current?.contains(e.target as Node)) setOpen(undefined);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(undefined);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (chips.length === 0) return null;

  const replace = (index: number, chip: Chip) =>
    onChipsChange(chips.map((c, i) => (i === index ? chip : c)));

  function panel(chip: Chip, index: number) {
    const first = index === 0;
    return (
      <div className="absolute z-20 mt-2 left-0 w-80 bg-white border border-neutral-300 rounded shadow-lg p-4 flex flex-col gap-3 text-sm">
        {chip.kind === 'term' && (
          <TermPanel
            chip={chip}
            narrower={narrower}
            onChange={c => replace(index, c)}
          />
        )}
        {chip.kind === 'date' && (
          <DatePanel chip={chip} onChange={c => replace(index, c)} />
        )}
        <div className="flex flex-col gap-1">
          <span className="text-neutral-600">{t('joinLabel')}</span>
          <div className="flex">
            {(['and', 'or'] as const).map(join => (
              <button
                key={join}
                type="button"
                disabled={first}
                className={segment(!first && chip.join === join)}
                onClick={() => replace(index, {...chip, join})}
              >
                {join.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <div className="flex">
          <button
            type="button"
            className={segment(!chip.negated)}
            onClick={() => replace(index, {...chip, negated: false})}
          >
            {chip.kind === 'text' ? t('textIs') : t('is')}
          </button>
          <button
            type="button"
            className={segment(chip.negated)}
            onClick={() => replace(index, {...chip, negated: true})}
          >
            {t('isNot')}
          </button>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            disabled={first}
            className="underline disabled:opacity-40"
            onClick={() => onChipsChange(moveChip(chips, index, index - 1))}
          >
            {t('moveLeft')}
          </button>
          <button
            type="button"
            disabled={index === chips.length - 1}
            className="underline disabled:opacity-40"
            onClick={() => onChipsChange(moveChip(chips, index, index + 1))}
          >
            {t('moveRight')}
          </button>
        </div>
        <button
          type="button"
          className="self-start underline text-red-800"
          onClick={() => {
            setOpen(undefined);
            onChipsChange(chips.filter((_, i) => i !== index));
          }}
        >
          {t('remove')}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-row items-center gap-2 mb-6 py-6 flex-wrap">
      <span className="text-sm text-neutral-500">{t('searchingFor')}</span>
      <div className="grow flex flex-row items-center gap-2 flex-wrap">
        {chips.map((chip, index) => {
          const label = chipLabel(chip, t, tf);
          const join =
            index === 0
              ? chip.negated
                ? 'NOT'
                : ''
              : `${chip.join.toUpperCase()}${chip.negated ? ' NOT' : ''}`;
          return (
            <div
              key={index}
              ref={open === index ? opened : undefined}
              className="relative"
              draggable
              onDragStart={() => setDragged(index)}
              onDragOver={(e: DragEvent) => e.preventDefault()}
              onDrop={() => {
                if (dragged !== undefined && dragged !== index) {
                  onChipsChange(moveChip(chips, dragged, index));
                }
                setDragged(undefined);
              }}
            >
              <span
                data-testid="chip"
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-sm cursor-grab ${
                  chip.kind === 'text'
                    ? 'bg-white border border-neutral-400'
                    : 'bg-accent-100 border border-accent-300'
                } ${chip.negated ? 'border-dashed' : ''}`}
              >
                {join && <b className="text-xs">{join}</b>}{' '}
                <span className={chip.negated ? 'line-through' : ''}>
                  {label}
                </span>
                <button
                  type="button"
                  data-testid="open-chip"
                  aria-expanded={open === index}
                  aria-label={t('open', {label})}
                  className="ml-1"
                  onClick={() => setOpen(open === index ? undefined : index)}
                >
                  <svg
                    width="10"
                    height="10"
                    viewBox="0 0 10 10"
                    aria-hidden="true"
                  >
                    <path
                      d={open === index ? 'M1 7l4-4 4 4' : 'M1 3l4 4 4-4'}
                      stroke="currentColor"
                      fill="none"
                      strokeWidth="1.5"
                    />
                  </svg>
                </button>
              </span>
              {open === index && panel(chip, index)}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className="relative ml-3 inline-flex items-center rounded-md border border-gray-300 bg-white px-2 py-1 text-sm font-medium text-gray-700 hover:bg-gray-50"
        onClick={() => {
          setOpen(undefined);
          onChipsChange([]);
        }}
      >
        {tf('clearAllFilters')}
      </button>
    </div>
  );
}

function TermPanel({
  chip,
  narrower,
  onChange,
}: {
  chip: TermChip;
  narrower: ChipRowProps['narrower'];
  onChange: (chip: TermChip) => void;
}) {
  const t = useTranslations('SearchChips') as unknown as T;
  const tf = useTranslations('Filters') as unknown as T;
  const several = chip.terms.length > 1;
  const setEntry = (entry: ChipTermEntry) =>
    onChange({
      ...chip,
      terms: chip.terms.map(e => (e.id === entry.id ? entry : e)),
    });
  return (
    <div className="flex flex-col gap-3">
      {several && (
        <div className="flex flex-col gap-1">
          <span className="text-neutral-600">{t('matchLabel')}</span>
          <div className="flex">
            {(['any', 'all'] as const).map(match => (
              <button
                key={match}
                type="button"
                className={segment(chip.match === match)}
                onClick={() => onChange({...chip, match})}
              >
                {t(match === 'any' ? 'matchAny' : 'matchAll')}
              </button>
            ))}
          </div>
        </div>
      )}
      {chip.terms.map(entry => {
        const name = termName(chip.facet, entry, tf);
        return (
          <div key={entry.id} className="flex flex-col gap-2">
            {several && (
              <div className="flex items-center justify-between gap-2">
                <b>{name}</b>
                <button
                  type="button"
                  className="underline text-red-800"
                  onClick={() =>
                    onChange({
                      ...chip,
                      terms: chip.terms.filter(e => e.id !== entry.id),
                    })
                  }
                >
                  {t('removeTerm', {name})}
                </button>
              </div>
            )}
            <NarrowerList
              entry={entry}
              narrower={narrower(chip.facet, entry.id)}
              onChange={setEntry}
            />
          </div>
        );
      })}
    </div>
  );
}

function NarrowerList({
  entry,
  narrower,
  onChange,
}: {
  entry: ChipTermEntry;
  narrower: {term: ChipTerm; count: number}[];
  onChange: (entry: ChipTermEntry) => void;
}) {
  const t = useTranslations('SearchChips');
  // An excluded term has no objects in the results, so it may be missing from
  // the list: it is added, so it can be ticked again.
  const listed: {term: ChipTerm; count?: number}[] = [
    ...narrower,
    ...entry.excluded
      .filter(e => !narrower.some(n => n.term.id === e.id))
      .map(term => ({term})),
  ];
  if (listed.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <span className="text-neutral-600">{t('includes')}</span>
      {listed.map(({term, count}) => {
        const excluded = entry.excluded.some(e => e.id === term.id);
        return (
          <label key={term.id} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={!excluded}
              onChange={() =>
                onChange({
                  ...entry,
                  excluded: excluded
                    ? entry.excluded.filter(e => e.id !== term.id)
                    : [...entry.excluded, term],
                })
              }
            />
            <span
              className={`grow ${
                excluded ? 'line-through text-neutral-600' : ''
              }`}
            >
              {term.name}
            </span>
            {count !== undefined && <span>{count}</span>}
          </label>
        );
      })}
    </div>
  );
}

function DatePanel({
  chip,
  onChange,
}: {
  chip: DateChip;
  onChange: (chip: DateChip) => void;
}) {
  const t = useTranslations('SearchChips');
  const withYears = (from: number | undefined, to: number | undefined) => {
    const {around, ...rest} = chip;
    void around;
    return {...rest, from, to};
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <YearBox
          label={t('from')}
          value={chip.from}
          onCommit={from =>
            from !== chip.from && onChange(withYears(from, chip.to))
          }
        />
        <YearBox
          label={t('to')}
          value={chip.to}
          onCommit={to => to !== chip.to && onChange(withYears(chip.from, to))}
        />
      </div>
      <fieldset className="flex flex-col gap-1">
        <legend className="text-neutral-600">{t('within')}</legend>
        {(['partly', 'entirely'] as const).map(within => (
          <label key={within} className="flex items-center gap-2">
            <input
              type="radio"
              checked={chip.within === within}
              onChange={() => onChange({...chip, within})}
            />
            {t(within === 'partly' ? 'partlyWithin' : 'entirelyWithin')}
          </label>
        ))}
      </fieldset>
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={chip.openDates}
          onChange={() => onChange({...chip, openDates: !chip.openDates})}
        />
        {t('openDates')}
      </label>
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={chip.uncertainDates}
          onChange={() =>
            onChange({...chip, uncertainDates: !chip.uncertainDates})
          }
        />
        {t('uncertainDates')}
      </label>
    </div>
  );
}
