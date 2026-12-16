import {HeritageObjectSearcher} from './searcher';
import {Chip, chipsToQuery} from '../search-chips/chips';
import {afterEach, describe, expect, it, jest} from '@jest/globals';

// The counts behind the date block (spec of 2026-12-12, "Search by date"):
// the histogram counts the search without its date chips, so choosing years
// never wipes out the rest; it says how many objects have no dating; and the
// scale is set from the whole collection's counts. For now an object counts
// once, by its start year (decided by the owner on 2026-12-12; the fair
// count, spread over each dating's span, waits for the pipelines).

afterEach(() => {
  jest.restoreAllMocks();
});

const facetNames = [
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
];

const reply = (body: unknown) =>
  new Response(JSON.stringify(body), {status: 200});

const hoed: Chip = {kind: 'text', text: 'hoed', join: 'and', negated: false};
const years: Chip = {
  kind: 'date',
  from: 1850,
  to: 1900,
  within: 'partly',
  openDates: true,
  uncertainDates: true,
  join: 'and',
  negated: false,
};

function searcher() {
  return new HeritageObjectSearcher({
    endpointUrl: 'http://voyager:9200/datahub',
  });
}

describe('the histogram of a search', () => {
  function answer() {
    return jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {total: {value: 0}, hits: []},
        aggregations: {
          ...Object.fromEntries(facetNames.map(n => [n, {buckets: []}])),
          dating: {
            inSearch: {
              decades: {
                buckets: [
                  {key: 1870.0, doc_count: 373},
                  {key: 1900.0, doc_count: 485},
                ],
              },
              centuries: {
                buckets: [
                  {key: -500.0, doc_count: 2},
                  {key: 1800.0, doc_count: 1100},
                ],
              },
              undated: {doc_count: 12},
            },
          },
        },
      })
    );
  }

  it('counts the search without its date chips, over all objects of the index', async () => {
    const fetchMock = answer();
    await searcher().search({locale: 'en', chips: [hoed, years]});
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    const dating = (body.aggregations ?? body.aggs).dating;
    expect(dating.global).toEqual({});
    expect(dating.aggs.inSearch.filter).toEqual({
      bool: {
        must: [chipsToQuery([hoed], 'en')],
        filter: [{term: {kind: 'HeritageObject'}}],
      },
    });
  });

  it('counts each object once, by the decade and century of its start year', async () => {
    const fetchMock = answer();
    await searcher().search({locale: 'en', chips: [hoed, years]});
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    const counts = (body.aggregations ?? body.aggs).dating.aggs.inSearch.aggs;
    expect(counts.decades).toEqual({
      histogram: {
        field: 'facets.yearCreatedStart',
        interval: 10,
        min_doc_count: 1,
      },
    });
    expect(counts.centuries).toEqual({
      histogram: {
        field: 'facets.yearCreatedStart',
        interval: 100,
        min_doc_count: 1,
      },
    });
    expect(counts.undated).toEqual({
      filter: {bool: {must_not: [{exists: {field: 'facets.dateCreated'}}]}},
    });
  });

  it('gives decades and centuries as years, and the number without a dating', async () => {
    answer();
    const result = await searcher().search({
      locale: 'en',
      chips: [hoed, years],
    });
    expect(result.dating).toEqual({
      decades: [
        {year: 1870, count: 373},
        {year: 1900, count: 485},
      ],
      centuries: [
        {year: -500, count: 2},
        {year: 1800, count: 1100},
      ],
      undated: 12,
    });
  });
});

describe("the whole collection's counts, for the scale", () => {
  it('counts every object by decade and century, nothing else', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {total: {value: 3}, hits: []},
        aggregations: {
          decades: {buckets: [{key: 1700.0, doc_count: 9}]},
          centuries: {
            buckets: [
              {key: 1600.0, doc_count: 1},
              {key: 1700.0, doc_count: 9},
            ],
          },
        },
      })
    );
    const counts = await searcher().collectionDating();
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body.size).toBe(0);
    expect(body.query).toEqual({term: {kind: 'HeritageObject'}});
    const aggs = body.aggregations ?? body.aggs;
    expect(aggs.centuries.histogram).toMatchObject({
      field: 'facets.yearCreatedStart',
      interval: 100,
    });
    expect(counts).toEqual({
      decades: [{year: 1700, count: 9}],
      centuries: [
        {year: 1600, count: 1},
        {year: 1700, count: 9},
      ],
    });
  });
});

// Objects with an end year but no start year count at their end year
// (owner, 2026-12-16): a twin of each histogram, by end year, over just those
// objects, added to the counts by start year.
const endOnly = {
  bool: {
    filter: [{exists: {field: 'facets.yearCreatedEnd'}}],
    must_not: [{exists: {field: 'facets.yearCreatedStart'}}],
  },
};

describe('objects with only an end year', () => {
  it('count in the histogram of a search at their end year', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {total: {value: 0}, hits: []},
        aggregations: {
          ...Object.fromEntries(facetNames.map(n => [n, {buckets: []}])),
          dating: {
            inSearch: {
              decades: {buckets: [{key: 1900.0, doc_count: 485}]},
              centuries: {buckets: [{key: 1800.0, doc_count: 1100}]},
              decadesByEnd: {
                h: {
                  buckets: [
                    {key: 1900.0, doc_count: 15},
                    {key: 1910.0, doc_count: 7},
                  ],
                },
              },
              centuriesByEnd: {h: {buckets: [{key: 1900.0, doc_count: 22}]}},
              undated: {doc_count: 12},
            },
          },
        },
      })
    );
    const result = await searcher().search({locale: 'en', chips: [hoed]});
    expect(result.dating).toEqual({
      decades: [
        {year: 1900, count: 500},
        {year: 1910, count: 7},
      ],
      centuries: [
        {year: 1800, count: 1100},
        {year: 1900, count: 22},
      ],
      undated: 12,
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    const counts = (body.aggregations ?? body.aggs).dating.aggs.inSearch.aggs;
    expect(counts.decadesByEnd).toEqual({
      filter: endOnly,
      aggs: {
        h: {
          histogram: {
            field: 'facets.yearCreatedEnd',
            interval: 10,
            min_doc_count: 1,
          },
        },
      },
    });
  });

  it("count in the whole collection's counts at their end year", async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {total: {value: 3}, hits: []},
        aggregations: {
          decades: {buckets: [{key: 1700.0, doc_count: 9}]},
          centuries: {buckets: [{key: 1700.0, doc_count: 9}]},
          decadesByEnd: {h: {buckets: [{key: 1700.0, doc_count: 1}]}},
          centuriesByEnd: {h: {buckets: [{key: 1600.0, doc_count: 2}]}},
        },
      })
    );
    const counts = await searcher().collectionDating();
    expect(counts).toEqual({
      decades: [{year: 1700, count: 10}],
      centuries: [
        {year: 1600, count: 2},
        {year: 1700, count: 9},
      ],
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect((body.aggregations ?? body.aggs).centuriesByEnd.filter).toEqual(
      endOnly
    );
  });
});
