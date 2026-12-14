import {HeritageObjectSearcher} from './searcher';
import {Chip, chipsToQuery} from '../search-chips/chips';
import {afterEach, describe, expect, it, jest} from '@jest/globals';

// The objects of a search, to add them to a list (request 6, decided by the
// owner on 2026-12-14): the same search as the results page, at most 10,000
// objects, and only their ids. First the count; the ids only when they fit.

afterEach(() => {
  jest.restoreAllMocks();
});

const chips: Chip[] = [
  {kind: 'text', text: 'hoed', join: 'and', negated: false},
];

const reply = (body: unknown) =>
  new Response(JSON.stringify(body), {status: 200});

const iri = (n: number) => `https://data.example.org/objects/${n}`;

function searcher() {
  return new HeritageObjectSearcher({
    endpointUrl: 'http://voyager:9200/datahub',
  });
}

const query = {
  bool: {
    must: [chipsToQuery(chips, 'nl')],
    filter: [{term: {kind: 'HeritageObject'}}],
  },
};

describe('the ids of a search', () => {
  it('counts first, then fetches only the ids of the search', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(reply({hits: {total: {value: 3}, hits: []}}))
      .mockResolvedValueOnce(
        reply({
          hits: {
            total: {value: 3},
            hits: [1, 2, 3].map(n => ({_id: iri(n), _source: {id: iri(n)}})),
          },
        })
      );

    const result = await searcher().idsOfSearch({
      locale: 'nl',
      chips,
      max: 10000,
    });

    expect(result).toEqual({total: 3, ids: [iri(1), iri(2), iri(3)]});
    const count = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    const fetch = JSON.parse(fetchMock.mock.calls[1][1]!.body as string);
    expect(count).toMatchObject({size: 0, track_total_hits: true, query});
    expect(count.aggs).toBeUndefined();
    expect(fetch).toMatchObject({size: 3, query, _source: ['id']});
    expect(fetch.aggs).toBeUndefined();
  });

  it('gives only the count above the limit, without fetching', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(reply({hits: {total: {value: 10001}, hits: []}}));

    const result = await searcher().idsOfSearch({
      locale: 'nl',
      chips,
      max: 10000,
    });

    expect(result).toEqual({total: 10001, ids: undefined});
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('asks for nothing more when the search finds nothing', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(reply({hits: {total: {value: 0}, hits: []}}));

    const result = await searcher().idsOfSearch({
      locale: 'nl',
      chips,
      max: 10000,
    });

    expect(result).toEqual({total: 0, ids: []});
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
