import {HeritageObjectSearcher} from './searcher';
import {Chip, chipsToQuery} from '../search-chips/chips';
import {afterEach, describe, expect, it, jest} from '@jest/globals';

// The search sends the chips as its query (agreed with the owner on
// 2026-12-08). The facet values ticked in the facet column are chips too, so
// nothing else narrows the search but the kind of document.

afterEach(() => {
  jest.restoreAllMocks();
});

describe('searching with chips', () => {
  it('sends the query the chips make, and filters on nothing else', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          hits: {total: {value: 0}, hits: []},
          aggregations: Object.fromEntries(
            [
              'types',
              'subjects',
              'locations',
              'materials',
              'cultures',
              'placesDepicted',
              'creators',
              'publishers',
              'centuries',
              'decades',
              'datePrecision',
              'dateOpenness',
            ].map(name => [name, {buckets: []}])
          ),
        }),
        {status: 200}
      )
    );
    const chips: Chip[] = [
      {kind: 'text', text: 'hoed', join: 'and', negated: false},
      {
        kind: 'term',
        facet: 'locations',
        terms: [
          {
            id: 'Americas|Latin America and the Caribbean|South America|Suriname',
            name: 'Suriname',
            excluded: [],
          },
        ],
        match: 'any',
        join: 'or',
        negated: false,
      },
    ];
    const searcher = new HeritageObjectSearcher({
      endpointUrl: 'http://voyager:9200/datahub',
    });
    type Options = Parameters<typeof searcher.search>[0];

    await searcher.search({locale: 'nl', chips} as Options);

    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body.query).toEqual({
      bool: {
        must: [chipsToQuery(chips, 'nl')],
        filter: [{term: {kind: 'HeritageObject'}}],
      },
    });
  });
});
