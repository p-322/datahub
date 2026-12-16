import {HeritageObjectSearcher, childrenPattern} from './searcher';
import {Chip, chipsToQuery} from '../search-chips/chips';
import {afterEach, describe, expect, it, jest} from '@jest/globals';

// The counts behind the time-and-place card in the results' overview (spec
// of 2026-12-14). Two requests, both with the search's own chips (the date
// chip too): the places with their counts and the totals, from which the
// card picks the level to draw; then, for that level, per decade and per
// century of the start year, the counts per place one level down and per
// museum. Measured on version 2 on 2026-12-14: the second for all objects
// at the world level took 114 ms.

afterEach(() => {
  jest.restoreAllMocks();
});

const chips: Chip[] = [
  {kind: 'text', text: 'hoed', join: 'and', negated: false},
];
const query = {
  bool: {
    must: [chipsToQuery(chips, 'nl')],
    filter: [{term: {kind: 'HeritageObject'}}],
  },
};
const reply = (body: unknown) =>
  new Response(JSON.stringify(body), {status: 200});

function searcher() {
  return new HeritageObjectSearcher({
    endpointUrl: 'http://voyager:9200/datahub',
  });
}

describe('the pattern for one level of places', () => {
  it('takes the top of the tree for no level', () => {
    expect(childrenPattern(null)).toBe('[^|]+');
  });

  it('takes the places directly under a level', () => {
    expect(childrenPattern('Asia|South-eastern Asia')).toBe(
      'Asia\\|South-eastern Asia\\|[^|]+'
    );
  });

  it('escapes what a regular expression would read as its own', () => {
    expect(
      childrenPattern('Europe|Western Europe|Netherlands (Kingdom of the)')
    ).toBe(
      'Europe\\|Western Europe\\|Netherlands \\(Kingdom of the\\)\\|[^|]+'
    );
    expect(childrenPattern('A.B+C*D?')).toBe('A\\.B\\+C\\*D\\?\\|[^|]+');
  });
});

describe('the places of a search', () => {
  it('counts every place path, the located objects and all objects', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {total: {value: 1200}, hits: []},
        aggregations: {
          paths: {
            buckets: [
              {key: 'Asia', doc_count: 900},
              {key: 'Asia|South-eastern Asia', doc_count: 880},
            ],
          },
          located: {doc_count: 1000},
          decades: {
            buckets: [
              {key: 1880, doc_count: 12},
              {key: 1890, doc_count: 30},
            ],
          },
        },
      })
    );

    const result = await searcher().overviewPlaces({locale: 'nl', chips});

    expect(result).toEqual({
      total: 1200,
      located: 1000,
      paths: [
        {path: 'Asia', count: 900},
        {path: 'Asia|South-eastern Asia', count: 880},
      ],
      decades: [
        {year: 1880, count: 12},
        {year: 1890, count: 30},
      ],
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body).toMatchObject({size: 0, track_total_hits: true, query});
    expect(body.aggs.paths.terms).toMatchObject({
      field: 'facets.locationsCreatedPath.nl',
      size: 20000,
    });
    expect(body.aggs.located).toEqual({
      filter: {exists: {field: 'facets.locationsCreatedPath.nl'}},
    });
    // Plain counts per decade, for dividing the slider (owner, 2026-12-14).
    expect(body.aggs.decades).toEqual({
      histogram: {
        field: 'facets.yearCreatedStart',
        interval: 10,
        min_doc_count: 1,
      },
    });
  });
});

