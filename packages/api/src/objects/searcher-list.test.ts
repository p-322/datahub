import {HeritageObjectSearcher} from './searcher';
import {Chip} from '../search-chips/chips';
import {afterEach, describe, expect, it, jest} from '@jest/globals';

// A list as a sub-collection (spec of 2026-12-16): every search on a list's
// page keeps to the list's objects, with one filter on the objects' ids (an
// object's IRI is its id in the index). Results, facets, the overview card,
// the download, the search field's suggestions and the date facet's scale all
// count the list. An empty list finds nothing, not everything. "Remove from
// list" takes every id of a search, in pages, with no limit.

afterEach(() => {
  jest.restoreAllMocks();
});

const hoed: Chip = {kind: 'text', text: 'hoed', join: 'and', negated: false};
const iri = (n: number) => `https://data.example.org/objects/${n}`;
const list = [iri(1), iri(2), iri(3)];

const reply = (body: unknown) =>
  new Response(JSON.stringify(body), {status: 200});

function searcher() {
  return new HeritageObjectSearcher({
    endpointUrl: 'http://voyager:9200/datahub',
  });
}

// The bodies of every request a call sends. The answers are empty, so most
// calls fail after sending; only what was sent is checked here.
async function bodiesOf(call: (s: HeritageObjectSearcher) => Promise<unknown>) {
  const fetchMock = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => reply({}));
  await call(searcher()).catch(() => undefined);
  return fetchMock.mock.calls.map(c => JSON.parse(c[1]!.body as string));
}

// Every {ids: …} clause anywhere in a request.
function idsClauses(body: unknown): unknown[] {
  if (Array.isArray(body)) return body.flatMap(idsClauses);
  if (body && typeof body === 'object') {
    return Object.entries(body).flatMap(([key, value]) =>
      key === 'ids' ? [value] : idsClauses(value)
    );
  }
  return [];
}

describe('a search limited to a list', () => {
  it('filters on the ids of the list', async () => {
    const [body] = await bodiesOf(s =>
      s.search({locale: 'nl', objectIds: list})
    );
    expect(idsClauses(body.query)).toEqual([{values: list}]);
  });

  it('filters on the ids of the list together with the chips', async () => {
    const [body] = await bodiesOf(s =>
      s.search({locale: 'nl', chips: [hoed], objectIds: list})
    );
    expect(idsClauses(body.query)).toEqual([{values: list}]);
    expect(JSON.stringify(body.query)).toContain('hoed');
  });

  it('finds nothing for an empty list, not everything', async () => {
    const [body] = await bodiesOf(s => s.search({locale: 'nl', objectIds: []}));
    expect(idsClauses(body.query)).toEqual([{values: []}]);
  });

  it('has no such filter outside a list', async () => {
    const [body] = await bodiesOf(s => s.search({locale: 'nl', chips: [hoed]}));
    expect(idsClauses(body)).toEqual([]);
  });
});

describe('every request on a list page keeps to the list', () => {
  const calls: [string, (s: HeritageObjectSearcher) => Promise<unknown>][] = [
    [
      'the overview places',
      s => s.overviewPlaces({locale: 'nl', objectIds: list}),
    ],
    [
      'the overview steps',
      s => s.overviewSteps({locale: 'nl', objectIds: list, level: null}),
    ],
    [
      'the download',
      s => s.documentsForExport({locale: 'nl', objectIds: list, max: 10000}),
    ],
    [
      'the ids of a search',
      s => s.idsOfSearch({locale: 'nl', objectIds: list, max: 10000}),
    ],
    [
      'the suggestions while typing',
      s =>
        s.facetValuesStartingWith({
          facets: ['materials'],
          letters: 'kat',
          locale: 'nl',
          objectIds: list,
        }),
    ],
    [
      'the terms under a term',
      s =>
        s.facetValuesUnder({
          facet: 'locations',
          chain: 'Americas',
          locale: 'nl',
          objectIds: list,
        }),
    ],
    ["the date facet's scale", s => s.collectionDating({objectIds: list})],
  ];

  it.each(calls)('%s', async (_name, call) => {
    const bodies = await bodiesOf(call);
    expect(bodies.length).toBeGreaterThan(0);
    for (const body of bodies) {
      expect(idsClauses(body.query)).toEqual([{values: list}]);
    }
  });
});

describe('every id of a search, for removing it from a list', () => {
  it('fetches the ids in pages of 10,000 in id order, with no limit', async () => {
    const page1 = Array.from({length: 10000}, (_, n) => iri(n));
    const page2 = [iri(10000), iri(10001), iri(10002)];
    const hits = (ids: string[]) => ({
      hits: {
        total: {value: 10003},
        hits: ids.map(id => ({_id: id, _source: {id}, sort: [id]})),
      },
    });
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(reply(hits(page1)))
      .mockResolvedValueOnce(reply(hits(page2)));

    const ids = await searcher().allIdsOfSearch({
      locale: 'nl',
      chips: [hoed],
      objectIds: list,
    });

    expect(ids).toEqual([...page1, ...page2]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [first, second] = fetchMock.mock.calls.map(c =>
      JSON.parse(c[1]!.body as string)
    );
    expect(first).toMatchObject({size: 10000, sort: [{id: 'asc'}]});
    expect(first.search_after).toBeUndefined();
    expect(second).toMatchObject({
      size: 10000,
      sort: [{id: 'asc'}],
      search_after: [iri(9999)],
    });
    expect(idsClauses(first.query)).toEqual([{values: list}]);
    expect(first.aggs ?? first.aggregations).toBeUndefined();
  });

  it('asks once when the first page is not full', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {
          total: {value: 2},
          hits: [iri(1), iri(2)].map(id => ({
            _id: id,
            _source: {id},
            sort: [id],
          })),
        },
      })
    );

    const ids = await searcher().allIdsOfSearch({
      locale: 'nl',
      objectIds: list,
    });

    expect(ids).toEqual([iri(1), iri(2)]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
