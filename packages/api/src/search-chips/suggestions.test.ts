import {describe, expect, it} from '@jest/globals';
import {FacetBucket, toSuggestions} from './chips';

// The list shown while typing (decided by the owner on 2026-12-08): every
// facet the typed letters appear in, as a term, with its count; the text
// search last. Counts for Suriname from the live index on 2026-12-08,
// Botswana and the Kalahari Desert from the site on 8 December; the others
// are made up to test the order.

const suriname =
  'Americas|Latin America and the Caribbean|South America|Suriname';
const botswana = 'Africa|Sub-Saharan Africa|Southern Africa|Botswana';
const kalahari = `${botswana}|Kalahari Desert`;

const buckets: Partial<
  Record<'locations' | 'placesDepicted' | 'cultures', FacetBucket[]>
> = {
  locations: [
    {key: suriname, doc_count: 10601},
    {key: botswana, doc_count: 22},
    {key: kalahari, doc_count: 20},
  ],
  placesDepicted: [{key: 'Suriname', doc_count: 300}],
  cultures: [{key: 'peoples|Surinamese', doc_count: 50}],
};

describe('suggestions', () => {
  it('every facet the term appears in, largest first, the text search last', () => {
    expect(toSuggestions('Surin', buckets)).toEqual([
      {
        kind: 'term',
        facet: 'locations',
        typedName: 'placeMade',
        id: suriname,
        name: 'Suriname',
        count: 10601,
      },
      {
        kind: 'term',
        facet: 'placesDepicted',
        typedName: 'placeDepicted',
        id: 'Suriname',
        name: 'Suriname',
        count: 300,
      },
      {
        kind: 'term',
        facet: 'cultures',
        typedName: 'culture',
        id: 'peoples|Surinamese',
        name: 'Surinamese',
        count: 50,
      },
      {kind: 'text', text: 'surin*'},
    ]);
  });

  it('ignores case', () => {
    expect(toSuggestions('surin', buckets)).toEqual(
      toSuggestions('Surin', buckets)
    );
  });

  it('matches the term itself, not the terms above it in its chain', () => {
    const names = toSuggestions('Botsw', buckets).map(s =>
      s.kind === 'term' ? s.name : s.text
    );
    expect(names).toEqual(['Botswana', 'botsw*']);
  });

  it('shows at most 8 terms, then the text search', () => {
    const many = Array.from({length: 12}, (_, i) => ({
      key: `A|Sur${i}`,
      doc_count: 100 - i,
    }));
    const suggestions = toSuggestions('Sur', {locations: many});
    expect(suggestions).toHaveLength(9);
    expect(
      suggestions.slice(0, 8).map(s => (s.kind === 'term' ? s.count : 0))
    ).toEqual([100, 99, 98, 97, 96, 95, 94, 93]);
    expect(suggestions[8]).toEqual({kind: 'text', text: 'sur*'});
  });

  it('with a facet name typed: only that facet, with the places inside a match under it', () => {
    expect(toSuggestions('placeMade:Botsw', buckets)).toEqual([
      {
        kind: 'term',
        facet: 'locations',
        typedName: 'placeMade',
        id: botswana,
        name: 'Botswana',
        count: 22,
      },
      {
        kind: 'term',
        facet: 'locations',
        typedName: 'placeMade',
        id: kalahari,
        name: 'Kalahari Desert',
        count: 20,
        inside: botswana,
      },
    ]);
  });
});
