import {describe, expect, it} from '@jest/globals';
import {
  Chip,
  chipsFromLegacy,
  chipsFromParam,
  chipsToParam,
  ChipFacet,
  ChipTerm,
  defaultMatch,
  inventorySortKey,
  mergeChips,
  moveChip,
} from './chips';

describe('the sort key of an inventory number', () => {
  // The rule agreed for the pipelines on 2026-12-08: lower case, every run of
  // digits padded with zeros to 10. The longest run in the exports is 8.
  it('pads every run of digits and lowers the case', () => {
    expect(inventorySortKey('TM-0-10')).toBe('tm-0000000000-0000000010');
  });

  it.each([
    ['TM-0-2', 'TM-0-10'],
    ['RV-200', 'RV-1000'],
    ['RV-360-959-16', 'RV-360-1000-1'],
    ['NG-1988-30-D-39-1', 'NG-1992-4-3-34'],
  ])('%s sorts before %s', (a, b) => {
    expect(inventorySortKey(a) < inventorySortKey(b)).toBe(true);
  });

  it('ignores case', () => {
    expect(inventorySortKey('WM-m12')).toBe(inventorySortKey('wm-M12'));
  });
});

const text = (t: string, join: 'and' | 'or' = 'and'): Chip => ({
  kind: 'text',
  text: t,
  join,
  negated: false,
});

describe('dragging a chip', () => {
  // Agreed on 2026-12-08: a chip keeps its own join; the chip that loses
  // first place had none, and gets AND.
  it("keeps each chip's join and gives the old first chip AND", () => {
    const chips = [text('suriname'), text('indonesia', 'or'), text('hoed')];
    expect(moveChip(chips, 2, 0)).toEqual([
      text('hoed'),
      text('suriname', 'and'),
      text('indonesia', 'or'),
    ]);
  });

  it('a chip that comes to the front keeps its join, unused there', () => {
    const chips = [text('suriname'), text('indonesia', 'or')];
    expect(moveChip(chips, 1, 0)).toEqual([
      text('indonesia', 'or'),
      text('suriname'),
    ]);
  });

  it('does not change the chips it was given', () => {
    const chips = [text('a'), text('b', 'or')];
    moveChip(chips, 1, 0);
    expect(chips).toEqual([text('a'), text('b', 'or')]);
  });
});

describe('the chips in the page address', () => {
  const botswana = 'Africa|Sub-Saharan Africa|Southern Africa|Botswana';
  const every: Chip[] = [
    text('hoed'),
    {kind: 'text', text: '"TM-0-1"', join: 'or', negated: true},
    {
      kind: 'term',
      facet: 'locations',
      terms: [
        {
          id: botswana,
          name: 'Botswana',
          excluded: [
            {id: `${botswana}|Kalahari Desert`, name: 'Kalahari Desert'},
          ],
        },
        {
          id: 'Asia|South-eastern Asia|Indonesia',
          name: 'Indonesia',
          excluded: [],
        },
      ],
      match: 'any',
      join: 'and',
      negated: false,
    },
    {
      kind: 'date',
      from: 1886,
      to: 1888,
      around: '1887',
      within: 'entirely',
      openDates: false,
      uncertainDates: true,
      join: 'and',
      negated: false,
    },
    {
      kind: 'inventoryRange',
      from: 'RV-100',
      to: 'RV-200',
      join: 'or',
      negated: false,
    },
  ];

  it('come back as they went in, order and all', () => {
    expect(chipsFromParam(chipsToParam(every))).toEqual(every);
  });

  // A search bookmarked before the chips searched the text and the ticked
  // facet values together. It must find the same objects, so the text stays
  // one chip, exactly as typed.
  it('an address from before the chips searches what it searched', () => {
    expect(
      chipsFromLegacy({
        query: '(hoed | pijl) + suriname',
        filters: {locations: [botswana]},
      })
    ).toEqual([
      {
        kind: 'term',
        facet: 'locations',
        terms: [{id: botswana, name: 'Botswana', excluded: []}],
        match: 'any',
        join: 'and',
        negated: false,
      },
      {
        kind: 'text',
        text: '(hoed | pijl) + suriname',
        join: 'and',
        negated: false,
      },
    ]);
  });
});

describe('an address from before the chips with several values in a facet', () => {
  // The searcher then ANDed the values within a facet. One chip holds them,
  // with "all of these", so the link finds what it found.
  it('becomes one chip, "all of these"', () => {
    const botswana = 'Africa|Sub-Saharan Africa|Southern Africa|Botswana';
    const indonesia = 'Asia|South-eastern Asia|Indonesia';
    expect(
      chipsFromLegacy({filters: {locations: [botswana, indonesia]}})
    ).toEqual([
      {
        kind: 'term',
        facet: 'locations',
        terms: [
          {id: botswana, name: 'Botswana', excluded: []},
          {id: indonesia, name: 'Indonesia', excluded: []},
        ],
        match: 'all',
        join: 'and',
        negated: false,
      },
    ]);
  });
});

