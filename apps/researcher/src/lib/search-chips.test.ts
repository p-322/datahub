import {describe, expect, it} from '@jest/globals';
import {Chip, chipsFromLegacy, chipsFromParam, chipsToParam} from '@p-322/api';
import type {ChipTerm} from '@p-322/api/src/search-chips/chips';
import {
  chipsFilterTransform,
  chipsFromSearchParams,
  facetSelection,
  facetTickState,
  filtersFromChips,
  toggleFacetValue,
} from './search-chips';

// The page address and the facet column, mapped onto the chips (agreed with
// the owner on 2026-12-08: chips coded in ?q=, addresses from before the
// chips keep working, ticking a facet adds a chip; on 2026-12-09: one chip
// per facet, and the facet tree shows what the chips hold).

const botswana: ChipTerm = {
  id: 'Africa|Sub-Saharan Africa|Southern Africa|Botswana',
  name: 'Botswana',
};
const kalahari: ChipTerm = {
  id: `${botswana.id}|Kalahari Desert`,
  name: 'Kalahari Desert',
};
const suriname: ChipTerm = {
  id: 'Americas|Latin America and the Caribbean|South America|Suriname',
  name: 'Suriname',
};
const paramaribo: ChipTerm = {
  id: `${suriname.id}|Distrikt Paramaribo`,
  name: 'Distrikt Paramaribo',
};
const indonesia: ChipTerm = {
  id: 'Asia|South-eastern Asia|Indonesia',
  name: 'Indonesia',
};

const places = (
  entries: (ChipTerm | {term: ChipTerm; excluded: ChipTerm[]})[],
  options: {match?: 'any' | 'all'; negated?: boolean} = {}
): Chip => ({
  kind: 'term',
  facet: 'locations',
  terms: entries.map(e =>
    'term' in e ? {...e.term, excluded: e.excluded} : {...e, excluded: []}
  ),
  match: options.match ?? 'any',
  join: 'and',
  negated: options.negated ?? false,
});
const text = (t: string): Chip => ({
  kind: 'text',
  text: t,
  join: 'and',
  negated: false,
});

describe('the chips a results page searches with', () => {
  it('come from ?q=', () => {
    const chips = [places([botswana, suriname]), text('hoed')];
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
      places([botswana]),
    ]);
  });

  it('?q= and old parameters together: the chips first, then the old ones', () => {
    expect(
      chipsFromSearchParams({
        q: chipsToParam([text('hoed')]),
        locations: botswana.id,
      })
    ).toEqual([text('hoed'), places([botswana])]);
  });

  it('the ticked values the address repeats are not added twice', () => {
    const chips = [places([botswana, suriname])];
    expect(
      chipsFromSearchParams({
        q: chipsToParam(chips),
        locations: [botswana.id, suriname.id],
      })
    ).toEqual(chips);
  });

  it('no parameters: no chips, so every object is shown', () => {
    expect(chipsFromSearchParams({})).toEqual([]);
  });
});

describe('the facet tree shows what the chips hold', () => {
  const chips = [
    places([{term: suriname, excluded: [paramaribo]}, botswana]),
    places([indonesia], {negated: true}),
  ];

  it.each([
    ['a term of a chip', suriname, 'ticked'],
    ['a term below one, taken in', kalahari, 'covered'],
    ['a term below one, left out', paramaribo, 'excluded'],
    ['a term of an "is not" chip', indonesia, 'struck'],
    [
      'a term below one of an "is not" chip',
      {id: `${indonesia.id}|Java`, name: 'Java'},
      'struck',
    ],
    [
      'a term the chips do not hold',
      {id: 'Africa|Northern Africa|Egypt', name: 'Egypt'},
      'none',
    ],
  ])('%s: %s', (_, term, state) => {
    expect(facetTickState(chips, 'locations', term.id)).toBe(state);
  });

  it('another facet holds nothing', () => {
    expect(facetTickState(chips, 'placesDepicted', suriname.id)).toBe('none');
  });

  it('the ticks the search state keeps are the terms of the chips, not those set to "is not"', () => {
    expect(facetSelection(chips)).toEqual({
      locations: [suriname.id, botswana.id],
    });
  });
});

describe('ticking and unticking in the facet tree', () => {
  it('ticking a term adds it to the chip of its facet', () => {
    expect(
      toggleFacetValue(
        [places([suriname]), text('hoed')],
        'locations',
        indonesia
      )
    ).toEqual([places([suriname, indonesia]), text('hoed')]);
  });

  it('ticking a term of a facet without a chip adds a chip at the end', () => {
    expect(toggleFacetValue([text('hoed')], 'locations', botswana)).toEqual([
      text('hoed'),
      places([botswana]),
    ]);
  });

  it('ticking a term above one in the chip takes it in', () => {
    expect(
      toggleFacetValue([places([paramaribo])], 'locations', suriname)
    ).toEqual([places([suriname])]);
  });

  it('unticking one of two terms leaves the other', () => {
    expect(
      toggleFacetValue([places([suriname, indonesia])], 'locations', suriname)
    ).toEqual([places([indonesia])]);
  });

  it('unticking the last term removes the chip', () => {
    expect(
      toggleFacetValue(
        [places([botswana]), text('hoed')],
        'locations',
        botswana
      )
    ).toEqual([text('hoed')]);
  });

  it('unticking a term the chip takes in leaves it out', () => {
    expect(
      toggleFacetValue([places([suriname])], 'locations', paramaribo)
    ).toEqual([places([{term: suriname, excluded: [paramaribo]}])]);
  });

  it('ticking a term left out takes it back in', () => {
    expect(
      toggleFacetValue(
        [places([{term: suriname, excluded: [paramaribo]}])],
        'locations',
        paramaribo
      )
    ).toEqual([places([suriname])]);
  });

  it('a click on a struck term takes it out of the "is not" chip', () => {
    expect(
      toggleFacetValue(
        [places([indonesia], {negated: true}), text('hoed')],
        'locations',
        indonesia
      )
    ).toEqual([text('hoed')]);
  });
});

describe('the search state', () => {
  it('a tick in the facet column goes into the chip, and the column follows', () => {
    const before = filtersFromChips([places([suriname])]);
    const after = chipsFilterTransform(before, 'locations', [
      suriname.id,
      indonesia.id,
    ]);
    expect(chipsFromParam(after.q as string)).toEqual([
      places([suriname, indonesia]),
    ]);
    expect(after.locations).toEqual([suriname.id, indonesia.id]);
  });

  it('a click on a term the chip takes in leaves it out', () => {
    // The tree shows Paramaribo ticked because Suriname takes it in. The
    // click adds it to the list the facet sends, and it is meant as unticking.
    const before = filtersFromChips([places([suriname])]);
    const after = chipsFilterTransform(before, 'locations', [
      suriname.id,
      paramaribo.id,
    ]);
    expect(chipsFromParam(after.q as string)).toEqual([
      places([{term: suriname, excluded: [paramaribo]}]),
    ]);
    expect(after.locations).toEqual([suriname.id]);
  });

  it('clearing every filter leaves no chips, so every object is shown', () => {
    const before = filtersFromChips([places([suriname]), text('hoed')]);
    const after = chipsFilterTransform(before, 'q', undefined);
    expect(after.q).toBeUndefined();
    expect(after.locations).toEqual([]);
  });
});
