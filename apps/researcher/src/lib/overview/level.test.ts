import type {Chip} from '@p-322/api/src/search-chips/chips';
import {mapLevel, outsidePaths, placeFloor} from './level';

// The level the map draws (spec of 2026-12-14): the places one level below
// the deepest place that still holds every located object of the search.
// Without a location chip that is usually the world; with "Asia" chosen, the
// sub-regions of Asia; with "Indonesia", its provinces. "Natural Features"
// and "Historical Entities" are no places: not drawn at the top.

const p = (path: string, count: number) => ({path, count});

describe('the level of the map', () => {
  it('is the world when the objects lie on several continents', () => {
    expect(
      mapLevel({
        located: 1000,
        paths: [
          p('Asia', 900),
          p('Asia|South-eastern Asia', 880),
          p('Americas', 80),
          p('Africa', 20),
        ],
      })
    ).toEqual({
      level: null,
      places: [p('Asia', 900), p('Americas', 80), p('Africa', 20)],
    });
  });

  it('goes down while one place holds every located object', () => {
    expect(
      mapLevel({
        located: 1000,
        paths: [
          p('Asia', 1000),
          p('Asia|South-eastern Asia', 1000),
          p('Asia|South-eastern Asia|Indonesia', 1000),
          p('Asia|South-eastern Asia|Indonesia|Java', 600),
          p('Asia|South-eastern Asia|Indonesia|Provinsi Bali', 400),
          p('Asia|South-eastern Asia|Indonesia|Provinsi Bali|Bali', 400),
        ],
      })
    ).toEqual({
      level: 'Asia|South-eastern Asia|Indonesia',
      places: [
        p('Asia|South-eastern Asia|Indonesia|Java', 600),
        p('Asia|South-eastern Asia|Indonesia|Provinsi Bali', 400),
      ],
    });
  });

  it('stops where objects lie on the place itself and not below it', () => {
    expect(
      mapLevel({
        located: 1000,
        paths: [
          p('Asia', 1000),
          p('Asia|South-eastern Asia', 1000),
          p('Asia|South-eastern Asia|Indonesia', 1000),
          p('Asia|South-eastern Asia|Indonesia|Java', 600),
        ],
      })
    ).toEqual({
      level: 'Asia|South-eastern Asia|Indonesia',
      places: [p('Asia|South-eastern Asia|Indonesia|Java', 600)],
    });
  });

  it('leaves out the branches that are no places, and goes down past them', () => {
    expect(
      mapLevel({
        located: 1000,
        paths: [
          p('Asia', 990),
          p('Asia|South-eastern Asia', 400),
          p('Asia|Eastern Asia', 590),
          p('Natural Features', 10),
          p('Natural Features|Sahara', 10),
        ],
      })
    ).toEqual({
      level: 'Asia',
      places: [p('Asia|South-eastern Asia', 400), p('Asia|Eastern Asia', 590)],
    });
  });

  it('draws inside such a branch when it is the search', () => {
    expect(
      mapLevel({
        located: 10,
        paths: [
          p('Natural Features', 10),
          p('Natural Features|Sahara', 6),
          p('Natural Features|Andes Mountains', 4),
        ],
      })
    ).toEqual({
      level: 'Natural Features',
      places: [
        p('Natural Features|Sahara', 6),
        p('Natural Features|Andes Mountains', 4),
      ],
    });
  });

  it('has no places when nothing is located', () => {
    expect(mapLevel({located: 0, paths: []})).toEqual({
      level: null,
      places: [],
    });
  });
});

// The chosen place is the floor (owner, 2026-12-14): searching Indonesia
// keeps the map on Indonesia, though some of its objects were also made
// elsewhere. Those other places stay off the map.

const SEA = 'Asia|South-eastern Asia';
const ID = `${SEA}|Indonesia`;
const placeChip = (ids: string[], more: Partial<Chip> = {}): Chip =>
  ({
    kind: 'term',
    facet: 'locations',
    terms: ids.map(id => ({id, name: id.split('|').pop()!, excluded: []})),
    match: 'any',
    join: 'and',
    negated: false,
    ...more,
  }) as Chip;
const dated: Chip = {
  kind: 'date',
  from: 1710,
  to: 1945,
  within: 'partly',
  openDates: true,
  uncertainDates: true,
  join: 'and',
  negated: false,
};

describe('the floor of the map', () => {
  it('is the chosen place', () => {
    expect(placeFloor([placeChip([ID]), dated])).toBe(ID);
  });

  it('is the smallest place holding all chosen places', () => {
    expect(placeFloor([placeChip([`${ID}|Java`, `${ID}|Provinsi Bali`])])).toBe(
      ID
    );
    expect(
      placeFloor([placeChip([ID, 'Americas|South America|Suriname'])])
    ).toBeNull();
  });

  it('is none without a place, with an excluded place, or with an "or"', () => {
    expect(placeFloor([dated])).toBeNull();
    expect(placeFloor([placeChip([ID], {negated: true})])).toBeNull();
    expect(placeFloor([placeChip([ID]), {...dated, join: 'or'}])).toBeNull();
  });
});

describe('the level of the map with a place chosen', () => {
  const paths = [
    p('Asia', 1000),
    p(SEA, 1000),
    p(ID, 1000),
    p(`${ID}|Java`, 600),
    p(`${ID}|Provinsi Bali`, 400),
    p('Europe', 12),
    p('Europe|Western Europe', 12),
    p('Americas', 3),
    p('Asia|Eastern Asia', 2),
  ];

  it('stays on the chosen place, whatever else the objects were made in', () => {
    expect(mapLevel({located: 1000, paths, floor: ID})).toEqual({
      level: ID,
      places: [p(`${ID}|Java`, 600), p(`${ID}|Provinsi Bali`, 400)],
    });
  });

  // Zoomed in on the chosen place itself (owner, 2026-12-15: staying a
  // level up "is counterintuitive").
  it('zooms in on the chosen place itself when nothing lies below it', () => {
    expect(
      mapLevel({
        located: 15,
        paths: [p('Asia', 15), p(SEA, 15), p(ID, 15), p('Europe', 4)],
        floor: ID,
      })
    ).toEqual({level: ID, places: [p(ID, 15)]});
  });

  it('names the places outside the chosen one, one per branch', () => {
    expect(outsidePaths(ID, paths).sort()).toEqual(
      ['Americas', 'Asia|Eastern Asia', 'Europe'].sort()
    );
    expect(outsidePaths(null, paths)).toEqual([]);
  });
});
