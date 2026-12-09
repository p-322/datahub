import {describe, expect, it} from '@jest/globals';
import {Chip, chipsToQuery, inventorySortKey} from './chips';

// The search the chips send to Elasticsearch. Read left to right: each chip
// joins everything before it (decided by the owner on 2026-12-08). Field names
// are those of the index (devops/terraform/servers/voyager/elasticsearch/
// objects.json) and of the searcher's facets.

const base = {join: 'and' as const, negated: false};

const text = (
  t: string,
  join: 'and' | 'or' = 'and',
  negated = false
): Chip => ({
  kind: 'text',
  text: t,
  join,
  negated,
});

const sqs = (t: string) => ({
  simple_query_string: {
    query: t,
    fields: ['search.nl'],
    default_operator: 'and',
  },
});

const botswana = 'Africa|Sub-Saharan Africa|Southern Africa|Botswana';
const kalahari = `${botswana}|Kalahari Desert`;

const should = (...clauses: unknown[]) => ({
  bool: {should: clauses, minimum_should_match: 1},
});

describe('joining chips', () => {
  it('no chips: every object', () => {
    expect(chipsToQuery([], 'nl')).toEqual({match_all: {}});
  });

  it('one text chip searches the field of the interface language', () => {
    expect(chipsToQuery([text('hoed')], 'nl')).toEqual(sqs('hoed'));
  });

  it('AND', () => {
    expect(chipsToQuery([text('hoed'), text('pijl')], 'nl')).toEqual({
      bool: {must: [sqs('hoed'), sqs('pijl')]},
    });
  });

  it('OR', () => {
    expect(chipsToQuery([text('hoed'), text('pijl', 'or')], 'nl')).toEqual(
      should(sqs('hoed'), sqs('pijl'))
    );
  });

  it('left to right: (hoed OR pijl) AND suriname', () => {
    expect(
      chipsToQuery([text('hoed'), text('pijl', 'or'), text('suriname')], 'nl')
    ).toEqual({
      bool: {must: [should(sqs('hoed'), sqs('pijl')), sqs('suriname')]},
    });
  });

  it('the order is part of the search: (hoed AND suriname) OR pijl', () => {
    expect(
      chipsToQuery([text('hoed'), text('suriname'), text('pijl', 'or')], 'nl')
    ).toEqual(
      should({bool: {must: [sqs('hoed'), sqs('suriname')]}}, sqs('pijl'))
    );
  });

  it('AND NOT', () => {
    expect(
      chipsToQuery([text('hoed'), text('suriname', 'and', true)], 'nl')
    ).toEqual({bool: {must: [sqs('hoed')], must_not: [sqs('suriname')]}});
  });

  it('OR NOT', () => {
    expect(
      chipsToQuery([text('hoed'), text('suriname', 'or', true)], 'nl')
    ).toEqual(should(sqs('hoed'), {bool: {must_not: [sqs('suriname')]}}));
  });

  it('a first chip set to "is not"', () => {
    expect(chipsToQuery([text('hoed', 'and', true)], 'nl')).toEqual({
      bool: {must_not: [sqs('hoed')]},
    });
  });

  it("the first chip's join is ignored", () => {
    expect(chipsToQuery([text('hoed', 'or')], 'nl')).toEqual(sqs('hoed'));
  });
});