describe('an address shared before 2026-12-09', () => {
  // Its chips hold one term each, as the chips did then. They are read as
  // chips holding that one term, so the link keeps finding what it found.
  it('is read as chips of one term each', () => {
    const botswana = 'Africa|Sub-Saharan Africa|Southern Africa|Botswana';
    const before = [
      {
        kind: 'term',
        facet: 'locations',
        id: botswana,
        name: 'Botswana',
        excluded: [
          {id: `${botswana}|Kalahari Desert`, name: 'Kalahari Desert'},
        ],
        join: 'and',
        negated: false,
      },
      {kind: 'text', text: 'hoed', join: 'or', negated: false},
    ];
    expect(chipsFromParam(chipsToParam(before as never))).toEqual([
      {
        kind: 'term',
        facet: 'locations',
        terms: [
          {
            id: botswana,
            name: 'Botswana',
            excluded: [
              {id: `${botswana}|Kalahari Desert`, name: 'Kalahari Desert'},
            ],
          },
        ],
        match: 'any',
        join: 'and',
        negated: false,
      },
      {kind: 'text', text: 'hoed', join: 'or', negated: false},
    ]);
  });
});

describe('one chip per facet (decided by the owner on 2026-12-09)', () => {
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
  const chip = (
    entries: {term: ChipTerm; excluded?: ChipTerm[]}[],
    options: {
      match?: 'any' | 'all';
      join?: 'and' | 'or';
      negated?: boolean;
      facet?: ChipFacet;
    } = {}
  ): Chip => ({
    kind: 'term',
    facet: options.facet ?? 'locations',
    terms: entries.map(({term, excluded = []}) => ({...term, excluded})),
    match: options.match ?? 'any',
    join: options.join ?? 'and',
    negated: options.negated ?? false,
  });

  it.each([
    ['materials', 'all'],
    ['subjects', 'all'],
    ['locations', 'any'],
    ['placesDepicted', 'any'],
    ['cultures', 'any'],
    ['types', 'any'],
    ['publishers', 'any'],
    ['centuries', 'any'],
    ['decades', 'any'],
    ['datePrecision', 'any'],
    ['dateOpenness', 'any'],
    ['creators', 'any'],
  ])('%s starts as "%s of these"', (facet, match) => {
    expect(defaultMatch(facet as ChipFacet)).toBe(match);
  });

  it('a term of a facet that has a chip goes into it', () => {
    expect(
      mergeChips(
        [chip([{term: suriname}]), text('hoed')],
        [chip([{term: indonesia}])]
      )
    ).toEqual([chip([{term: suriname}, {term: indonesia}]), text('hoed')]);
  });

  it('added with OR, the chip becomes "one of these"', () => {
    expect(
      mergeChips(
        [chip([{term: suriname}], {match: 'all'})],
        [chip([{term: indonesia}], {join: 'or'})]
      )
    ).toEqual([chip([{term: suriname}, {term: indonesia}], {match: 'any'})]);
  });

  it('added with AND, the chip keeps its inner join', () => {
    expect(
      mergeChips([chip([{term: suriname}])], [chip([{term: indonesia}])])
    ).toEqual([chip([{term: suriname}, {term: indonesia}], {match: 'any'})]);
  });

  it('a term above one in the chip takes it in', () => {
    expect(
      mergeChips([chip([{term: paramaribo}])], [chip([{term: suriname}])])
    ).toEqual([chip([{term: suriname}])]);
  });

  it('a term the chip already covers changes nothing', () => {
    expect(
      mergeChips([chip([{term: suriname}])], [chip([{term: paramaribo}])])
    ).toEqual([chip([{term: suriname}])]);
  });

  it('a term the chip leaves out is taken back in', () => {
    expect(
      mergeChips(
        [chip([{term: suriname, excluded: [paramaribo]}])],
        [chip([{term: paramaribo}])]
      )
    ).toEqual([chip([{term: suriname}])]);
  });

  it('"is not" for a term under one in the chip leaves it out', () => {
    expect(
      mergeChips(
        [chip([{term: suriname}])],
        [chip([{term: paramaribo}], {negated: true})]
      )
    ).toEqual([chip([{term: suriname, excluded: [paramaribo]}])]);
  });

  it('"is not" for another term is a chip of its own', () => {
    expect(
      mergeChips(
        [chip([{term: suriname}])],
        [chip([{term: indonesia}], {negated: true})]
      )
    ).toEqual([
      chip([{term: suriname}]),
      chip([{term: indonesia}], {negated: true}),
    ]);
  });

  it('text and dates are added at the end, never merged', () => {
    expect(mergeChips([text('hoed')], [text('pijl', 'or')])).toEqual([
      text('hoed'),
      text('pijl', 'or'),
    ]);
  });
});
