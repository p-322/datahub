'use server';

// The search field's two lookups in the index, run on the server.
import heritageObjects from '@/lib/heritage-objects-instance';
import {
  ChipFacet,
  ChipTerm,
  Suggestion,
  toSuggestions,
  typedFacetNames,
} from '@p-322/api';

type Locale = 'en' | 'nl';

// On a list's page the suggestions count the list's objects (spec of
// 2026-12-16). The database only then: the search page needs none.
async function inList(listId?: number) {
  if (listId === undefined || !Number.isInteger(listId) || listId < 1) {
    return {};
  }
  const {objectList} = await import('@p-322/database');
  return {objectIds: await objectList.irisOfList(listId)};
}

// The facets whose terms are suggested while typing: every facet named by a
// word. The date facets hold codes and numbers, and are left out.
const suggestedFacets: ChipFacet[] = [
  'types',
  'subjects',
  'locations',
  'materials',
  'cultures',
  'placesDepicted',
  'creators',
  'publishers',
];

export async function suggest(
  typed: string,
  locale: Locale,
  listId?: number
): Promise<Suggestion[]> {
  const named = /^([A-Za-z]+):(.*)$/.exec(typed);
  const onlyFacet = named ? typedFacetNames[named[1]] : undefined;
  const letters = onlyFacet ? named![2] : typed;
  if (letters.trim() === '') return [];
  const scope = await inList(listId);
  const buckets = await heritageObjects.facetValuesStartingWith({
    facets: onlyFacet ? [onlyFacet] : suggestedFacets,
    letters,
    locale,
    ...scope,
  });
  if (onlyFacet) {
    // The terms inside a match are listed under it: fetch them for the
    // largest matches.
    const matches = [...(buckets[onlyFacet] ?? [])]
      .sort((a, b) => b.doc_count - a.doc_count)
      .slice(0, 3);
    const under = await Promise.all(
      matches.map(m =>
        heritageObjects.facetValuesUnder({
          facet: onlyFacet,
          chain: m.key,
          locale,
          ...scope,
        })
      )
    );
    const seen = new Set((buckets[onlyFacet] ?? []).map(b => b.key));
    buckets[onlyFacet] = [
      ...(buckets[onlyFacet] ?? []),
      ...under.flat().filter(b => !seen.has(b.key)),
    ];
  }
  return toSuggestions(typed, buckets);
}

export async function findTerms(
  facet: ChipFacet,
  text: string,
  locale: Locale,
  listId?: number
): Promise<ChipTerm[]> {
  const buckets = await heritageObjects.facetValuesStartingWith({
    facets: [facet],
    letters: text,
    locale,
    size: 50,
    ...(await inList(listId)),
  });
  return (buckets[facet] ?? []).map(b => ({
    id: b.key,
    name: b.key.split('|').pop() ?? b.key,
  }));
}
