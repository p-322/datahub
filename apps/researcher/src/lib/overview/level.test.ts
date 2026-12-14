import {mapLevel} from './level';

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
