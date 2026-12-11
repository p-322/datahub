import {describe, expect, it} from '@jest/globals';
import {toCsv} from './csv';

// CSV strictly to RFC 4180 (decided by the owner on 2026-12-11): comma,
// header row, CRLF, a field quoted when it holds a comma, a double quote or
// a line break, quotes doubled; UTF-8 without a byte-order mark.

describe('a CSV file', () => {
  it('is the header row and the rows, each ending in CRLF', () => {
    expect(
      toCsv({header: ['Name', 'Museum'], rows: [['Hat', 'Wereldmuseum']]})
    ).toBe('Name,Museum\r\nHat,Wereldmuseum\r\n');
  });

  it.each([
    ['a comma', 'wood, silver', '"wood, silver"'],
    ['a double quote', 'the "Kalahari" hat', '"the ""Kalahari"" hat"'],
    ['a line break', 'A hat.\nWorn at feasts.', '"A hat.\nWorn at feasts."'],
    ['a CRLF line break', 'A hat.\r\nWorn.', '"A hat.\r\nWorn."'],
    ['a carriage return', 'A hat.\rWorn.', '"A hat.\rWorn."'],
  ])(
    'quotes a field holding %s, and keeps it as it is',
    (_, value, written) => {
      expect(toCsv({header: ['Description'], rows: [[value]]})).toBe(
        `Description\r\n${written}\r\n`
      );
    }
  );

  it('leaves other fields unquoted, an empty one empty', () => {
    expect(
      toCsv({header: ['A', 'B', 'C'], rows: [['RV-1234-5', '', 'Ü']]})
    ).toBe('A,B,C\r\nRV-1234-5,,Ü\r\n');
  });

  it('has no byte-order mark', () => {
    expect(toCsv({header: ['A'], rows: []}).charCodeAt(0)).not.toBe(0xfeff);
  });
});
