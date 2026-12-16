import {describe, expect, it} from '@jest/globals';
import {Chip, ChipFacet, readTypedInput, ChipTerm} from './chips';

// What Enter does with the text in the search field. Agreed with the owner on
// 2026-12-08: everything typed becomes chips, read left to right; a facet
// named before a colon is looked up as a term; ranges and dates are typed in
// the same field.
//
// The place chains are as the index holds them: Suriname and Indonesia from
// the export of 26 November, Botswana and the Kalahari Desert from the
// Colonial Collections site on 8 December.

const suriname: ChipTerm = {
  id: 'Americas|Latin America and the Caribbean|South America|Suriname',
  name: 'Suriname',
};
const indonesia: ChipTerm = {
  id: 'Asia|South-eastern Asia|Indonesia',
  name: 'Indonesia',
};
const botswana: ChipTerm = {
  id: 'Africa|Sub-Saharan Africa|Southern Africa|Botswana',
  name: 'Botswana',
};
const kalahari: ChipTerm = {
  id: 'Africa|Sub-Saharan Africa|Southern Africa|Botswana|Kalahari Desert',
  name: 'Kalahari Desert',
};

// From the site on 2026-12-09.
const paramaribo: ChipTerm = {
  id: `${suriname.id}|Distrikt Paramaribo`,
  name: 'Distrikt Paramaribo',
};
// Made up, to test the chips of other facets.
const hats: ChipTerm = {id: 'costume|headgear|hats', name: 'hats'};
const wood: ChipTerm = {id: 'materials|wood', name: 'wood'};
const silver: ChipTerm = {id: 'materials|metal|silver', name: 'silver'};

const terms: Partial<Record<ChipFacet, ChipTerm[]>> = {
  locations: [suriname, indonesia, botswana, kalahari, paramaribo],
  types: [hats],
  materials: [wood, silver],
};

// The lookup's contract: terms whose name equals or starts with the text,
// ignoring case.
async function findTerms(facet: ChipFacet, text: string) {
  return (terms[facet] ?? []).filter(term =>
    term.name.toLowerCase().startsWith(text.toLowerCase())
  );
}

const read = (input: string) => readTypedInput(input, {findTerms});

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

const place = (
  term: ChipTerm,
  join: 'and' | 'or' = 'and',
  excluded: ChipTerm[] = []
): Chip => ({
  kind: 'term',
  facet: 'locations',
  terms: [{...term, excluded}],
  match: 'any',
  join,
  negated: false,
});

// One chip holding several terms of one facet (decided by the owner on
// 2026-12-09).
const chip = (
  facet: ChipFacet,
  entries: ChipTerm[],
  match: 'any' | 'all',
  negated = false
): Chip => ({
  kind: 'term',
  facet,
  terms: entries.map(t => ({...t, excluded: []})),
  match,
  join: 'and',
  negated,
});

const date = (fields: Record<string, unknown>): Chip =>
  ({
    kind: 'date',
    within: 'partly',
    openDates: true,
    uncertainDates: true,
    join: 'and',
    negated: false,
    ...fields,
  }) as Chip;

describe('words', () => {
  it.each([
    ['one word', 'surin', [text('surin')]],
    [
      'two words, each a chip joined by AND',
      'hoed pijl',
      [text('hoed'), text('pijl')],
    ],
    [
      'a phrase stays one chip',
      '"gevlochten hoed"',
      [text('"gevlochten hoed"')],
    ],
    [
      'words in quotes stay one chip',
      '"the netherlands"',
      [text('"the netherlands"')],
    ],
    [
      'OR inside a phrase is part of it',
      '"bow or arrow"',
      [text('"bow or arrow"')],
    ],
    // Measured on 2026-12-08: loose pieces of TM-0-1 found 43 objects, the
    // phrase found the one.
    ['an inventory number becomes a phrase', 'TM-0-1', [text('"TM-0-1"')]],
    // A Bronbeek number from the export: slashes, but not a date.
    [
      'a number with slashes is not a date',
      '2017/03/21-2-2/83',
      [text('"2017/03/21-2-2/83"')],
    ],
    ['an unknown facet name is text', 'colour:red', [text('colour:red')]],
  ])('%s', async (_case, input, chips) => {
    expect(await read(input)).toEqual({chips});
  });
});

