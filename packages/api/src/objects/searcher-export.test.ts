import {HeritageObjectSearcher} from './searcher';
import {Chip, chipsToQuery} from '../search-chips/chips';
import {SortBy, SortOrder} from '../definitions';
import {afterEach, describe, expect, it, jest} from '@jest/globals';

// The documents of a search, for the download (spec agreed with the owner on
// 2026-12-11): the same search as the results, in the same order, at most
// 10,000 objects. First the count; the documents only when they fit.

afterEach(() => {
  jest.restoreAllMocks();
});

const chips: Chip[] = [
  {kind: 'text', text: 'hoed', join: 'and', negated: false},
];

const reply = (body: unknown) =>
  new Response(JSON.stringify(body), {status: 200});

const document = (n: number) => ({
  id: `https://data.example.org/objects/${n}`,
  object: {id: `https://data.example.org/objects/${n}`, identifier: `RV-${n}`},
});

function searcher() {
  return new HeritageObjectSearcher({
    endpointUrl: 'http://voyager:9200/datahub',
  });
}

describe('the documents for a download', () => {
  it('counts first, then fetches the documents of the search, in its order', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(reply({hits: {total: {value: 2}, hits: []}}))
      .mockResolvedValueOnce(
        reply({
          hits: {
            total: {value: 2},
            hits: [2, 1].map(n => ({
              _id: document(n).id,
              _source: document(n),
            })),
          },
        })
      );

    const result = await searcher().documentsForExport({
      locale: 'nl',
      chips,
      sortBy: SortBy.Name,
      sortOrder: SortOrder.Descending,
      max: 10000,
    });

    const count = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    const fetch = JSON.parse(fetchMock.mock.calls[1][1]!.body as string);
    const query = {
      bool: {
        must: [chipsToQuery(chips, 'nl')],
        filter: [{term: {kind: 'HeritageObject'}}],
      },
    };
    expect(count).toMatchObject({size: 0, track_total_hits: true, query});
    expect(count.aggs).toBeUndefined();
    expect(fetch).toMatchObject({size: 2, query});
    expect(fetch.aggs).toBeUndefined();
    expect(fetch._source).toEqual(['id', 'object', 'organization', 'events']);
    // The order of the results page for the same sort.
    const page = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        reply({hits: {total: {value: 0}, hits: []}, aggregations: {}})
      );
    await searcher()
      .search({
        locale: 'nl',
        chips,
        sortBy: SortBy.Name,
        sortOrder: SortOrder.Descending,
      })
      .catch(() => undefined);
    expect(fetch.sort).toEqual(
      JSON.parse(page.mock.calls[page.mock.calls.length - 1][1]!.body as string)
        .sort
    );

    expect(result.total).toBe(2);
    expect(result.documents?.map(d => d.object.identifier)).toEqual([
      'RV-2',
      'RV-1',
    ]);
  });

  it('more than the maximum: only the count, no documents', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(reply({hits: {total: {value: 10001}, hits: []}}));

    const result = await searcher().documentsForExport({
      locale: 'en',
      chips,
      max: 10000,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({total: 10001, documents: undefined});
  });

  it('no results: no second request', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(reply({hits: {total: {value: 0}, hits: []}}));

    const result = await searcher().documentsForExport({
      locale: 'en',
      chips: [],
      max: 10000,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({total: 0, documents: []});
  });
});
