import {chipsToParam} from '@p-322/api/src/search-chips/chips';
import type {Chip} from '@p-322/api/src/search-chips/chips';

// The server side of a community's lists (request 6 and the rights decided
// by the owner on 2026-12-14). Every action reads who is signed in from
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
};
// A getter: jest hoists this above the declaration of mockDb.
jest.mock('@p-322/database', () => ({
  get objectList() {
    return mockDb;
  },
}));

const mockIdsOfSearch = jest.fn();
jest.mock('@/lib/heritage-objects-instance', () => ({
  __esModule: true,
  default: {idsOfSearch: (...args: unknown[]) => mockIdsOfSearch(...args)},
}));

const mockRevalidate = jest.fn();
jest.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidate(...args),
  unstable_noStore: () => {},
}));

// eslint-disable-next-line import/first
import {
  myLists,
  previewSearchForList,
  addSearchToList,
  undoAddToList,
  addObjectToList,
  removeObjectFromList,
  createList,
  updateList,
  deleteList,
} from './actions';

const community = {id: 'org_1', slug: 'rotterdam', name: 'Rotterdam'};
const other = {id: 'org_2', slug: 'leiden', name: 'Leiden'};
const asMember = {
  organization: community,
  permissions: ['org:sys_memberships:read'],
};
const asAdmin = {
  organization: community,
  permissions: ['org:sys_profile:manage'],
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

describe('the lists a user can add to', () => {
  it("gives each of the user's communities with its lists", async () => {
    signedIn('user_1', [asMember, {organization: other, permissions: []}]);
    mockDb.getByCommunityId.mockImplementation(async (id: string) =>
      id === 'org_1' ? [{id: 7, name: 'Hoeden'}] : []
    );

    expect(await myLists()).toEqual([
      {community, lists: [{id: 7, name: 'Hoeden'}]},
      {community: other, lists: []},
    ]);
  });

  it('gives nothing to a signed-out user', async () => {
    signedIn(null);
    expect(await myLists()).toEqual([]);
    expect(mockMemberships).not.toHaveBeenCalled();
  });
});

describe('before adding a search: the question', () => {
  it('runs the search from the address and counts what is already in the list', async () => {
    signedIn('user_1');
    mockIdsOfSearch.mockResolvedValue({
      total: 3,
      ids: [iri(1), iri(2), iri(3)],
    });
    mockDb.countInList.mockResolvedValue(1);

    const answer = await previewSearchForList({
      query,
      objectListId: 7,
      locale: 'nl',
    });

    expect(answer).toEqual({ok: true, total: 3, alreadyIn: 1});
    expect(mockIdsOfSearch).toHaveBeenCalledWith(
      expect.objectContaining({chips: [hoed], locale: 'nl', max: 10000})
    );
    expect(mockDb.countInList).toHaveBeenCalledWith({
      objectListId: 7,
      objectIris: [iri(1), iri(2), iri(3)],
    });
  });

  it('refuses above 10,000 objects, saying how many', async () => {
    signedIn('user_1');
    mockIdsOfSearch.mockResolvedValue({total: 12000, ids: undefined});

    expect(
      await previewSearchForList({query, objectListId: 7, locale: 'nl'})
    ).toEqual({ok: false, reason: 'tooMany', total: 12000});
  });
});

describe('adding a search to a list', () => {
  it('adds the objects of the search, as the signed-in user', async () => {
    signedIn('user_1');
    mockIdsOfSearch.mockResolvedValue({
      total: 3,
      ids: [iri(1), iri(2), iri(3)],
    });
    mockDb.addObjects.mockResolvedValue({addedIds: [21, 22]});

    const answer = await addSearchToList({
      query,
      objectListId: 7,
      locale: 'nl',
    });

    expect(answer).toEqual({
      ok: true,
      added: 2,
      alreadyIn: 1,
      addedIds: [21, 22],
    });
    expect(mockDb.addObjects).toHaveBeenCalledWith({
      objectListId: 7,
      objectIris: [iri(1), iri(2), iri(3)],
      createdBy: 'user_1',
    });
    expect(mockRevalidate).toHaveBeenCalled();
  });

  it('refuses a signed-out user', async () => {
    signedIn(null);
    expect(
      await addSearchToList({query, objectListId: 7, locale: 'nl'})
    ).toEqual({
      ok: false,
      reason: 'signedOut',
    });
    expect(mockIdsOfSearch).not.toHaveBeenCalled();
    expect(mockDb.addObjects).not.toHaveBeenCalled();
  });

  it("refuses someone who is not a member of the list's community", async () => {
    signedIn('user_1', [
      {organization: other, permissions: ['org:sys_profile:manage']},
    ]);
    expect(
      await addSearchToList({query, objectListId: 7, locale: 'nl'})
    ).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    expect(mockDb.addObjects).not.toHaveBeenCalled();
  });

  it('refuses a list that does not exist', async () => {
    signedIn('user_1');
    mockDb.get.mockResolvedValue(undefined);
    expect(
      await addSearchToList({query, objectListId: 99, locale: 'nl'})
    ).toEqual({
      ok: false,
      reason: 'noList',
    });
  });

  it('refuses above 10,000 objects, without adding any', async () => {
    signedIn('user_1');
    mockIdsOfSearch.mockResolvedValue({total: 10001, ids: undefined});
    expect(
      await addSearchToList({query, objectListId: 7, locale: 'nl'})
    ).toEqual({
      ok: false,
      reason: 'tooMany',
      total: 10001,
    });
    expect(mockDb.addObjects).not.toHaveBeenCalled();
  });
});

describe('undoing an add', () => {
  it('removes exactly the items that add made, for a member', async () => {
    signedIn('user_1');
    expect(await undoAddToList({objectListId: 7, ids: [21, 22]})).toEqual({
      ok: true,
    });
    expect(mockDb.deleteObjects).toHaveBeenCalledWith({
      objectListId: 7,
      ids: [21, 22],
    });
  });

  it('refuses someone outside the community', async () => {
    signedIn('user_1', []);
    expect(await undoAddToList({objectListId: 7, ids: [21]})).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    expect(mockDb.deleteObjects).not.toHaveBeenCalled();
  });
});

describe('the existing list actions, now checked', () => {
  it('adds one object as the signed-in user, whatever the browser says', async () => {
    signedIn('user_1');
    expect(await addObjectToList({objectListId: 7, objectIri: iri(1)})).toEqual(
      {ok: true}
    );
    expect(mockDb.addObject).toHaveBeenCalledWith({
      objectListId: 7,
      objectIri: iri(1),
      createdBy: 'user_1',
    });
  });

  it('refuses to add one object for someone outside the community', async () => {
    signedIn('user_1', []);
    expect(await addObjectToList({objectListId: 7, objectIri: iri(1)})).toEqual(
      {
        ok: false,
        reason: 'notAllowed',
      }
    );
    expect(mockDb.addObject).not.toHaveBeenCalled();
  });

  it('lets any member remove an object, after finding which list it is in', async () => {
    signedIn('user_1');
    mockDb.findItem.mockResolvedValue({id: 21, objectListId: 7});
    expect(await removeObjectFromList({itemId: 21})).toEqual({ok: true});
    expect(mockDb.get).toHaveBeenCalledWith(7);
    expect(mockDb.deleteObject).toHaveBeenCalledWith(21);
  });

  it('refuses to remove an object for someone outside the community', async () => {
    signedIn('user_1', [{organization: other, permissions: []}]);
    mockDb.findItem.mockResolvedValue({id: 21, objectListId: 7});
    expect(await removeObjectFromList({itemId: 21})).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    expect(mockDb.deleteObject).not.toHaveBeenCalled();
  });

  it('lets any member create a list, made by the signed-in user', async () => {
    signedIn('user_1');
    mockDb.create.mockResolvedValue([{id: 8}]);
    expect(await createList({communityId: 'org_1', name: 'Pijpen'})).toEqual({
      ok: true,
      id: 8,
    });
    expect(mockDb.create).toHaveBeenCalledWith(
      expect.objectContaining({
        communityId: 'org_1',
        name: 'Pijpen',
        createdBy: 'user_1',
      })
    );
  });

  it('refuses to create a list in a community the user is not in', async () => {
    signedIn('user_1');
    expect(await createList({communityId: 'org_2', name: 'Pijpen'})).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    expect(mockDb.create).not.toHaveBeenCalled();
  });

  it('lets the maker rename their list, keeping them as its maker', async () => {
    signedIn('user_maker');
    expect(await updateList({id: 7, name: 'Hoeden en petten'})).toEqual({
      ok: true,
    });
    expect(mockDb.update).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 7,
        name: 'Hoeden en petten',
        createdBy: 'user_maker',
        communityId: 'org_1',
      })
    );
  });

  it('lets the administrator rename a list, without becoming its maker', async () => {
    signedIn('user_admin', [asAdmin]);
    expect(await updateList({id: 7, name: 'Hoeden en petten'})).toEqual({
      ok: true,
    });
    expect(mockDb.update).toHaveBeenCalledWith(
      expect.objectContaining({createdBy: 'user_maker'})
    );
  });

  it('refuses another member renaming or deleting a list', async () => {
    signedIn('user_other');
    expect(await updateList({id: 7, name: 'x'})).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    expect(await deleteList({id: 7})).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    expect(mockDb.update).not.toHaveBeenCalled();
    expect(mockDb.deleteList).not.toHaveBeenCalled();
  });

  it('lets the maker and the administrator delete a list', async () => {
    signedIn('user_maker');
    expect(await deleteList({id: 7})).toEqual({ok: true});
    signedIn('user_admin', [asAdmin]);
    expect(await deleteList({id: 7})).toEqual({ok: true});
    expect(mockDb.deleteList).toHaveBeenCalledTimes(2);
  });
});