describe('term chips', () => {
  const entry = (id: string, excluded: string[] = []) => ({
    id,
    name: id.split('|').pop(),
    excluded: excluded.map(e => ({id: e, name: e.split('|').pop()})),
  });
  const term = (facet: string, id: string, excluded: string[] = []): Chip =>
    ({
      kind: 'term',
      facet,
      terms: [entry(id, excluded)],
      match: 'any',
      ...base,
    }) as Chip;

  // One chip holding several terms of a facet (decided by the owner on
  // 2026-12-09).
  const indonesia = 'Asia|South-eastern Asia|Indonesia';
  const several = (match: 'any' | 'all', negated = false): Chip =>
    ({
      kind: 'term',
      facet: 'locations',
      terms: [entry(botswana, [kalahari]), entry(indonesia)],
      match,
      join: 'and',
      negated,
    }) as Chip;
  const field = 'facets.locationsCreatedPath.nl';
  const botswanaWithout = {
    bool: {
      must: [{term: {[field]: botswana}}],
      must_not: [{term: {[field]: kalahari}}],
    },
  };

  it('"one of these": any of its terms', () => {
    expect(chipsToQuery([several('any')], 'nl')).toEqual(
      should(botswanaWithout, {term: {[field]: indonesia}})
    );
  });

  it('"all of these": every one of its terms', () => {
    expect(chipsToQuery([several('all')], 'nl')).toEqual({
      bool: {must: [botswanaWithout, {term: {[field]: indonesia}}]},
    });
  });

  it('"is not" leaves out what the whole chip finds', () => {
    expect(chipsToQuery([several('any', true)], 'nl')).toEqual({
      bool: {must_not: [should(botswanaWithout, {term: {[field]: indonesia}})]},
    });
  });

  it('finds the term and everything under it, as ticking it in the facet does', () => {
    expect(chipsToQuery([term('locations', botswana)], 'nl')).toEqual({
      term: {'facets.locationsCreatedPath.nl': botswana},
    });
  });

  it('leaves out an unticked narrower term', () => {
    expect(
      chipsToQuery([term('locations', botswana, [kalahari])], 'nl')
    ).toEqual({
      bool: {
        must: [{term: {'facets.locationsCreatedPath.nl': botswana}}],
        must_not: [{term: {'facets.locationsCreatedPath.nl': kalahari}}],
      },
    });
  });

  it.each([
    ['types', 'facets.typesPath.en'],
    ['subjects', 'facets.subjectsPath.en'],
    ['materials', 'facets.materialsPath.en'],
    ['cultures', 'facets.culturesPath.en'],
    ['placesDepicted', 'facets.placesDepicted.en'],
    ['creators', 'facets.creators'],
    ['publishers', 'facets.publisher.en'],
    ['centuries', 'facets.centuries'],
    ['decades', 'facets.decades'],
  ])('%s searches %s, the field its facet counts on', (facet, field) => {
    expect(chipsToQuery([term(facet, 'x')], 'en')).toEqual({
      term: {[field]: 'x'},
    });
  });

  it('two places joined by OR: OR within one facet', () => {
    const indonesia = 'Asia|South-eastern Asia|Indonesia';
    expect(
      chipsToQuery(
        [
          term('locations', botswana),
          {...term('locations', indonesia), join: 'or'} as Chip,
        ],
        'nl'
      )
    ).toEqual(
      should(
        {term: {'facets.locationsCreatedPath.nl': botswana}},
        {term: {'facets.locationsCreatedPath.nl': indonesia}}
      )
    );
  });
});

describe('date chips', () => {
  const date = (fields: Record<string, unknown>): Chip =>
    ({
      kind: 'date',
      within: 'partly',
      openDates: true,
      uncertainDates: true,
      ...base,
      ...fields,
    }) as Chip;

  // The clause today's search sends for "from 1850 to 1900"
  // (packages/api/src/objects/searcher.ts). The defaults must send exactly
  // this, so nothing found today disappears.
  const todays = {
    range: {
      'facets.dateCreated': {gte: 1850, lte: 1900, relation: 'intersects'},
    },
  };

  it("the defaults are today's search", () => {
    expect(chipsToQuery([date({from: 1850, to: 1900})], 'nl')).toEqual(todays);
  });

  it('an open side is left out', () => {
    expect(chipsToQuery([date({to: 1887})], 'nl')).toEqual({
      range: {'facets.dateCreated': {lte: 1887, relation: 'intersects'}},
    });
  });

  it('entirely within the years', () => {
    expect(
      chipsToQuery([date({from: 1850, to: 1900, within: 'entirely'})], 'nl')
    ).toEqual({
      range: {'facets.dateCreated': {gte: 1850, lte: 1900, relation: 'within'}},
    });
  });

  it('without open datings', () => {
    expect(
      chipsToQuery([date({from: 1850, to: 1900, openDates: false})], 'nl')
    ).toEqual({
      bool: {
        must: [todays],
        must_not: [
          {
            terms: {
              'facets.dateOpenness': ['openStart', 'openEnd', 'unbounded'],
            },
          },
        ],
      },
    });
  });

  it('without uncertain and approximate datings', () => {
    expect(
      chipsToQuery([date({from: 1850, to: 1900, uncertainDates: false})], 'nl')
    ).toEqual({
      bool: {
        must: [todays],
        must_not: [
          {
            terms: {
              'facets.dateQualifier': [
                'approximate',
                'uncertain',
                'approximateAndUncertain',
              ],
            },
          },
        ],
      },
    });
  });

  it('"around" searches the widened years it holds', () => {
    expect(
      chipsToQuery([date({from: 1886, to: 1888, around: '1887'})], 'nl')
    ).toEqual({
      range: {
        'facets.dateCreated': {gte: 1886, lte: 1888, relation: 'intersects'},
      },
    });
  });
});

describe('a range of inventory numbers', () => {
  it('searches the padded sort key the pipelines write', () => {
    expect(
      chipsToQuery(
        [{kind: 'inventoryRange', from: 'RV-100', to: 'RV-200', ...base}],
        'nl'
      )
    ).toEqual({
      range: {
        'sort.identifier': {
          gte: inventorySortKey('RV-100'),
          lte: inventorySortKey('RV-200'),
        },
      },
    });
  });
});
