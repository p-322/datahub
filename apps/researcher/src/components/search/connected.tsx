'use client';

// The search field and the chip row on the results page, connected to the
// search state: the chips live in ?q=, and every change goes through it.
import {
  Chip,
  ChipFacet,
  ChipTerm,
  TermChip,
  chipsFromParam,
  chipsToParam,
} from '@p-322/api/src/search-chips/chips';
import {ListProvider, ListProviderProps, useListStore} from '@p-322/list-store';
import {useLocale} from 'next-intl';
import {ReactNode, useCallback, useMemo} from 'react';
import {useRouter} from '@/navigation';
import {defaultImageFetchMode} from '@p-322/list-store';
import {chipsFilterTransform} from '@/lib/search-chips';
import {findTerms, suggest} from '@/lib/search-chips-actions';
import {SearchBox} from './search-box';
import {ChipRow} from './chip-row';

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
export function StartingSearchBox({help}: {help?: ReactNode}) {
  const router = useRouter();
  const imageFetchMode = useListStore(s => s.imageFetchMode);
  const locale = useLocale() as 'en' | 'nl';
  const suggestHere = useCallback(
    (typed: string) => suggest(typed, locale),
    [locale]
  );
  const findHere = useCallback(
    (facet: ChipFacet, text: string) => findTerms(facet, text, locale),
    [locale]
  );
  const start = useCallback(
    (chips: Chip[]) => {
      if (chips.length === 0) return;
      const params = new URLSearchParams({q: chipsToParam(chips)});
      if (imageFetchMode !== defaultImageFetchMode) {
        params.set('imageFetchMode', String(imageFetchMode));
      }
      router.replace(`/objects?${params}`);
    },
    [imageFetchMode, router]
  );
  return (
    <SearchBox
      chips={[]}
      onChipsChange={start}
      suggest={suggestHere}
      findTerms={findHere}
      help={help}
    />
  );
}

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
    (chip: TermChip): {term: ChipTerm; count: number}[] => {
      const depth = chip.id.split('|').length + 1;
      return (facetBuckets[chip.facet] ?? [])
        .filter(
          b =>
            b.id.startsWith(`${chip.id}|`) && b.id.split('|').length === depth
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
