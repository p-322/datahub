// A list's page in pages (request 6, decided by the owner on 2026-12-14):
// 48 objects to a page, the objects of a page fetched in one request, where
// the page fetched each object on its own. An object the index no longer
// holds keeps its place, so it can still be removed from the list.

const mockPageOfList = jest.fn();
jest.mock('@p-322/database', () => ({
  objectList: {pageOfList: (...a: unknown[]) => mockPageOfList(...a)},
}));

const mockGetByIds = jest.fn();
jest.mock('@/lib/heritage-objects-instance', () => ({
  __esModule: true,
  default: {getByIds: (...a: unknown[]) => mockGetByIds(...a)},
}));

// eslint-disable-next-line import/first
import {listPage, listPageSize, pageFromSearchParams} from './list-page';

const iri = (n: number) => `https://data.example.org/objects/${n}`;
const item = (n: number) => ({id: n + 100, objectIri: iri(n)});
const object = (n: number) => ({id: iri(n), name: `Object ${n}`});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('a page of a list', () => {
  it('has 48 objects to a page', () => {
    expect(listPageSize).toBe(48);
  });

  it('fetches the objects of the page in one request, in the list order', async () => {
    mockPageOfList.mockResolvedValue({total: 100, items: [1, 2, 3].map(item)});
    // The index answers in its own order.
    mockGetByIds.mockResolvedValue([object(3), object(1), object(2)]);

    const page = await listPage({objectListId: 7, page: 2, locale: 'nl'});

    expect(mockPageOfList).toHaveBeenCalledWith({
      objectListId: 7,
      page: 2,
      size: 48,
    });
    expect(mockGetByIds).toHaveBeenCalledTimes(1);
    expect(mockGetByIds).toHaveBeenCalledWith({
      ids: [iri(1), iri(2), iri(3)],
      locale: 'nl',
    });
    expect(page.total).toBe(100);
    expect(page.pages).toBe(3);
    expect(page.page).toBe(2);
    expect(page.entries.map(e => e.object?.name)).toEqual([
      'Object 1',
      'Object 2',
      'Object 3',
    ]);
    expect(page.entries.map(e => e.itemId)).toEqual([101, 102, 103]);
  });

  it('keeps an object the index no longer holds, without its details', async () => {
    mockPageOfList.mockResolvedValue({total: 2, items: [1, 2].map(item)});
    mockGetByIds.mockResolvedValue([object(2)]);

    const page = await listPage({objectListId: 7, page: 1, locale: 'en'});

    expect(page.entries).toEqual([
      {itemId: 101, objectIri: iri(1), object: undefined},
      {itemId: 102, objectIri: iri(2), object: object(2)},
    ]);
  });

  it('asks the index nothing for an empty list', async () => {
    mockPageOfList.mockResolvedValue({total: 0, items: []});

    const page = await listPage({objectListId: 7, page: 1, locale: 'en'});

    expect(page).toEqual({total: 0, pages: 0, page: 1, entries: []});
    expect(mockGetByIds).not.toHaveBeenCalled();
  });
});

describe('the page number in the address', () => {
  it('reads ?page=, starting at 1', () => {
    expect(pageFromSearchParams({page: '3'})).toBe(3);
    expect(pageFromSearchParams({})).toBe(1);
  });

  it('reads anything that is not a page number as the first page', () => {
    for (const page of ['0', '-2', 'abc', '2.5', '']) {
      expect(pageFromSearchParams({page})).toBe(1);
    }
    expect(pageFromSearchParams({page: ['4', '5']})).toBe(4);
  });
});
