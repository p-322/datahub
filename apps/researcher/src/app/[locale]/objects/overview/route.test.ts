import {chipsToParam} from '@p-322/api/src/search-chips/chips';
import type {Chip} from '@p-322/api/src/search-chips/chips';

// What the time-and-place card asks the server (spec of 2026-12-14):
// /<locale>/objects/overview?<the search>. The server finds the level from
// the search's place counts, then asks for that level's steps, and sends the
// places with their weighted points, the breadcrumb, the totals and the
// steps. No places file, no card. Cached by the browser for a minute.

const mockPlaces = jest.fn();
const mockSteps = jest.fn();
jest.mock('@/lib/heritage-objects-instance', () => ({
  __esModule: true,
  default: {
    overviewPlaces: (...a: unknown[]) => mockPlaces(...a),
    overviewSteps: (...a: unknown[]) => mockSteps(...a),
  },
}));

let mockPoints: Record<string, [number, number]> = {};
jest.mock('@/lib/overview/place-points', () => ({
  get placePoints() {
    return mockPoints;
  },
}));

// eslint-disable-next-line import/first
import {GET} from './route';

const hoed: Chip = {kind: 'text', text: 'hoed', join: 'and', negated: false};
const request = (search: string) =>
  new Request(`https://datahub.example.org/nl/objects/overview?${search}`);
const p = (path: string, count: number) => ({path, count});

beforeEach(() => {
  jest.clearAllMocks();
  mockPoints = {
    Asia: [26.1, 76.6],
    'Asia|South-eastern Asia': [2, 113],
    'Asia|South-eastern Asia|Indonesia': [-2, 118],
    'Asia|South-eastern Asia|Indonesia|Java': [-7.5, 110],
    'Asia|South-eastern Asia|Indonesia|Provinsi Bali': [-8.4, 115.1],
    'Asia|South-eastern Asia|Indonesia|Provinsi Bali|Bali': [-8.3, 115],
    Africa: [5, 15],
  };
  mockSteps.mockResolvedValue({decades: [], centuries: []});
});

