import {chipsToParam} from '@p-322/api/src/search-chips/chips';
import type {Chip} from '@p-322/api/src/search-chips/chips';

// The time-and-place card on a list's page (a list as a sub-collection, spec
// of 2026-12-16): the same request with list=<id>; the server reads the list's
// objects and every count keeps to them. Otherwise as on the search page
// (spec of 2026-12-14):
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

const mockIrisOfList = jest.fn();
jest.mock('@p-322/database', () => ({
  objectList: {irisOfList: (...a: unknown[]) => mockIrisOfList(...a)},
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

const iri = (n: number) => `https://data.example.org/objects/${n}`;

beforeEach(() => {
  jest.clearAllMocks();
  mockPoints = {Americas: [10, -60]};
  mockPlaces.mockResolvedValue({
    total: 2,
    located: 2,
    paths: [p('Americas', 2)],
  });
  mockSteps.mockResolvedValue({decades: [], centuries: []});
});

describe("the overview of a list's page", () => {
  it("keeps both requests to the list's objects", async () => {
    mockIrisOfList.mockResolvedValue([iri(1), iri(2)]);

    await GET(request(`q=${chipsToParam([hoed])}&list=7`), {
      params: {locale: 'nl'},
    });

    expect(mockIrisOfList).toHaveBeenCalledWith(7);
    expect(mockPlaces).toHaveBeenCalledWith({
      locale: 'nl',
      chips: [hoed],
      objectIds: [iri(1), iri(2)],
    });
    expect(mockSteps).toHaveBeenCalledWith(
      expect.objectContaining({objectIds: [iri(1), iri(2)]})
    );
  });

  it('does not read the list as a chip', async () => {
    mockIrisOfList.mockResolvedValue([iri(1)]);

    await GET(request('list=7'), {params: {locale: 'nl'}});

    expect(mockPlaces).toHaveBeenCalledWith({
      locale: 'nl',
      chips: [],
      objectIds: [iri(1)],
    });
  });

  it('ignores a list that is not a number', async () => {
    await GET(request('list=abc'), {params: {locale: 'nl'}});

    expect(mockIrisOfList).not.toHaveBeenCalled();
    expect(mockPlaces).toHaveBeenCalledWith({locale: 'nl', chips: []});
  });
});
