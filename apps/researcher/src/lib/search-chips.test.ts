import {describe, expect, it} from '@jest/globals';
import {Chip, chipsFromLegacy, chipsToParam} from '@p-322/api';
import {
  chipsFromSearchParams,
  facetSelection,
  toggleFacetValue,
} from './search-chips';

// The page address and the facet column, mapped onto the chips (agreed with
// the owner on 2026-12-08: chips coded in ?q=, addresses from before the
// chips keep working, ticking a facet adds a chip).

const botswana = {
  id: 'Africa|Sub-Saharan Africa|Southern Africa|Botswana',
  name: 'Botswana',
};
const suriname = {
  id: 'Americas|Latin America and the Caribbean|South America|Suriname',
  name: 'Suriname',
};

const place = (term: {id: string; name: string}, negated = false): Chip => ({
  kind: 'term',
  facet: 'locations',
  ...term,
  excluded: [],
  join: 'and',
  negated,
});
const text = (t: string): Chip => ({
  kind: 'text',
  text: t,
  join: 'and',
  negated: false,
});

describe('the chips a results page searches with', () => {
  it('come from ?q=', () => {
    const chips = [place(botswana), text('hoed')];
    expect(chipsFromSearchParams({q: chipsToParam(chips)})).toEqual(chips);
  });

  it('an address from before the chips searches what it searched', () => {
    expect(
      chipsFromSearchParams({
        query: 'hoed | pijl',
        locations: [botswana.id, suriname.id],
        dateCreatedStart: '1850',
        dateCreatedEnd: '1900',
      })
    ).toEqual(
      chipsFromLegacy({
        query: 'hoed | pijl',
        filters: {
          locations: [botswana.id, suriname.id],
          dateCreatedStart: 1850,
          dateCreatedEnd: 1900,
        },
      })
    );
  });

  it('one value for a facet comes as a string, not a list', () => {
    expect(chipsFromSearchParams({locations: botswana.id})).toEqual([
      place(botswana),
    ]);
  });

  it('?q= and old parameters together: the chips first, then the old ones', () => {
    expect(
      chipsFromSearchParams({
        q: chipsToParam([text('hoed')]),
        locations: botswana.id,
      })
    ).toEqual([text('hoed'), place(botswana)]);
  });

  it('no parameters: no chips', () => {
    expect(chipsFromSearchParams({})).toEqual([]);
  });
});

describe('the facet column', () => {
  it('shows ticked the terms of the chips, not those set to "is not"', () => {
    expect(
      facetSelection([place(botswana), place(suriname, true), text('hoed')])
    ).toEqual({locations: [botswana.id]});
  });

  it('ticking adds the term as a chip at the end, joined by AND', () => {
    expect(toggleFacetValue([text('hoed')], 'locations', botswana)).toEqual([
      text('hoed'),
      place(botswana),
    ]);
  });

  it('unticking removes its chip', () => {
    expect(
      toggleFacetValue([place(botswana), text('hoed')], 'locations', botswana)
    ).toEqual([text('hoed')]);
  });
});
