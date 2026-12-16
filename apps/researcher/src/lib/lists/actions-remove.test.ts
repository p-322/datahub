import {chipsToParam} from '@p-322/api/src/search-chips/chips';
import type {Chip} from '@p-322/api/src/search-chips/chips';

// Removing from a list on its own page (a list as a sub-collection, spec of
// 2026-12-16): the objects of the search on the page, every object when there
// is no search, or the objects selected (canvas board 22). No limit; any member, as
// removing one object (owner, 2026-12-14). The rest as the other actions: Every action reads who is signed in from
// Clerk and their membership from Clerk; nothing about the user, the
// community or the objects of a search is taken from the browser. The
// browser sends the search, as in the address, and the list.

const mockAuth = jest.fn<{userId: string | null}, []>();
const mockMemberships = jest.fn();
jest.mock('@clerk/nextjs/server', () => ({
  auth: () => mockAuth(),
  clerkClient: async () => ({
    users: {getOrganizationMembershipList: mockMemberships},
  }),
}));

const mockDb = {
  get: jest.fn(),
  findItem: jest.fn(),
  getByCommunityId: jest.fn(),
  addObject: jest.fn(),
  addObjects: jest.fn(),
  countInList: jest.fn(),
  deleteObject: jest.fn(),
  deleteObjects: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  deleteList: jest.fn(),
  irisOfList: jest.fn(),
  deleteAllObjects: jest.fn(),
  deleteObjectsByIri: jest.fn(),
};
// A getter: jest hoists this above the declaration of mockDb.
jest.mock('@p-322/database', () => ({
  get objectList() {
    return mockDb;
  },
}));

const mockIdsOfSearch = jest.fn();
const mockAllIdsOfSearch = jest.fn();
jest.mock('@/lib/heritage-objects-instance', () => ({
  __esModule: true,
  default: {
    idsOfSearch: (...args: unknown[]) => mockIdsOfSearch(...args),
    allIdsOfSearch: (...args: unknown[]) => mockAllIdsOfSearch(...args),
  },
}));

const mockRevalidate = jest.fn();
jest.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidate(...args),
  unstable_noStore: () => {},
}));

// eslint-disable-next-line import/first
import {removeSearchFromList, removeIrisFromList} from './actions';

const community = {id: 'org_1', slug: 'rotterdam', name: 'Rotterdam'};
const other = {id: 'org_2', slug: 'leiden', name: 'Leiden'};
const asMember = {
  organization: community,
  permissions: ['org:sys_memberships:read'],
};

const hoed: Chip = {kind: 'text', text: 'hoed', join: 'and', negated: false};
const query = `q=${chipsToParam([hoed])}`;
const list = {
  id: 7,
  name: 'Hoeden',
  description: null,
  communityId: 'org_1',
  createdBy: 'user_maker',
};
const iri = (n: number) => `https://data.example.org/objects/${n}`;

function signedIn(userId: string | null, memberships: unknown[] = [asMember]) {
  mockAuth.mockReturnValue({userId});
  mockMemberships.mockResolvedValue({
    data: memberships,
    totalCount: memberships.length,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockDb.get.mockResolvedValue(list);
});

describe('removing the search from a list', () => {
  it("removes the search's objects within the list, with no limit", async () => {
    signedIn('user_1');
    const listed = Array.from({length: 25000}, (_, n) => iri(n));
    const found = listed.slice(0, 12000);
    mockDb.irisOfList.mockResolvedValue(listed);
    mockAllIdsOfSearch.mockResolvedValue(found);
    mockDb.deleteObjectsByIri.mockResolvedValue(12000);

    const result = await removeSearchFromList({
      query,
      objectListId: 7,
      locale: 'nl',
    });

    expect(result).toEqual({ok: true, removed: 12000});
    expect(mockDb.irisOfList).toHaveBeenCalledWith(7);
    expect(mockAllIdsOfSearch).toHaveBeenCalledWith({
      locale: 'nl',
      chips: [hoed],
      objectIds: listed,
    });
    expect(mockDb.deleteObjectsByIri).toHaveBeenCalledWith({
      objectListId: 7,
      objectIris: found,
    });
    expect(mockIdsOfSearch).not.toHaveBeenCalled();
    expect(mockDb.deleteAllObjects).not.toHaveBeenCalled();
    expect(mockRevalidate).toHaveBeenCalled();
  });

  it('empties the list when there is no search, without asking the index', async () => {
    signedIn('user_1');
    mockDb.deleteAllObjects.mockResolvedValue(8912);

    const result = await removeSearchFromList({
      query: '',
      objectListId: 7,
      locale: 'nl',
    });

    expect(result).toEqual({ok: true, removed: 8912});
    expect(mockDb.deleteAllObjects).toHaveBeenCalledWith(7);
    expect(mockAllIdsOfSearch).not.toHaveBeenCalled();
    expect(mockDb.deleteObjectsByIri).not.toHaveBeenCalled();
    // The list itself stays.
    expect(mockDb.deleteList).not.toHaveBeenCalled();
  });

  it('refuses when signed out', async () => {
    signedIn(null);

    expect(
      await removeSearchFromList({query, objectListId: 7, locale: 'nl'})
    ).toEqual({ok: false, reason: 'signedOut'});
    expect(mockDb.deleteObjectsByIri).not.toHaveBeenCalled();
    expect(mockDb.deleteAllObjects).not.toHaveBeenCalled();
  });

  it('refuses someone outside the community', async () => {
    signedIn('user_1', [{organization: other, permissions: []}]);

    expect(
      await removeSearchFromList({query, objectListId: 7, locale: 'nl'})
    ).toEqual({ok: false, reason: 'notAllowed'});
    expect(mockDb.deleteObjectsByIri).not.toHaveBeenCalled();
    expect(mockDb.deleteAllObjects).not.toHaveBeenCalled();
  });
});

describe('removing the selection from a list (canvas board 22)', () => {
  it('removes exactly the selected objects from that list, for a member', async () => {
    signedIn('user_1');
    mockDb.deleteObjectsByIri.mockResolvedValue(2);

    expect(
      await removeIrisFromList({objectListId: 7, objectIris: [iri(3), iri(5)]})
    ).toEqual({ok: true, removed: 2});
    expect(mockDb.deleteObjectsByIri).toHaveBeenCalledWith({
      objectListId: 7,
      objectIris: [iri(3), iri(5)],
    });
    expect(mockRevalidate).toHaveBeenCalled();
  });

  it('refuses someone outside the community', async () => {
    signedIn('user_1', [{organization: other, permissions: []}]);

    expect(
      await removeIrisFromList({objectListId: 7, objectIris: [iri(3)]})
    ).toEqual({ok: false, reason: 'notAllowed'});
    expect(mockDb.deleteObjectsByIri).not.toHaveBeenCalled();
  });
});