describe('the overview request', () => {
  it("finds the level, then asks for its steps, with the search's chips", async () => {
    mockPlaces.mockResolvedValue({
      total: 1200,
      located: 1000,
      paths: [
        p('Asia', 1000),
        p('Asia|South-eastern Asia', 1000),
        p('Asia|South-eastern Asia|Indonesia', 1000),
        p('Asia|South-eastern Asia|Indonesia|Java', 600),
        p('Asia|South-eastern Asia|Indonesia|Provinsi Bali', 400),
        p('Asia|South-eastern Asia|Indonesia|Provinsi Bali|Bali', 400),
      ],
    });

    const response = await GET(request(`q=${chipsToParam([hoed])}`), {
      params: {locale: 'nl'},
    });
    const body = await response.json();

    expect(mockPlaces).toHaveBeenCalledWith({locale: 'nl', chips: [hoed]});
    expect(mockSteps).toHaveBeenCalledWith({
      locale: 'nl',
      chips: [hoed],
      level: 'Asia|South-eastern Asia|Indonesia',
    });
    expect(body).toMatchObject({
      available: true,
      level: 'Asia|South-eastern Asia|Indonesia',
      trail: [
        {path: 'Asia', name: 'Asia'},
        {path: 'Asia|South-eastern Asia', name: 'South-eastern Asia'},
        {path: 'Asia|South-eastern Asia|Indonesia', name: 'Indonesia'},
      ],
      total: 1200,
      located: 1000,
      notOnMap: 200,
      places: [
        {
          path: 'Asia|South-eastern Asia|Indonesia|Java',
          name: 'Java',
          point: [-7.5, 110],
          hasChildren: false,
        },
        {
          path: 'Asia|South-eastern Asia|Indonesia|Provinsi Bali',
          name: 'Provinsi Bali',
          hasChildren: true,
        },
      ],
      decades: [],
      centuries: [],
    });
    expect(response.headers.get('Cache-Control')).toBe('private, max-age=60');
  });

  it("weights a region's point by what lies under it", async () => {
    mockPlaces.mockResolvedValue({
      total: 100,
      located: 100,
      paths: [p('Asia', 90), p('Asia|South-eastern Asia', 90), p('Africa', 10)],
    });

    const body = await (
      await GET(request(''), {params: {locale: 'en'}})
    ).json();

    expect(body.level).toBeNull();
    expect(body.trail).toEqual([]);
    const asia = body.places.find((x: {name: string}) => x.name === 'Asia');
    expect(asia.point).toEqual([2, 113]);
  });

  it('counts the branches that are no places as not on the map, at the top', async () => {
    mockPlaces.mockResolvedValue({
      total: 100,
      located: 100,
      paths: [p('Asia', 70), p('Africa', 20), p('Natural Features', 10)],
    });

    const body = await (
      await GET(request(''), {params: {locale: 'en'}})
    ).json();

    expect(body.places.map((x: {name: string}) => x.name)).toEqual([
      'Asia',
      'Africa',
    ]);
    expect(body.notOnMap).toBe(10);
  });

  it('leaves out a place without a point, and counts it as not on the map', async () => {
    mockPlaces.mockResolvedValue({
      total: 100,
      located: 100,
      paths: [p('Asia', 70), p('Atlantis', 30)],
    });

    const body = await (
      await GET(request(''), {params: {locale: 'en'}})
    ).json();

    expect(body.places.map((x: {name: string}) => x.name)).toEqual(['Asia']);
    expect(body.notOnMap).toBe(30);
  });

  it('says there is no card without a places file, and asks the index nothing', async () => {
    mockPoints = {};

    const body = await (
      await GET(request(''), {params: {locale: 'en'}})
    ).json();

    expect(body).toEqual({available: false});
    expect(mockPlaces).not.toHaveBeenCalled();
  });
  // The chosen place is the floor (owner, 2026-12-14).
  it('stays on the chosen place and counts what was also made elsewhere', async () => {
    const indonesia: Chip = {
      kind: 'term',
      facet: 'locations',
      terms: [
        {
          id: 'Asia|South-eastern Asia|Indonesia',
          name: 'Indonesia',
          excluded: [],
        },
      ],
      match: 'any',
      join: 'and',
      negated: false,
    };
    mockPlaces.mockResolvedValue({
      total: 1000,
      located: 1000,
      paths: [
        p('Asia', 1000),
        p('Asia|South-eastern Asia', 1000),
        p('Asia|South-eastern Asia|Indonesia', 1000),
        p('Asia|South-eastern Asia|Indonesia|Java', 600),
        p('Asia|South-eastern Asia|Indonesia|Provinsi Bali', 400),
        p('Europe', 12),
        p('Europe|Western Europe', 12),
        p('Americas', 3),
      ],
    });
    mockSteps.mockResolvedValue({decades: [], centuries: [], elsewhere: 14});

    const response = await GET(request(`q=${chipsToParam([indonesia])}`), {
      params: {locale: 'nl'},
    });
    const body = await response.json();

    expect(mockSteps).toHaveBeenCalledWith({
      locale: 'nl',
      chips: [indonesia],
      level: 'Asia|South-eastern Asia|Indonesia',
      outside: expect.arrayContaining(['Europe', 'Americas']),
    });
    expect(mockSteps.mock.calls[0][0].outside).toHaveLength(2);
    expect(body.level).toBe('Asia|South-eastern Asia|Indonesia');
    expect(body.places.map((x: {name: string}) => x.name)).toEqual([
      'Java',
      'Provinsi Bali',
    ]);
    expect(body.elsewhere).toEqual({count: 14, name: 'Indonesia'});
  });

  // Zoomed in on a chosen place with nothing below it (owner, 2026-12-15):
  // its counts per step come from the level above, where it is one of the
  // places counted.
  it('counts a chosen place with nothing below it from the level above', async () => {
    const java: Chip = {
      kind: 'term',
      facet: 'locations',
      terms: [
        {
          id: 'Asia|South-eastern Asia|Indonesia|Java',
          name: 'Java',
          excluded: [],
        },
      ],
      match: 'any',
      join: 'and',
      negated: false,
    };
    mockPlaces.mockResolvedValue({
      total: 600,
      located: 600,
      paths: [
        p('Asia', 600),
        p('Asia|South-eastern Asia', 600),
        p('Asia|South-eastern Asia|Indonesia', 600),
        p('Asia|South-eastern Asia|Indonesia|Java', 600),
      ],
    });
    const response = await GET(request(`q=${chipsToParam([java])}`), {
      params: {locale: 'nl'},
    });
    const body = await response.json();
    expect(body.level).toBe('Asia|South-eastern Asia|Indonesia|Java');
    expect(body.places.map((x: {name: string}) => x.name)).toEqual(['Java']);
    expect(mockSteps.mock.calls[0][0].level).toBe(
      'Asia|South-eastern Asia|Indonesia'
    );
  });

  it('has nothing elsewhere without a chosen place', async () => {
    mockPlaces.mockResolvedValue({
      total: 100,
      located: 100,
      paths: [p('Asia', 90), p('Africa', 10)],
    });
    const response = await GET(request(`q=${chipsToParam([hoed])}`), {
      params: {locale: 'nl'},
    });
    expect((await response.json()).elsewhere).toBeNull();
  });
  // The slider divided by the search's own objects (owner, 2026-12-14,
  // evening): the server works out the period and its parts from the
  // search's counts per decade, and asks for years only in the year part.
  it('divides the period by the search, and asks for years only where it steps by year', async () => {
    const dated: Chip = {
      kind: 'date',
      from: 1801,
      to: 1901,
      within: 'partly',
      openDates: true,
      uncertainDates: true,
      join: 'and',
      negated: false,
    };
    mockPlaces.mockResolvedValue({
      total: 625,
      located: 625,
      paths: [p('Asia', 625)],
      decades: [
        ...[1800, 1810, 1820, 1830, 1840, 1850].map(y => ({
          year: y,
          count: 40,
        })),
        {year: 1860, count: 120},
        {year: 1870, count: 120},
        {year: 1880, count: 120},
        {year: 1890, count: 20},
        {year: 1900, count: 5},
      ],
    });
    const years = [{year: 1861, count: 5, places: [], museums: []}];
    mockSteps.mockResolvedValue({decades: [], centuries: [], years});

    const response = await GET(request(`q=${chipsToParam([dated])}`), {
      params: {locale: 'nl'},
    });
    const body = await response.json();

    expect(mockSteps).toHaveBeenCalledWith({
      locale: 'nl',
      chips: [dated],
      level: null,
      years: {from: 1860, to: 1889},
      period: {from: 1801, to: 1901},
    });
    expect(body.period).toEqual({from: 1801, to: 1901});
    expect(
      body.parts.map((x: {step: number; from: number; to: number}) => [
        x.step,
        x.from,
        x.to,
      ])
    ).toEqual([
      [10, 1801, 1859],
      [1, 1860, 1889],
      [10, 1890, 1901],
    ]);
    expect(body.years).toEqual(years);
    expect(body.millennia).toEqual([]);
  });

  // The objects not on the timeline (owner, 2026-12-15), passed on.
  it('passes on how many objects of the search are outside the period', async () => {
    mockPlaces.mockResolvedValue({
      total: 100,
      located: 100,
      paths: [p('Asia', 100)],
      decades: [{year: 1850, count: 40}],
    });
    mockSteps.mockResolvedValue({
      decades: [],
      centuries: [],
      outsidePeriod: {before: 50, after: 0, noYear: 10},
    });
    const response = await GET(request(`q=${chipsToParam([hoed])}`), {
      params: {locale: 'nl'},
    });
    expect((await response.json()).outsidePeriod).toEqual({
      before: 50,
      after: 0,
      noYear: 10,
    });
  });

  it("runs an open period to the search's first and last dated decade", async () => {
    mockPlaces.mockResolvedValue({
      total: 10,
      located: 10,
      paths: [p('Asia', 10)],
      decades: [
        {year: 1850, count: 4},
        {year: 1880, count: 6},
      ],
    });
    const response = await GET(request(`q=${chipsToParam([hoed])}`), {
      params: {locale: 'nl'},
    });
    expect((await response.json()).period).toEqual({from: 1850, to: 1889});
  });
});