describe('joins, read left to right', () => {
  it.each([
    ['OR', 'hoed OR pijl', [text('hoed'), text('pijl', 'or')]],
    ['or in lower case', 'hoed or pijl', [text('hoed'), text('pijl', 'or')]],
    ['Or in mixed case', 'hoed Or pijl', [text('hoed'), text('pijl', 'or')]],
    ['and in lower case', 'hoed and pijl', [text('hoed'), text('pijl')]],
    [
      'not in lower case',
      'hoed not suriname',
      [text('hoed'), text('suriname', 'and', true)],
    ],
    ['|', 'hoed | pijl', [text('hoed'), text('pijl', 'or')]],
    ['NOT', 'hoed NOT suriname', [text('hoed'), text('suriname', 'and', true)]],
    ['-', 'hoed -suriname', [text('hoed'), text('suriname', 'and', true)]],
    [
      'no brackets: left to right, not AND first',
      'hoed OR pijl AND suriname',
      [text('hoed'), text('pijl', 'or'), text('suriname')],
    ],
    [
      'a bracketed group at the front',
      '(hoed | pijl) + suriname',
      [text('hoed'), text('pijl', 'or'), text('suriname')],
    ],
    [
      'a bracketed group at the end is put first',
      'suriname + (hoed | pijl)',
      [text('hoed'), text('pijl', 'or'), text('suriname')],
    ],
    [
      'two groups joined cannot be read left to right: one chip, as typed',
      '(hoed + suriname) | (pijl + indonesia)',
      [text('(hoed + suriname) | (pijl + indonesia)')],
    ],
  ])('%s', async (_case, input, chips) => {
    expect(await read(input)).toEqual({chips});
  });
});

describe('a facet named before a colon', () => {
  it('becomes the term, as ticking it in the facet does', async () => {
    expect(await read('placeMade:Suriname')).toEqual({
      chips: [place(suriname)],
    });
  });

  it('takes the one term that starts with the letters typed', async () => {
    expect(await read('placeMade:surinam')).toEqual({chips: [place(suriname)]});
  });

  it('refuses a value that names no term, and searches nothing', async () => {
    expect(await read('placeMade:Surinamo')).toEqual({
      error: {kind: 'noTerm', facet: 'locations', value: 'Surinamo'},
    });
  });

  it('gives a value after OR the facet of the chip before it', async () => {
    expect(await read('placeMade:Suriname OR Indonesia')).toEqual({
      chips: [chip('locations', [suriname, indonesia], 'any')],
    });
  });

  it('excluding a narrower term gives one chip that leaves it out', async () => {
    expect(
      await read('placeMade:Botswana -placeMade:"Kalahari Desert"')
    ).toEqual({chips: [place(botswana, 'and', [kalahari])]});
  });

  it('mixes with words', async () => {
    expect(await read('placeMade:Suriname hoed')).toEqual({
      chips: [place(suriname), text('hoed')],
    });
  });

  it.each([
    ['type', 'types'],
    ['subject', 'subjects'],
    ['placeMade', 'locations'],
    ['material', 'materials'],
    ['culture', 'cultures'],
    ['placeDepicted', 'placesDepicted'],
    ['maker', 'creators'],
    ['museum', 'publishers'],
    ['century', 'centuries'],
    ['decade', 'decades'],
  ])('%s: names the facet %s', async (typedName, facet) => {
    const asked: string[] = [];
    await readTypedInput(`${typedName}:x`, {
      findTerms: async (f: ChipFacet) => {
        asked.push(f);
        return [];
      },
    });
    expect(asked).toEqual([facet]);
  });
});

describe('ranges and dates', () => {
  it('a range of inventory numbers', async () => {
    expect(await read('RV-100..RV-200')).toEqual({
      chips: [
        {
          kind: 'inventoryRange',
          from: 'RV-100',
          to: 'RV-200',
          join: 'and',
          negated: false,
        },
      ],
    });
  });

  // The "TM-..." fault (datahub-TODO, request 3): two dots made a range even
  // with no number on one side, and that range found nothing. A range needs a
  // number on both sides; anything else is text. Three dots between two
  // numbers is a range typed with one dot too many (owner, 2026-12-16): the
  // chip holds the range. Four dots or more is text.
  it.each([
    'TM-...',
    'TM-...5',
    'abc..def',
    'TM-1..TM',
    'TM..TM-5',
    'TM-1....TM-5',
  ])('%s is text, not a range', async typed => {
    const result = await read(typed);
    expect(result).toEqual({
      chips: [expect.objectContaining({kind: 'text'})],
    });
  });

  it('three dots between two numbers is the range with two', async () => {
    expect(await read('TM-1...TM-5')).toEqual({
      chips: [
        {
          kind: 'inventoryRange',
          from: 'TM-1',
          to: 'TM-5',
          join: 'and',
          negated: false,
        },
      ],
    });
  });

  it('three dots between two years is the date range', async () => {
    expect(await read('1850...1900')).toEqual({
      chips: [expect.objectContaining({kind: 'date', from: 1850, to: 1900})],
    });
  });

  it('a range of numbers with the same prefix stays a range', async () => {
    expect(await read('TM-0-1..TM-0-10')).toEqual({
      chips: [
        {
          kind: 'inventoryRange',
          from: 'TM-0-1',
          to: 'TM-0-10',
          join: 'and',
          negated: false,
        },
      ],
    });
  });

  // The defaults are today's search: overlap counts, open and uncertain
  // datings count.
  it.each([
    ['years with ..', '1850..1900', {from: 1850, to: 1900}],
    ['a decade', '188X', {from: 1880, to: 1889}],
    ['before a year', '../1887', {to: 1887}],
    ["a range in the data's own notation", '1880/1890', {from: 1880, to: 1890}],
  ])('%s', async (_case, input, fields) => {
    expect(await read(input)).toEqual({chips: [date(fields)]});
  });

  // Decided by the owner on 2026-12-08: ~ and ? say the searcher is unsure,
  // and widen the years searched by whole years: a year by 1, a decade by 5,
  // a century by 20.
  it.each([
    ['a year', '1887~', {from: 1886, to: 1888, around: '1887'}],
    ['a decade', '188X~', {from: 1875, to: 1894, around: '188X'}],
    ['a century', '18XX~', {from: 1780, to: 1919, around: '18XX'}],
  ])('unsure about %s widens it', async (_case, input, fields) => {
    expect(await read(input)).toEqual({chips: [date(fields)]});
  });

  it('? widens exactly as ~ does', async () => {
    expect(await read('1887?')).toEqual(await read('1887~'));
  });
});

