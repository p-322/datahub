// Between the page address, the facet column and the chips of the search
// field (decided by the owner on 2026-12-08): the chips are the search, coded
// in ?q=; ticking a facet adds a chip; an address from before the chips keeps
// finding what it found.
import {
  Chip,
  ChipFacet,
  ChipTerm,
  chipFacets,
  chipsFromLegacy,
  chipsFromParam,
  chipsToParam,
} from '@p-322/api/src/search-chips/chips';
import type {SelectedFilters} from '@p-322/list-store';

export type SearchParams = {[name: string]: string | string[] | undefined};

const asList = (value: string | string[] | undefined) =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

const asYear = (value: string | string[] | undefined) => {
  const first = asList(value)[0];
  return first === undefined || first === '' ? undefined : Number(first);
};

const hasTerm = (chips: Chip[], facet: ChipFacet, id: string) =>
  chips.some(c => c.kind === 'term' && c.facet === facet && c.id === id);

// The chips a results page searches with: those in ?q=, then those an
// address from before the chips holds (?query=, one parameter per facet,
// dateCreatedStart and dateCreatedEnd). A value the chips already hold is
// not added twice: the address repeats the chips' ticked values so the facet
// column can show them.
export function chipsFromSearchParams(searchParams: SearchParams): Chip[] {
  let chips: Chip[] = [];
  const q = asList(searchParams.q)[0];
  if (q) {
    try {
      chips = chipsFromParam(q);
    } catch {
      chips = [];
    }
  }

  const filters: Partial<Record<ChipFacet, string[]>> = {};
  for (const facet of chipFacets) {
    const values = asList(searchParams[facet]).filter(
      id => id !== '' && !hasTerm(chips, facet, id)
    );
    if (values.length > 0) filters[facet] = values;
  }
  const start = asYear(searchParams.dateCreatedStart);
  const end = asYear(searchParams.dateCreatedEnd);
  const sameDate = chips.some(
    c => c.kind === 'date' && c.from === start && c.to === end
  );
  const query = asList(searchParams.query)[0];

  return [
    ...chips,
    ...chipsFromLegacy({
      query:
        query && !chips.some(c => c.kind === 'text' && c.text === query)
          ? query
          : undefined,
      filters: {
        ...filters,
        ...(sameDate ? {} : {dateCreatedStart: start, dateCreatedEnd: end}),
      },
    }),
  ];
}

// The values each facet shows ticked: the term chips that are not "is not".
export function facetSelection(
  chips: Chip[]
): Partial<Record<ChipFacet, string[]>> {
  const selection: Partial<Record<ChipFacet, string[]>> = {};
  for (const chip of chips) {
    if (chip.kind === 'term' && !chip.negated) {
      selection[chip.facet] = [...(selection[chip.facet] ?? []), chip.id];
    }
  }
  return selection;
}

// Ticking a value in the facet column adds its chip at the end; unticking
// removes it.
export function toggleFacetValue(
  chips: Chip[],
  facet: ChipFacet,
  term: ChipTerm
): Chip[] {
  if (hasTerm(chips, facet, term.id)) {
    return chips.filter(
      c => !(c.kind === 'term' && c.facet === facet && c.id === term.id)
    );
  }
  return [
    ...chips,
    {kind: 'term', facet, ...term, excluded: [], join: 'and', negated: false},
  ];
}

const leafOf = (id: string) => id.split('|').pop() ?? id;

// The search state's filters that follow from the chips: ?q= itself, and per
// facet the ticked values, so the facet column shows the chips.
export function filtersFromChips(chips: Chip[]): SelectedFilters {
  const selection = facetSelection(chips);
  const filters: SelectedFilters = {
    q: chips.length > 0 ? chipsToParam(chips) : undefined,
  };
  for (const facet of chipFacets) filters[facet] = selection[facet] ?? [];
  return filters;
}

// What a change to the search state does: a change to ?q= sets the chips; a
// change to a facet ticks or unticks values, as chips. The facets then show
// what the chips hold.
export function chipsFilterTransform(
  selectedFilters: SelectedFilters,
  key: string,
  value: SelectedFilters[string]
): SelectedFilters {
  const current = (() => {
    const q = selectedFilters.q;
    if (typeof q !== 'string' || q === '') return [];
    try {
      return chipsFromParam(q);
    } catch {
      return [];
    }
  })();

  let chips = current;
  if (key === 'q') {
    chips =
      typeof value === 'string' && value !== '' ? chipsFromParam(value) : [];
  } else if ((chipFacets as string[]).includes(key)) {
    const facet = key as ChipFacet;
    const before = new Set(facetSelection(current)[facet] ?? []);
    const after = new Set(
      (Array.isArray(value) ? value : value === undefined ? [] : [value]).map(
        String
      )
    );
    for (const id of after) {
      if (!before.has(id))
        chips = toggleFacetValue(chips, facet, {id, name: leafOf(id)});
    }
    for (const id of before) {
      if (!after.has(id))
        chips = toggleFacetValue(chips, facet, {id, name: leafOf(id)});
    }
  } else {
    return {...selectedFilters, [key]: value};
  }
  return {...selectedFilters, ...filtersFromChips(chips)};
}
