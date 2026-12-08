import {describe, expect, it} from '@jest/globals';
import {
  Chip,
  chipsFromLegacy,
  chipsFromParam,
  chipsToParam,
  inventorySortKey,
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
      id: botswana,
      name: 'Botswana',
      excluded: [{id: `${botswana}|Kalahari Desert`, name: 'Kalahari Desert'}],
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
        id: botswana,
        name: 'Botswana',
        excluded: [],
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
