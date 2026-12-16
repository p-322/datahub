// Faceted search over the objects index. One request
// returns facets and complete result cards; there is no second lookup.
// Field names follow docs/elasticsearch-mapping.md.
import {
  localeSchema,
  SearchResultFilter,
  SortBy,
  SortByEnum,
  SortOrder,
  SortOrderEnum,
} from '../definitions';
import type {HeritageObjectSearchResult} from './definitions';
import {ElasticClient} from '../elastic-client';
import type {ObjectDocument} from '../index-documents';
import {facetFields} from './facet-fields';
import {Chip, chipsToQuery} from '../search-chips/chips';
import {
  Locale,
  objectDocumentSchema,
  toHeritageObject,
} from '../index-documents';
import {z} from 'zod';

const constructorOptionsSchema = z.object({
  endpointUrl: z.string(),
});

export type ConstructorOptions = z.infer<typeof constructorOptionsSchema>;

// Facet name in the app (SearchOptions.filters / result filters) → index
// field. Localized facets get ".<locale>" appended.
//
// The *Path fields carry a term AND its thesaurus ancestors (self-inclusive),
// so filtering on a broad term matches the narrower ones: "headgear" catches
// "hats", "Asia" catches "Java". The first delivery had them English in both
// locales, which was worth more in Dutch labels than in hierarchy, so the
// thesaurus facets used the plain fields instead.
//
// The second delivery localizes them, measured over 20,000 documents by how
// often the nl array is identical to the en one:
//
//   typesPath, subjectsPath, materialsPath, culturesPath   0.0% identical
//   placesDepictedPath, locationsCreatedPath             100.0% identical
//
// So the AAT-backed fields are now Dutch, and the facets that have a tree to
// draw take their Path field: Dutch labels AND the roll-up, with the chain
// rendered as depth rather than as sixty characters of text. `locations`
// keeps its Path as it always had — English on both sides, so the hierarchy
// there costs nothing.
//
// `placesDepicted` is the one that does not: its Path is English while its
// plain field is localized for 74% of values ("Indonesië" against
// "Indonesia"), and Dutch labels are worth more than a roll-up over a
// vocabulary this shallow.

type FacetName = keyof typeof facetFields;

// One step of the time-and-place card: the objects whose dating starts in it,
// per place one level down and per museum (spec of 2026-12-14).
export interface OverviewStep {
  year: number;
  count: number;
  places: {path: string; count: number}[];
  museums: {name: string; count: number}[];
}