// The card without a search counts thousands of places. Going through all of
// them again for every place held up the whole site for seconds (measured
// 2026-12-23), so an answer goes through the list a fixed number of times,
// whether it holds few places or many.
describe('the work for one answer', () => {
  // `regions` regions, each with three areas of three places.
  const pathsOf = (regions: number) => {
    const three = [0, 1, 2];
    return Array.from({length: regions}, (_, r) => `Region ${r}`).flatMap(
      region => [
        p(region, 9),
        ...three.flatMap(a => [
          p(`${region}|Area ${a}`, 3),
          ...three.map(x => p(`${region}|Area ${a}|Place ${x}`, 1)),
        ]),
      ]
    );
  };

  // How often answering goes through the whole list: how often it looks at
  // the last place of the list the index sent, plus how often it goes
  // through a Map that holds every place.
  async function timesThroughTheList(regions: number) {
    const paths = pathsOf(regions);
    mockPoints = Object.fromEntries(paths.map(x => [x.path, [10, 20]]));
    let times = 0;
    const last = paths[paths.length - 1];
    const lastPath = last.path;
    Object.defineProperty(last, 'path', {
      get: () => {
        times++;
        return lastPath;
      },
    });
    mockPlaces.mockResolvedValue({
      total: regions * 9,
      located: regions * 9,
      paths,
    });

    const ways = ['keys', 'entries', 'forEach', Symbol.iterator] as const;
    const map = Map.prototype as unknown as Record<
      string | symbol,
      (...a: unknown[]) => unknown
    >;
    const originals = ways.map(way => map[way]);
    ways.forEach((way, i) => {
      map[way] = function (this: Map<unknown, unknown>, ...a: unknown[]) {
        if (this.size >= paths.length) times++;
        return originals[i].apply(this, a);
      };
    });
    try {
      const response = await GET(request(''), {params: {locale: 'en'}});
      expect((await response.json()).places).toHaveLength(regions);
    } finally {
      ways.forEach((way, i) => {
        map[way] = originals[i];
      });
    }
    return times;
  }

  it('goes through the places as often for many places as for few', async () => {
    const few = await timesThroughTheList(2);
    const many = await timesThroughTheList(40);

    expect(few).toBeGreaterThan(0);
    expect(many).toBe(few);
  });
});
