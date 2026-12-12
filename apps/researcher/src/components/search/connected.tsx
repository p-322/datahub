'use client';

// The search field and the chip row on the results page, connected to the
// search state: the chips live in ?q=, and every change goes through it.
import {
  Chip,
  ChipFacet,
  ChipTerm,
  chipFacets,
  chipsFromParam,
  chipsToParam,
} from '@p-322/api/src/search-chips/chips';
import {FacetTicks, FacetTicksProvider} from '@p-322/ui/list/facet-ticks';
import {ListProvider, ListProviderProps, useListStore} from '@p-322/list-store';
import {useLocale, useTranslations} from 'next-intl';
import {ReactNode, useCallback, useMemo} from 'react';
import {chipsFilterTransform, facetTickState} from '@/lib/search-chips';
import {findTerms, suggest} from '@/lib/search-chips-actions';
import {SearchBox} from './search-box';
import {ChipRow} from './chip-row';
import {DateBlock, DateHistogram} from './date-block';
import type {Stretch} from '@/lib/date-scale';
import {chipLabel} from '@/lib/chip-label';

function useChips(): [Chip[], (chips: Chip[]) => void] {
  const q = useListStore(s => s.selectedFilters.q);
  const filterChange = useListStore(s => s.filterChange);
  const chips = useMemo(() => {
    if (typeof q !== 'string' || q === '') return [];
    try {
      return chipsFromParam(q);
    } catch {
      return [];
    }
  }, [q]);
  const change = useCallback(
    (next: Chip[]) =>
      filterChange('q', next.length > 0 ? chipsToParam(next) : undefined),
    [filterChange]
  );
  return [chips, change];
}

export function ConnectedSearchBox({help}: {help?: ReactNode}) {
  const [chips, onChipsChange] = useChips();
  const locale = useLocale() as 'en' | 'nl';
  const suggestHere = useCallback(
    (typed: string) => suggest(typed, locale),
    [locale]
  );
  const findHere = useCallback(
    (facet: ChipFacet, text: string) => findTerms(facet, text, locale),
    [locale]
  );
  return (
    <SearchBox
      chips={chips}
      onChipsChange={onChipsChange}
      suggest={suggestHere}
      findTerms={findHere}
      help={help}
    />
  );
}

// The field on the starting page, before there are results: a search goes to
// the results page with its chips.
export interface FacetBucket {
  id: string;
  count: number;
}

export function ConnectedChipRow({
  facetBuckets,
}: {
  // Each facet's values in the current results, as chains with counts.
  facetBuckets: Partial<Record<ChipFacet, FacetBucket[]>>;
}) {
  const [chips, onChipsChange] = useChips();
  const narrower = useCallback(
    (facet: ChipFacet, termId: string): {term: ChipTerm; count: number}[] => {
      const depth = termId.split('|').length + 1;
      return (facetBuckets[facet] ?? [])
        .filter(
          b => b.id.startsWith(`${termId}|`) && b.id.split('|').length === depth
        )
        .sort((a, b) => b.count - a.count)
        .map(b => ({
          term: {id: b.id, name: b.id.split('|').pop() ?? b.id},
          count: b.count,
        }));
    },
    [facetBuckets]
  );
  return (
    <ChipRow chips={chips} onChipsChange={onChipsChange} narrower={narrower} />
  );
}

// The search state of the results page, with ticking a facet adding a chip.
export function ChipsListProvider<SortBy>(
  props: Omit<ListProviderProps<SortBy>, 'filterTransform'>
) {
  return <ListProvider {...props} filterTransform={chipsFilterTransform} />;
}

// The facet column shows what the chips hold, and its "Selected filters"
// lists the chips (decided by the owner on 2026-12-09).
type T = (key: string, values?: Record<string, string | number>) => string;

const isChipFacet = (key: string): key is ChipFacet =>
  (chipFacets as string[]).includes(key);

export function ChipFacetTicks({children}: {children: ReactNode}) {
  const [chips, onChipsChange] = useChips();
  const t = useTranslations('SearchChips') as unknown as T;
  const tf = useTranslations('Filters') as unknown as T;
  const ticks = useMemo<FacetTicks>(
    () => ({
      tickState: (filterKey, id) =>
        isChipFacet(filterKey)
          ? facetTickState(chips, filterKey, id)
          : undefined,
      selected: filterKey =>
        isChipFacet(filterKey)
          ? chips.flatMap((chip, index) =>
              chip.kind === 'term' && chip.facet === filterKey
                ? [
                    {
                      key: String(index),
                      label: `${
                        chip.negated ? `${t('isNot')}: ` : ''
                      }${chipLabel(chip, t, tf)}`,
                      remove: () =>
                        onChipsChange(chips.filter((_, i) => i !== index)),
                    },
                  ]
                : []
            )
          : undefined,
      kept: filterKey =>
        isChipFacet(filterKey)
          ? chips.flatMap(chip =>
              chip.kind === 'term' && chip.facet === filterKey
                ? chip.negated
                  ? chip.terms.map(entry => entry.id)
                  : chip.terms.flatMap(entry => entry.excluded.map(e => e.id))
                : []
            )
          : [],
    }),
    [chips, onChipsChange, t, tf]
  );
  return <FacetTicksProvider value={ticks}>{children}</FacetTicksProvider>;
}

// The date block, reading and setting the chips (spec of 2026-12-12).
export function ConnectedDateBlock({
  scale,
  histogram,
}: {
  scale: Stretch[];
  histogram: DateHistogram;
}) {
  const [chips, onChipsChange] = useChips();
  return (
    <DateBlock
      scale={scale}
      histogram={histogram}
      chips={chips}
      onChipsChange={onChipsChange}
    />
  );
}
