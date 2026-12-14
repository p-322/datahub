import {museumRows} from './museums';

// The museums of the card (owner, 2026-12-14): every museum of the search,
// largest over the whole period first, in that order for the whole period;
// from seven on, the five largest and "Overige musea" with the rest (built
// now: more museums are expected next year).

const totals = (n: number) =>
  Object.fromEntries(
    Array.from({length: n}, (_, i) => [`Museum ${i + 1}`, (n - i) * 10])
  );

describe('the museum rows', () => {
  it('are every museum when there are six or fewer, largest first', () => {
    const rows = museumRows(
      {Bronbeek: 5, Wereldmuseum: 40, Rijksmuseum: 12},
      {Wereldmuseum: 3, Rijksmuseum: 1}
    );
    expect(rows).toEqual([
      {name: 'Wereldmuseum', others: false, count: 3},
      {name: 'Rijksmuseum', others: false, count: 1},
      {name: 'Bronbeek', others: false, count: 0},
    ]);
    expect(museumRows(totals(6), {})).toHaveLength(6);
  });

  it('are the five largest and the rest together from seven on', () => {
    const step = {'Museum 1': 4, 'Museum 6': 2, 'Museum 7': 1};
    const rows = museumRows(totals(7), step);
    expect(rows.map(r => r.name)).toEqual([
      'Museum 1',
      'Museum 2',
      'Museum 3',
      'Museum 4',
      'Museum 5',
      null,
    ]);
    expect(rows[5]).toEqual({name: null, others: true, count: 3});
    expect(rows[0].count).toBe(4);
  });
});