describe('the steps of a search at one level', () => {
  const step = (year: number, count: number) => ({
    key: year,
    doc_count: count,
    places: {buckets: [{key: 'Asia|South-eastern Asia', doc_count: count}]},
    museums: {buckets: [{key: 'Wereldmuseum', doc_count: count}]},
  });

  it('counts per decade and per century, per place one level down and per museum', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {total: {value: 0}, hits: []},
        aggregations: {
          decades: {buckets: [step(1880, 12), step(1890, 30)]},
          centuries: {buckets: [step(1800, 42)]},
        },
      })
    );

    const result = await searcher().overviewSteps({
      locale: 'nl',
      chips,
      level: 'Asia',
    });

    expect(result.decades).toEqual([
      {
        year: 1880,
        count: 12,
        places: [{path: 'Asia|South-eastern Asia', count: 12}],
        museums: [{name: 'Wereldmuseum', count: 12}],
      },
      {
        year: 1890,
        count: 30,
        places: [{path: 'Asia|South-eastern Asia', count: 30}],
        museums: [{name: 'Wereldmuseum', count: 30}],
      },
    ]);
    expect(result.centuries[0]).toMatchObject({year: 1800, count: 42});
    // Millennia (owner, 2026-12-14): absent from this reply, so none.
    expect(result.millennia).toEqual([]);

    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body).toMatchObject({size: 0, query});
    for (const [name, interval] of [
      ['decades', 10],
      ['centuries', 100],
    ] as const) {
      const agg = body.aggs[name];
      expect(agg.histogram).toEqual({
        field: 'facets.yearCreatedStart',
        interval,
        min_doc_count: 1,
      });
      expect(agg.aggs.places.terms).toMatchObject({
        field: 'facets.locationsCreatedPath.nl',
        include: 'Asia\\|[^|]+',
      });
      expect(agg.aggs.museums.terms).toMatchObject({
        field: 'facets.publisher.nl',
      });
    }
  });

  it('counts per millennium too, with places and museums', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {total: {value: 0}, hits: []},
        aggregations: {
          decades: {buckets: []},
          centuries: {buckets: []},
          millennia: {buckets: [step(-8000, 25)]},
        },
      })
    );
    const result = await searcher().overviewSteps({
      locale: 'nl',
      chips,
      level: 'Asia',
    });
    expect(result.millennia).toEqual([
      {
        year: -8000,
        count: 25,
        places: [{path: 'Asia|South-eastern Asia', count: 25}],
        museums: [{name: 'Wereldmuseum', count: 25}],
      },
    ]);
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body.aggs.millennia.histogram).toEqual({
      field: 'facets.yearCreatedStart',
      interval: 1000,
      min_doc_count: 1,
    });
  });

  it('takes the top of the tree when there is no level', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {total: {value: 0}, hits: []},
        aggregations: {decades: {buckets: []}, centuries: {buckets: []}},
      })
    );

    await searcher().overviewSteps({locale: 'en', chips, level: null});

    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body.aggs.decades.aggs.places.terms.include).toBe('[^|]+');
    expect(body.aggs.decades.aggs.places.terms.field).toBe(
      'facets.locationsCreatedPath.en'
    );
  });
  // With a place chosen (owner, 2026-12-14): the objects that also have a
  // place outside it, counted in the same request.
  it('counts the objects also made outside the chosen place', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {total: {value: 0}, hits: []},
        aggregations: {
          decades: {buckets: []},
          centuries: {buckets: []},
          elsewhere: {doc_count: 12},
        },
      })
    );

    const result = await searcher().overviewSteps({
      locale: 'nl',
      chips,
      level: 'Asia|South-eastern Asia|Indonesia',
      outside: ['Europe', 'Americas', 'Asia|Eastern Asia'],
    });

    expect(result.elsewhere).toBe(12);
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body.aggs.elsewhere).toEqual({
      filter: {
        terms: {
          'facets.locationsCreatedPath.nl': [
            'Europe',
            'Americas',
            'Asia|Eastern Asia',
          ],
        },
      },
    });
  });

  it('asks nothing about elsewhere when no place is chosen', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {total: {value: 0}, hits: []},
        aggregations: {decades: {buckets: []}, centuries: {buckets: []}},
      })
    );

    const result = await searcher().overviewSteps({
      locale: 'nl',
      chips,
      level: null,
    });

    expect(result.elsewhere).toBe(0);
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body.aggs.elsewhere).toBeUndefined();
  });
  // Years in the part the slider steps by year (owner, 2026-12-14): a
  // yearly histogram over those years, in the same request.
  it('counts by year over the years asked for', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {total: {value: 0}, hits: []},
        aggregations: {
          decades: {buckets: []},
          centuries: {buckets: []},
          years: {
            doc_count: 5,
            y: {
              buckets: [
                {
                  key: 1900,
                  doc_count: 5,
                  places: {buckets: [{key: 'Asia', doc_count: 5}]},
                  museums: {buckets: [{key: 'Wereldmuseum', doc_count: 5}]},
                },
              ],
            },
          },
        },
      })
    );

    const result = await searcher().overviewSteps({
      locale: 'nl',
      chips,
      level: null,
      years: {from: 1880, to: 1919},
    });

    expect(result.years).toEqual([
      {
        year: 1900,
        count: 5,
        places: [{path: 'Asia', count: 5}],
        museums: [{name: 'Wereldmuseum', count: 5}],
      },
    ]);
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body.aggs.years.filter).toEqual({
      range: {'facets.yearCreatedStart': {gte: 1880, lte: 1919}},
    });
    expect(body.aggs.years.aggs.y.histogram).toEqual({
      field: 'facets.yearCreatedStart',
      interval: 1,
      min_doc_count: 1,
    });
    expect(body.aggs.years.aggs.y.aggs.places.terms.include).toBe('[^|]+');
  });

  it('has no years when none are asked for', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {total: {value: 0}, hits: []},
        aggregations: {decades: {buckets: []}, centuries: {buckets: []}},
      })
    );
    const result = await searcher().overviewSteps({
      locale: 'nl',
      chips,
      level: null,
    });
    expect(result.years).toEqual([]);
  });
  // Objects of the search outside the slider's period (owner, 2026-12-15):
  // begun before it, begun after it, or with no start year at all.
  it('counts the objects whose year is not in the period', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {total: {value: 0}, hits: []},
        aggregations: {
          decades: {buckets: []},
          centuries: {buckets: []},
          before: {doc_count: 9100},
          after: {doc_count: 3},
          noYear: {doc_count: 2480},
        },
      })
    );
    const result = await searcher().overviewSteps({
      locale: 'nl',
      chips,
      level: null,
      period: {from: 1800, to: 1950},
    });
    expect(result.outsidePeriod).toEqual({
      before: 9100,
      after: 3,
      noYear: 2480,
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    // An object counts by its start year, or by its end year when it has
    // no start year (owner, 2026-12-16).
    const endOnly = {
      bool: {
        filter: [{exists: {field: 'facets.yearCreatedEnd'}}],
        must_not: [{exists: {field: 'facets.yearCreatedStart'}}],
      },
    };
    expect(body.aggs.before).toEqual({
      filter: {
        bool: {
          should: [
            {range: {'facets.yearCreatedStart': {lt: 1800}}},
            {
              bool: {
                filter: [
                  endOnly,
                  {range: {'facets.yearCreatedEnd': {lt: 1800}}},
                ],
              },
            },
          ],
          minimum_should_match: 1,
        },
      },
    });
    expect(body.aggs.noYear).toEqual({
      filter: {
        bool: {
          must_not: [
            {exists: {field: 'facets.yearCreatedStart'}},
            {exists: {field: 'facets.yearCreatedEnd'}},
          ],
        },
      },
    });
    expect(body.aggs.after.filter.bool.should[0]).toEqual({
      range: {'facets.yearCreatedStart': {gt: 1950}},
    });
  });

  it('counts nothing outside without a period', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {total: {value: 0}, hits: []},
        aggregations: {decades: {buckets: []}, centuries: {buckets: []}},
      })
    );
    const result = await searcher().overviewSteps({
      locale: 'nl',
      chips,
      level: null,
    });
    expect(result.outsidePeriod).toEqual({before: 0, after: 0, noYear: 0});
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body.aggs.before).toBeUndefined();
  });

  // Objects with only an end year count at their end year (owner,
  // 2026-12-16): each histogram has a twin by end year over just those
  // objects, merged into the steps.
  it('counts objects with only an end year at their end year', async () => {
    const step = (key: number, n: number) => ({
      key,
      doc_count: n,
      places: {buckets: [{key: 'Asia', doc_count: n}]},
      museums: {buckets: [{key: 'Wereldmuseum', doc_count: n}]},
    });
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {total: {value: 0}, hits: []},
        aggregations: {
          decades: {buckets: [step(1880, 10)]},
          centuries: {buckets: []},
          decadesByEnd: {h: {buckets: [step(1880, 5), step(1910, 2)]}},
          centuriesByEnd: {h: {buckets: []}},
          years: {y: {buckets: [step(1900, 1)]}},
          yearsByEnd: {h: {buckets: [step(1900, 4)]}},
        },
      })
    );
    const result = await searcher().overviewSteps({
      locale: 'nl',
      chips,
      level: null,
      years: {from: 1900, to: 1909},
    });
    expect(result.decades).toEqual([
      {
        year: 1880,
        count: 15,
        places: [{path: 'Asia', count: 15}],
        museums: [{name: 'Wereldmuseum', count: 15}],
      },
      {
        year: 1910,
        count: 2,
        places: [{path: 'Asia', count: 2}],
        museums: [{name: 'Wereldmuseum', count: 2}],
      },
    ]);
    expect(result.years[0]).toMatchObject({year: 1900, count: 5});
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body.aggs.decadesByEnd.aggs.h.histogram.field).toBe(
      'facets.yearCreatedEnd'
    );
    expect(body.aggs.decadesByEnd.aggs.h.aggs.places.terms.include).toBe(
      '[^|]+'
    );
    expect(body.aggs.yearsByEnd.filter.bool.filter[1]).toEqual({
      range: {'facets.yearCreatedEnd': {gte: 1900, lte: 1909}},
    });
  });

  it('counts objects with only an end year in the plain decades too', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      reply({
        hits: {total: {value: 10}, hits: []},
        aggregations: {
          paths: {buckets: []},
          located: {doc_count: 0},
          decades: {buckets: [{key: 1880, doc_count: 3}]},
          decadesByEnd: {h: {buckets: [{key: 1880, doc_count: 4}]}},
        },
      })
    );
    const result = await searcher().overviewPlaces({locale: 'nl', chips});
    expect(result.decades).toEqual([{year: 1880, count: 7}]);
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body.aggs.decadesByEnd.aggs.h.histogram.field).toBe(
      'facets.yearCreatedEnd'
    );
  });
});