describe('one chip per facet', () => {
  // The owner's example of 2026-12-09: a second place goes into the chip of
  // the first, so the line does not read (Suriname and hats) or Indonesia.
  it('a second term of a facet goes into the chip of the first', async () => {
    expect(
      await read('placeMade:Suriname AND type:hats OR placeMade:Indonesia')
    ).toEqual({
      chips: [
        chip('locations', [suriname, indonesia], 'any'),
        chip('types', [hats], 'any'),
      ],
    });
  });

  it.each([
    ['OR typed: one of these', 'material:wood OR material:silver', 'any'],
    ['AND typed: all of these', 'material:wood AND material:silver', 'all'],
    [
      "no join typed: the facet's own, all for materials",
      'material:wood material:silver',
      'all',
    ],
  ])('%s', async (_case, input, match) => {
    expect(await read(input)).toEqual({
      chips: [chip('materials', [wood, silver], match as 'any' | 'all')],
    });
  });

  it("no join typed: the facet's own, one of these for places", async () => {
    expect(await read('placeMade:Suriname placeMade:Indonesia')).toEqual({
      chips: [chip('locations', [suriname, indonesia], 'any')],
    });
  });

  it('AND typed between two places: all of these', async () => {
    expect(await read('placeMade:Suriname AND placeMade:Indonesia')).toEqual({
      chips: [chip('locations', [suriname, indonesia], 'all')],
    });
  });

  it('a term above one in the chip takes it in', async () => {
    expect(
      await read('placeMade:"Distrikt Paramaribo" OR placeMade:Suriname')
    ).toEqual({chips: [chip('locations', [suriname], 'any')]});
  });

  it('"is not" for a term not under one in the chip is a chip of its own', async () => {
    expect(await read('placeMade:Suriname -placeMade:Indonesia')).toEqual({
      chips: [
        chip('locations', [suriname], 'any'),
        {...chip('locations', [indonesia], 'any'), negated: true},
      ],
    });
  });
});

describe('everything', () => {
  it('a star on its own makes no chip', async () => {
    expect(await read('*')).toEqual({chips: []});
  });
});

// Years of one to four digits, and years before Christ (spec of
// 2026-12-12, "Search by date"). EDTF writes a year before Christ with a
// minus sign; directly before a digit, the minus is part of the year, not
// "is not".
describe('years before Christ, and short years', () => {
  it.each([
    ['short years', '500..800', {from: 500, to: 800}],
    ['a year before Christ', '-500..100', {from: -500, to: 100}],
    ['both before Christ', '-2000..-1500', {from: -2000, to: -1500}],
    ['EDTF with a slash', '-0500/0100', {from: -500, to: 100}],
    ['open, before Christ', '../-300', {to: -300}],
  ])('%s: %s', async (_case, input, years) => {
    expect(await read(input)).toEqual({chips: [date(years)]});
  });

  it('a minus before a word still means "is not"', async () => {
    expect(await read('-hoed')).toEqual({
      chips: [{...text('hoed'), negated: true}],
    });
  });

  it('two numbers with letters stay an inventory range', async () => {
    expect(await read('RV-100..RV-200')).toEqual({
      chips: [
        {
          kind: 'inventoryRange',
          from: 'RV-100',
          to: 'RV-200',
          join: 'and',
          negated: false,
        },
      ],
    });
  });
});