// The paths one level below a place, as an Elasticsearch `include` pattern
// (a Lucene regular expression, which reads these characters as its own).
const regexpSpecial = /[.?+*|{}[\]()"\\#@&<>~]/g;
export function childrenPattern(level: string | null): string {
  if (level === null) return '[^|]+';
  return `${level.replace(regexpSpecial, c => `\\${c}`)}\\|[^|]+`;
}

// An Elasticsearch integer_range of years, open where the date is open.
const dateCreatedField = 'facets.dateCreated';
// Kept for sorting: a range field cannot be sorted on.
const yearCreatedStartField = 'facets.yearCreatedStart';
const yearCreatedEndField = 'facets.yearCreatedEnd';

// Facet menus render every bucket and the UI searches within them, so a
// truncated list does not degrade — it makes a term unreachable, and the
// facet looks exactly as it would if the term did not exist.
//
// Cardinality of every facet field in version 4 of the objects index, 1,039,214
// documents, measured 2026-09-24:
//
//   creators 11,032   locationsCreatedPath 6,616   placesDepicted 2,948
//   subjectsPath 2,917   typesPath 2,648   materialsPath 569
//   culturesPath 502
//
// Upstream's 10,000 was inherited and never checked against the data; it cut
// about a thousand makers out of the facet. 20,000 clears the largest field
// by 81%. One shard, so these are exact counts and there is no shard_size
// skew to allow for.
//
// This is a ceiling, not a solution. `creators` is the one facet whose
// vocabulary grows with the collection rather than with a thesaurus — a
// second museum could double it — and raising a number each time is not a
// plan. That facet wants its search moved to Elasticsearch (a terms
// aggregation with `include` driven by what the user types) instead of
// shipping every value to the browser. Until then, es-verify-load.sh checks
// the cardinality of every facet field against this number on each load.
const facetBucketSize = 20000;

// One page of allIdsOfSearch: Elasticsearch's own window.
const allIdsPage = 10000;

const searchOptionsSchema = z.object({
  locale: localeSchema,
  query: z.string().optional().default('*'), // If no query provided, match all
  // The chips of the search field. When given, they are the whole search:
  // query and filters are not read.
  chips: z.array(z.custom<Chip>()).optional(),
  // The objects of a list (a sub-collection; spec of 2026-12-16): the
  // search keeps to these. An empty list finds nothing.
  objectIds: z.array(z.string()).optional(),
  offset: z.number().int().nonnegative().optional().default(0),
  limit: z.number().int().positive().optional().default(10),
  sortBy: SortByEnum.optional().default(SortBy.DateCreated),
  sortOrder: SortOrderEnum.optional().default(SortOrder.Ascending),
  filters: z
    .object({
      types: z.array(z.string()).optional().default([]),
      subjects: z.array(z.string()).optional().default([]),
      locations: z.array(z.string()).optional().default([]),
      materials: z.array(z.string()).optional().default([]),
      cultures: z.array(z.string()).optional().default([]),
      placesDepicted: z.array(z.string()).optional().default([]),
      creators: z.array(z.string()).optional().default([]),
      publishers: z.array(z.string()).optional().default([]),
      centuries: z.array(z.string()).optional().default([]),
      decades: z.array(z.string()).optional().default([]),
      datePrecision: z.array(z.string()).optional().default([]),
      dateOpenness: z.array(z.string()).optional().default([]),
      // Inclusive year bounds typed by the user. Matched by overlap, not
      // containment: an object dated 1830/1860 answers "1840 to 1850", and
      // one dated "before 1887" answers "from 1800" — it has no start year,
      // and excluding it would silently drop a sixth of the dated objects.
      dateCreatedStart: z.number().optional(),
      dateCreatedEnd: z.number().optional(),
    })
    .optional(),
});

export type SearchOptions = z.input<typeof searchOptionsSchema>;

const rawBucketSchema = z.object({
  key: z.string().or(z.number()),
  doc_count: z.number(),
});

export type RawBucket = z.infer<typeof rawBucketSchema>;

const rawAggregationSchema = z.object({
  buckets: z.array(rawBucketSchema),
});

const exportHitsSchema = z.object({
  hits: z.object({
    total: z.object({value: z.number()}),
    hits: z.array(z.object({_source: z.unknown()})),
  }),
});

// Each object counts once, in the decade and century of its start year
// (decided by the owner on 2026-12-12), or of its end year when it has no
// start year (owner, 2026-12-16): each histogram by start year has a twin
// by end year over just those objects, named <name>ByEnd, added to it. The
// fair count, spread over each dating's span, waits for the pipelines
// ("Dating weights per object").
const datingHistogram = (interval: number) => ({
  histogram: {field: yearCreatedStartField, interval, min_doc_count: 1},
});

export const endOnlyFilter = {
  bool: {
    filter: [{exists: {field: yearCreatedEndField}}],
    must_not: [{exists: {field: yearCreatedStartField}}],
  },
};

const byEndYear = (interval: number, aggs?: object) => ({
  filter: endOnlyFilter,
  aggs: {
    h: {
      histogram: {field: yearCreatedEndField, interval, min_doc_count: 1},
      ...(aggs ? {aggs} : {}),
    },
  },
});

// The objects whose year (the start year, or else the end year) is before
// ('lt') or after ('gt') a year.
const yearOutside = (op: 'lt' | 'gt', year: number) => ({
  bool: {
    should: [
      {range: {[yearCreatedStartField]: {[op]: year}}},
      {
        bool: {
          filter: [
            endOnlyFilter,
            {range: {[yearCreatedEndField]: {[op]: year}}},
          ],
        },
      },
    ],
    minimum_should_match: 1,
  },
});

const datingAggregations = {
  decades: datingHistogram(10),
  centuries: datingHistogram(100),
  decadesByEnd: byEndYear(10),
  centuriesByEnd: byEndYear(100),
  undated: {filter: {bool: {must_not: [{exists: {field: dateCreatedField}}]}}},
};

// Counts by start year plus the twin's counts by end year.
const byEndSchema = z
  .object({
    h: z.object({
      buckets: z.array(z.object({key: z.number(), doc_count: z.number()})),
    }),
  })
  .optional();

function addYearBuckets(
  start: {key: number; doc_count: number}[],
  end: {key: number; doc_count: number}[] = []
) {
  const sums = new Map<number, number>();
  for (const b of [...start, ...end]) {
    const year = Math.round(b.key);
    sums.set(year, (sums.get(year) ?? 0) + b.doc_count);
  }
  return [...sums.entries()]
    .map(([key, doc_count]) => ({key, doc_count}))
    .sort((a, b) => a.key - b.key);
}

const yearBucketsSchema = z.object({
  buckets: z.array(z.object({key: z.number(), doc_count: z.number()})),
});

const toYearCounts = (raw: z.infer<typeof yearBucketsSchema>) =>
  raw.buckets
    .map(b => ({year: Math.round(b.key), count: b.doc_count}))
    .sort((a, b) => a.year - b.year);

const datingResponseSchema = z.object({
  inSearch: z.object({
    decades: yearBucketsSchema,
    centuries: yearBucketsSchema,
    decadesByEnd: byEndSchema,
    centuriesByEnd: byEndSchema,
    undated: z.object({doc_count: z.number()}),
  }),
});

const rawSearchResponseSchema = z.object({
  hits: z.object({
    total: z.object({
      value: z.number(),
    }),
    hits: z.array(
      z.object({
        _source: objectDocumentSchema,
      })
    ),
  }),
  aggregations: z.object({
    types: rawAggregationSchema,
    subjects: rawAggregationSchema,
    locations: rawAggregationSchema,
    materials: rawAggregationSchema,
    cultures: rawAggregationSchema,
    placesDepicted: rawAggregationSchema,
    creators: rawAggregationSchema,
    publishers: rawAggregationSchema,
    centuries: rawAggregationSchema,
    decades: rawAggregationSchema,
    datePrecision: rawAggregationSchema,
    dateOpenness: rawAggregationSchema,
    dating: datingResponseSchema.optional(),
  }),
});

type RawSearchResponse = z.infer<typeof rawSearchResponseSchema>;

// The objects a search may find: heritage objects, and on a list's page only
// the list's (a list as a sub-collection, spec of 2026-12-16). An empty list
// finds nothing.
function scope(objectIds?: string[]): Record<string, unknown>[] {
  return [
    {term: {kind: 'HeritageObject'}},
    ...(objectIds ? [{ids: {values: objectIds}}] : []),
  ];
}

function scoped(objectIds?: string[]): Record<string, unknown> {
  return objectIds ? {bool: {filter: scope(objectIds)}} : scope()[0];
}

export class HeritageObjectSearcher {
  private readonly client: ElasticClient;

  constructor(options: ConstructorOptions) {
    const opts = constructorOptionsSchema.parse(options);
    this.client = new ElasticClient({endpointUrl: opts.endpointUrl});
  }

  private facetField(name: FacetName, locale: Locale) {
    const {field, localized} = facetFields[name];
    return localized ? `${field}.${locale}` : field;
  }

  private sortClause(sortBy: SortBy, sortOrder: SortOrder, locale: Locale) {
    const field =
      sortBy === SortBy.Name ? `sort.name.${locale}` : yearCreatedStartField;

    // Undated / unnamed objects go last whichever way we sort.
    return [{[field]: {order: sortOrder, missing: '_last'}}];
  }

  private buildRequest(options: z.output<typeof searchOptionsSchema>) {
    const {locale} = options;

    const filter: Record<string, unknown>[] = scope(options.objectIds);

    for (const name of Object.keys(facetFields) as FacetName[]) {
      const values = options.filters?.[name] ?? [];
      // Each selected value is its own clause: selections within a facet are
      // ANDed, as upstream did.
      for (const value of values) {
        filter.push({term: {[this.facetField(name, locale)]: value}});
      }
    }

    const from = options.filters?.dateCreatedStart;
    const to = options.filters?.dateCreatedEnd;
    if (from !== undefined || to !== undefined) {
      // One query against the integer_range field. `intersects` returns every
      // object whose date range overlaps the years asked for, and a bound the
      // document leaves open counts as unbounded — which is what makes
      // "before 1887" answer a search for "from 1800".
      filter.push({
        range: {
          [dateCreatedField]: {
            ...(from !== undefined ? {gte: from} : {}),
            ...(to !== undefined ? {lte: to} : {}),
            relation: 'intersects',
          },
        },
      });
    }

    const aggregations: Record<string, unknown> = Object.fromEntries(
      (Object.keys(facetFields) as FacetName[]).map(name => [
        name,
        {terms: {field: this.facetField(name, locale), size: facetBucketSize}},
      ])
    );

    const query = options.chips
      ? {
          bool: {
            must: [chipsToQuery(options.chips, locale)],
            filter: scope(options.objectIds),
          },
        }
      : undefined;

    // The histogram of the date block (spec of 2026-12-12): the search without
    // its date chips, over all objects of the index, so choosing years never
    // wipes out the rest.
    if (options.chips) {
      aggregations.dating = {
        global: {},
        aggs: {
          inSearch: {
            filter: {
              bool: {
                must: [
                  chipsToQuery(
                    options.chips.filter(chip => chip.kind !== 'date'),
                    locale
                  ),
                ],
                filter: scope(options.objectIds),
              },
            },
            aggs: datingAggregations,
          },
        },
      };
    }

    return {
      track_total_hits: true,
      size: options.limit,
      from: options.offset,
      sort: this.sortClause(options.sortBy, options.sortOrder, locale),
      // Cards need id, name, first image and the publisher; the whole payload
      // is small enough that selecting inside it isn't worth the coupling.
      _source: ['id', 'object'],
      query: query
        ? query
        : {
            bool: {
              must: [
                {
                  simple_query_string: {
                    query: options.query,
                    fields: [`search.${locale}`],
                    default_operator: 'and',
                  },
                },
              ],
              filter,
            },
          },
      aggregations,
    };
  }

  private buildFilters(buckets: RawBucket[]): SearchResultFilter[] {
    return buckets.map(bucket => ({
      totalCount: bucket.doc_count,
      id: bucket.key,
      name: bucket.key,
    }));
  }

  private buildResult(
    options: z.output<typeof searchOptionsSchema>,
    response: RawSearchResponse
  ): HeritageObjectSearchResult {
    const {hits, aggregations} = response;

    return {
      totalCount: hits.total.value,
      offset: options.offset,
      limit: options.limit,
      sortBy: options.sortBy,
      sortOrder: options.sortOrder,
      heritageObjects: hits.hits.map(hit =>
        toHeritageObject(hit._source, options.locale)
      ),
      ...(aggregations.dating
        ? {
            dating: {
              decades: toYearCounts({
                buckets: addYearBuckets(
                  aggregations.dating.inSearch.decades.buckets,
                  aggregations.dating.inSearch.decadesByEnd?.h.buckets
                ),
              }),
              centuries: toYearCounts({
                buckets: addYearBuckets(
                  aggregations.dating.inSearch.centuries.buckets,
                  aggregations.dating.inSearch.centuriesByEnd?.h.buckets
                ),
              }),
              undated: aggregations.dating.inSearch.undated.doc_count,
            },
          }
        : {}),
      filters: {
        types: this.buildFilters(aggregations.types.buckets),
        subjects: this.buildFilters(aggregations.subjects.buckets),
        locations: this.buildFilters(aggregations.locations.buckets),
        materials: this.buildFilters(aggregations.materials.buckets),
        cultures: this.buildFilters(aggregations.cultures.buckets),
        placesDepicted: this.buildFilters(aggregations.placesDepicted.buckets),
        creators: this.buildFilters(aggregations.creators.buckets),
        publishers: this.buildFilters(aggregations.publishers.buckets),
        centuries: this.buildFilters(aggregations.centuries.buckets),
        decades: this.buildFilters(aggregations.decades.buckets),
        datePrecision: this.buildFilters(aggregations.datePrecision.buckets),
        dateOpenness: this.buildFilters(aggregations.dateOpenness.buckets),
      },
    };
  }

  // The values of the given facets whose term (the last link of its chain)
  // starts with the letters typed, ignoring case, with their counts over the
  // whole collection. For the suggestions while typing and for a facet name
  // typed before a colon.
  async facetValuesStartingWith(options: {
    facets: FacetName[];
    letters: string;
    locale: Locale;
    size?: number;
    objectIds?: string[];
  }): Promise<Partial<Record<FacetName, {key: string; doc_count: number}[]>>> {
    const letters = options.letters.replace(/[^\p{L}\p{N} ]/gu, '');
    if (letters === '') return {};
    const caseless = [...letters]
      .map(c =>
        c.toLowerCase() !== c.toUpperCase()
          ? `[${c.toLowerCase()}${c.toUpperCase()}]`
          : c === ' '
            ? ' '
            : c
      )
      .join('');
    const include = `(.*\\|)?${caseless}[^|]*`;
    const request = {
      size: 0,
      query: scoped(options.objectIds),
      aggregations: Object.fromEntries(
        options.facets.map(name => [
          name,
          {
            terms: {
              field: this.facetField(name, options.locale),
              size: options.size ?? 20,
              include,
            },
          },
        ])
      ),
    };
    const raw = (await this.client.search<unknown>(request)) as {
      aggregations?: Record<
        string,
        {buckets: {key: string; doc_count: number}[]}
      >;
    };
    return Object.fromEntries(
      Object.entries(raw.aggregations ?? {}).map(([name, agg]) => [
        name,
        agg.buckets.map(b => ({key: String(b.key), doc_count: b.doc_count})),
      ])
    );
  }

  // The terms directly below a term (a chain), with their counts over the
  // whole collection: listed under a match when a facet name is typed.
  async facetValuesUnder(options: {
    facet: FacetName;
    chain: string;
    locale: Locale;
    objectIds?: string[];
  }): Promise<{key: string; doc_count: number}[]> {
    const escaped = options.chain.replace(
      /[.?+*|{}[\]()"\\#@&<>~]/g,
      c => `\\${c}`
    );
    const raw = (await this.client.search<unknown>({
      size: 0,
      query: scoped(options.objectIds),
      aggregations: {
        under: {
          terms: {
            field: this.facetField(options.facet, options.locale),
            size: 20,
            include: `${escaped}\\|[^|]*`,
          },
        },
      },
    })) as {
      aggregations?: {under?: {buckets: {key: string; doc_count: number}[]}};
    };
    return (raw.aggregations?.under?.buckets ?? []).map(b => ({
      key: String(b.key),
      doc_count: b.doc_count,
    }));
  }

  // The documents of a search, for the download (spec agreed with the owner
  // on 2026-12-11): the same query and order as the results page, without
  // its facets. First the count; the documents only when there are no more
  // than max, in one request (10,000 is Elasticsearch's own window).
  async documentsForExport(
    options: SearchOptions & {max: number}
  ): Promise<{total: number; documents: ObjectDocument[] | undefined}> {
    const {max, ...rest} = options;
    const opts = searchOptionsSchema.parse(rest);
    const {query, sort} = this.buildRequest(opts);

    const counted = exportHitsSchema.parse(
      await this.client.search<unknown>({
        track_total_hits: true,
        size: 0,
        query,
      })
    );
    const total = counted.hits.total.value;
    if (total > max) return {total, documents: undefined};
    if (total === 0) return {total, documents: []};

    const fetched = exportHitsSchema.parse(
      await this.client.search<unknown>({
        track_total_hits: true,
        size: total,
        sort,
        _source: ['id', 'object', 'organization', 'events'],
        query,
      })
    );
    return {
      total,
      documents: fetched.hits.hits.map(hit =>
        objectDocumentSchema.parse(hit._source)
      ),
    };
  }

  // The ids of a search, to add them to a list (request 6, decided by the
  // owner on 2026-12-14): the same query as the results page, without its
  // facets. First the count; the ids only when no more than max, in one
  // request (10,000 is Elasticsearch's own window).
  async idsOfSearch(
    options: SearchOptions & {max: number}
  ): Promise<{total: number; ids: string[] | undefined}> {
    const {max, ...rest} = options;
    const opts = searchOptionsSchema.parse(rest);
    const {query} = this.buildRequest(opts);

    const counted = exportHitsSchema.parse(
      await this.client.search<unknown>({
        track_total_hits: true,
        size: 0,
        query,
      })
    );
    const total = counted.hits.total.value;
    if (total > max) return {total, ids: undefined};
    if (total === 0) return {total, ids: []};

    const fetched = z
      .object({
        hits: z.object({
          hits: z.array(z.object({_source: z.object({id: z.string()})})),
        }),
      })
      .parse(
        await this.client.search<unknown>({
          track_total_hits: true,
          size: total,
          _source: ['id'],
          query,
        })
      );
    return {total, ids: fetched.hits.hits.map(hit => hit._source.id)};
  }

  // Every id of a search, in pages of 10,000 in id order (a list's "remove
  // from list", spec of 2026-12-16): no limit, unlike idsOfSearch, which
  // takes one request and so stops at Elasticsearch's window.
  async allIdsOfSearch(options: SearchOptions): Promise<string[]> {
    const opts = searchOptionsSchema.parse(options);
    const {query} = this.buildRequest(opts);
    const pageSchema = z.object({
      hits: z.object({
        hits: z.array(
          z.object({
            _source: z.object({id: z.string()}),
            sort: z.array(z.string()),
          })
        ),
      }),
    });
    const ids: string[] = [];
    let after: string[] | undefined;
    for (;;) {
      const page = pageSchema.parse(
        await this.client.search<unknown>({
          size: allIdsPage,
          _source: ['id'],
          sort: [{id: 'asc'}],
          query,
          ...(after ? {search_after: after} : {}),
        })
      ).hits.hits;
      ids.push(...page.map(hit => hit._source.id));
      if (page.length < allIdsPage) return ids;
      after = page[page.length - 1].sort;
    }
  }

  // The time-and-place card (spec of 2026-12-14). Not built yet.
  async overviewPlaces(options: SearchOptions): Promise<{
    total: number;
    located: number;
    paths: {path: string; count: number}[];
    decades: {year: number; count: number}[];
  }> {
    const opts = searchOptionsSchema.parse(options);
    const {query} = this.buildRequest(opts);
    const field = this.facetField('locations', opts.locale);
    const raw = z
      .object({
        hits: z.object({total: z.object({value: z.number()})}),
        aggregations: z.object({
          paths: z.object({
            buckets: z.array(
              z.object({key: z.string(), doc_count: z.number()})
            ),
          }),
          located: z.object({doc_count: z.number()}),
          decades: z
            .object({
              buckets: z.array(
                z.object({key: z.number(), doc_count: z.number()})
              ),
            })
            .optional(),
          decadesByEnd: byEndSchema,
        }),
      })
      .parse(
        await this.client.search<unknown>({
          size: 0,
          track_total_hits: true,
          query,
          aggs: {
            paths: {terms: {field, size: facetBucketSize}},
            located: {filter: {exists: {field}}},
            // Plain counts per decade, for dividing the slider (owner,
            // 2026-12-14).
            decades: {
              histogram: {
                field: yearCreatedStartField,
                interval: 10,
                min_doc_count: 1,
              },
            },
            decadesByEnd: byEndYear(10),
          },
        })
      );
    return {
      total: raw.hits.total.value,
      located: raw.aggregations.located.doc_count,
      paths: raw.aggregations.paths.buckets.map(b => ({
        path: b.key,
        count: b.doc_count,
      })),
      decades: addYearBuckets(
        raw.aggregations.decades?.buckets ?? [],
        raw.aggregations.decadesByEnd?.h.buckets
      ).map(b => ({year: b.key, count: b.doc_count})),
    };
  }

  // Per millennium, per century and per decade of the start year, and per
  // year over
  // `years`: the counts per place one level below `level` and per museum
  // (spec of 2026-12-14). With `outside`, the paths outside the chosen place,
  // also how many objects have one of them.
  async overviewSteps(
    options: SearchOptions & {
      level: string | null;
      outside?: string[];
      years?: {from: number; to: number};
      period?: {from: number; to: number};
    }
  ): Promise<{
    millennia: OverviewStep[];
    decades: OverviewStep[];
    centuries: OverviewStep[];
    years: OverviewStep[];
    elsewhere: number;
    outsidePeriod: {before: number; after: number; noYear: number};
  }> {
    const {level, outside, years, period, ...rest} = options;
    const opts = searchOptionsSchema.parse(rest);
    const {query} = this.buildRequest(opts);
    const stepAggs = {
      places: {
        terms: {
          field: this.facetField('locations', opts.locale),
          include: childrenPattern(level),
          size: 1000,
        },
      },
      museums: {
        terms: {field: this.facetField('publishers', opts.locale), size: 200},
      },
    };
    const per = (interval: number) => ({
      histogram: {field: yearCreatedStartField, interval, min_doc_count: 1},
      aggs: stepAggs,
    });
    const buckets = z.object({
      buckets: z.array(
        z.object({
          key: z.number(),
          doc_count: z.number(),
          places: z.object({
            buckets: z.array(
              z.object({key: z.string(), doc_count: z.number()})
            ),
          }),
          museums: z.object({
            buckets: z.array(
              z.object({key: z.string(), doc_count: z.number()})
            ),
          }),
        })
      ),
    });
    const locationField = this.facetField('locations', opts.locale);
    const raw = z
      .object({
        aggregations: z.object({
          decades: buckets,
          centuries: buckets,
          millennia: buckets.optional(),
          years: z.object({y: buckets}).optional(),
          decadesByEnd: z.object({h: buckets}).optional(),
          centuriesByEnd: z.object({h: buckets}).optional(),
          millenniaByEnd: z.object({h: buckets}).optional(),
          yearsByEnd: z.object({h: buckets}).optional(),
          elsewhere: z.object({doc_count: z.number()}).optional(),
          before: z.object({doc_count: z.number()}).optional(),
          after: z.object({doc_count: z.number()}).optional(),
          noYear: z.object({doc_count: z.number()}).optional(),
        }),
      })
      .parse(
        await this.client.search<unknown>({
          size: 0,
          query,
          aggs: {
            decades: per(10),
            centuries: per(100),
            millennia: per(1000),
            // Objects with only an end year, at their end year (owner,
            // 2026-12-16).
            decadesByEnd: byEndYear(10, stepAggs),
            centuriesByEnd: byEndYear(100, stepAggs),
            millenniaByEnd: byEndYear(1000, stepAggs),
            ...(years === undefined
              ? {}
              : {
                  years: {
                    filter: {
                      range: {
                        [yearCreatedStartField]: {
                          gte: years.from,
                          lte: years.to,
                        },
                      },
                    },
                    aggs: {y: per(1)},
                  },
                  yearsByEnd: {
                    filter: {
                      bool: {
                        filter: [
                          endOnlyFilter,
                          {
                            range: {
                              [yearCreatedEndField]: {
                                gte: years.from,
                                lte: years.to,
                              },
                            },
                          },
                        ],
                      },
                    },
                    aggs: {
                      h: {
                        histogram: {
                          field: yearCreatedEndField,
                          interval: 1,
                          min_doc_count: 1,
                        },
                        aggs: stepAggs,
                      },
                    },
                  },
                }),
            // The search's objects off the slider's period (owner,
            // 2026-12-15): their year, the start year or else the end year
            // (2026-12-16), before or after it; or no year at all.
            ...(period === undefined
              ? {}
              : {
                  before: {filter: yearOutside('lt', period.from)},
                  after: {filter: yearOutside('gt', period.to)},
                  noYear: {
                    filter: {
                      bool: {
                        must_not: [
                          {exists: {field: yearCreatedStartField}},
                          {exists: {field: yearCreatedEndField}},
                        ],
                      },
                    },
                  },
                }),
            ...(outside && outside.length > 0
              ? {elsewhere: {filter: {terms: {[locationField]: outside}}}}
              : {}),
          },
        })
      );
    // A step's counts by start year plus those by end year.
    const merged = (
      start: z.infer<typeof buckets> | undefined,
      end: z.infer<typeof buckets> | undefined
    ): OverviewStep[] => {
      const byYear = new Map<number, OverviewStep>();
      for (const step of [
        ...(start ? toSteps(start) : []),
        ...(end ? toSteps(end) : []),
      ]) {
        const into = byYear.get(step.year);
        if (!into) {
          byYear.set(step.year, step);
          continue;
        }
        into.count += step.count;
        for (const p of step.places) {
          const q = into.places.find(x => x.path === p.path);
          if (q) q.count += p.count;
          else into.places.push(p);
        }
        for (const m of step.museums) {
          const q = into.museums.find(x => x.name === m.name);
          if (q) q.count += m.count;
          else into.museums.push(m);
        }
      }
      return [...byYear.values()].sort((a, b) => a.year - b.year);
    };
    const toSteps = (b: z.infer<typeof buckets>): OverviewStep[] =>
      b.buckets.map(x => ({
        year: Math.round(x.key),
        count: x.doc_count,
        places: x.places.buckets.map(p => ({path: p.key, count: p.doc_count})),
        museums: x.museums.buckets.map(m => ({
          name: m.key,
          count: m.doc_count,
        })),
      }));
    return {
      decades: merged(
        raw.aggregations.decades,
        raw.aggregations.decadesByEnd?.h
      ),
      centuries: merged(
        raw.aggregations.centuries,
        raw.aggregations.centuriesByEnd?.h
      ),
      millennia: merged(
        raw.aggregations.millennia,
        raw.aggregations.millenniaByEnd?.h
      ),
      years: merged(raw.aggregations.years?.y, raw.aggregations.yearsByEnd?.h),
      elsewhere: raw.aggregations.elsewhere?.doc_count ?? 0,
      outsidePeriod: {
        before: raw.aggregations.before?.doc_count ?? 0,
        after: raw.aggregations.after?.doc_count ?? 0,
        noYear: raw.aggregations.noYear?.doc_count ?? 0,
      },
    };
  }

  // The whole collection's counts by decade and century, for the scale of
  // the date slider (spec of 2026-12-12).
  // The scale of the date facet: the whole collection, or on a list's page
  // the list (spec of 2026-12-16).
  async collectionDating(options?: {objectIds?: string[]}): Promise<{
    decades: {year: number; count: number}[];
    centuries: {year: number; count: number}[];
  }> {
    const raw = z
      .object({
        aggregations: z.object({
          decades: yearBucketsSchema,
          centuries: yearBucketsSchema,
          decadesByEnd: byEndSchema,
          centuriesByEnd: byEndSchema,
        }),
      })
      .parse(
        await this.client.search<unknown>({
          size: 0,
          query: scoped(options?.objectIds),
          aggs: {
            decades: datingHistogram(10),
            centuries: datingHistogram(100),
            decadesByEnd: byEndYear(10),
            centuriesByEnd: byEndYear(100),
          },
        })
      );
    const a = raw.aggregations;
    return {
      decades: toYearCounts({
        buckets: addYearBuckets(a.decades.buckets, a.decadesByEnd?.h.buckets),
      }),
      centuries: toYearCounts({
        buckets: addYearBuckets(
          a.centuries.buckets,
          a.centuriesByEnd?.h.buckets
        ),
      }),
    };
  }

  async search(options?: SearchOptions) {
    const opts = searchOptionsSchema.parse(options ?? {});

    const searchRequest = this.buildRequest(opts);
    const rawResponse = await this.client.search<unknown>(searchRequest);
    const response = rawSearchResponseSchema.parse(rawResponse);

    return this.buildResult(opts, response);
  }
}
