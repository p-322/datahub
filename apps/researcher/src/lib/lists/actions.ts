'use server';

// The server side of a community's lists (request 6 and the rights decided
// by the owner on 2026-12-14). Every action reads who is signed in, and their
// memberships, from Clerk; nothing about the user, the community or the
// objects of a search is taken from the browser. The browser sends the
// search, as in the address, and the list.
import {auth, clerkClient} from '@clerk/nextjs/server';
import {revalidatePath} from 'next/cache';
import {objectList} from '@p-322/database';
import heritageObjects from '@/lib/heritage-objects-instance';
import {chipsFromSearchParams, SearchParams} from '@/lib/search-chips';
import {listRights, ListRights} from './rights';
import {addToListMax} from './limit';

type Refusal = {ok: false; reason: 'signedOut' | 'notAllowed' | 'noList'};
type TooMany = {ok: false; reason: 'tooMany'; total: number};
type Community = {id: string; slug: string; name: string};
type Membership = {
  organization: {id: string; slug: string | null; name: string};
  permissions: string[];
};

const refuse = (reason: Refusal['reason']): Refusal => ({ok: false, reason});

async function signedInUser() {
  const {userId} = await auth();
  return userId ?? null;
}

async function membershipsOf(userId: string): Promise<Membership[]> {
  const client = await clerkClient();
  const {data} = await client.users.getOrganizationMembershipList({userId});
  return data as unknown as Membership[];
}

async function membershipIn(userId: string, communityId: string | null) {
  if (!communityId) return undefined;
  const memberships = await membershipsOf(userId);
  return memberships.find(m => m.organization.id === communityId);
}

const communityOf = (membership: Membership): Community => ({
  id: membership.organization.id,
  slug: membership.organization.slug ?? membership.organization.id,
  name: membership.organization.name,
});

// The list, and what the signed-in user may do with it; or why not.
async function withList(
  objectListId: number,
  right: keyof ListRights
): Promise<
  | {
      userId: string;
      list: NonNullable<Awaited<ReturnType<typeof objectList.get>>>;
      membership: Membership;
    }
  | Refusal
> {
  const userId = await signedInUser();
  if (!userId) return refuse('signedOut');
  const list = await objectList.get(objectListId);
  if (!list) return refuse('noList');
  const membership = await membershipIn(userId, list.communityId);
  if (!listRights({userId, membership, list})[right]) {
    return refuse('notAllowed');
  }
  return {userId, list, membership: membership!};
}

function revalidateLists(membership: Membership) {
  revalidatePath(
    `/[locale]/communities/${communityOf(membership).slug}`,
    'layout'
  );
}

// The objects of the search in the address: the same chips as the results
// page.
function chipsOf(query: string) {
  const searchParams: SearchParams = {};
  const params = new URLSearchParams(query);
  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);
    searchParams[key] = values.length === 1 ? values[0] : values;
  }
  return chipsFromSearchParams(searchParams);
}

async function idsOf(query: string, locale: string) {
  return heritageObjects.idsOfSearch({
    locale: locale === 'nl' ? 'nl' : 'en',
    chips: chipsOf(query),
    max: addToListMax,
  });
}

export async function myLists(): Promise<
  {community: Community; lists: {id: number; name: string}[]}[]
> {
  const userId = await signedInUser();
  if (!userId) return [];
  const memberships = await membershipsOf(userId);
  return Promise.all(
    memberships.map(async membership => {
      const lists = await objectList.getByCommunityId(
        membership.organization.id
      );
      return {
        community: communityOf(membership),
        lists: lists.map(list => ({id: list.id, name: list.name})),
      };
    })
  );
}

export async function previewSearchForList({
  query,
  objectListId,
  locale,
}: {
  query: string;
  objectListId: number;
  locale: string;
}): Promise<{ok: true; total: number; alreadyIn: number} | Refusal | TooMany> {
  const allowed = await withList(objectListId, 'add');
  if ('reason' in allowed) return allowed;
  const {total, ids} = await idsOf(query, locale);
  if (!ids) return {ok: false, reason: 'tooMany', total};
  const alreadyIn = await objectList.countInList({
    objectListId,
    objectIris: ids,
  });
  return {ok: true, total, alreadyIn};
}

export async function addSearchToList({
  query,
  objectListId,
  locale,
}: {
  query: string;
  objectListId: number;
  locale: string;
}): Promise<
  | {ok: true; added: number; alreadyIn: number; addedIds: number[]}
  | Refusal
  | TooMany
> {
  const allowed = await withList(objectListId, 'add');
  if ('reason' in allowed) return allowed;
  const {total, ids} = await idsOf(query, locale);
  if (!ids) return {ok: false, reason: 'tooMany', total};
  const {addedIds} = await objectList.addObjects({
    objectListId,
    objectIris: ids,
    createdBy: allowed.userId,
  });
  revalidateLists(allowed.membership);
  return {
    ok: true,
    added: addedIds.length,
    alreadyIn: ids.length - addedIds.length,
    addedIds,
  };
}

export async function undoAddToList({
  objectListId,
  ids,
}: {
  objectListId: number;
  ids: number[];
}): Promise<{ok: true} | Refusal> {
  const allowed = await withList(objectListId, 'remove');
  if ('reason' in allowed) return allowed;
  await objectList.deleteObjects({objectListId, ids});
  revalidateLists(allowed.membership);
  return {ok: true};
}

export async function addObjectToList({
  objectListId,
  objectIri,
}: {
  objectListId: number;
  objectIri: string;
}): Promise<{ok: true} | Refusal> {
  const allowed = await withList(objectListId, 'add');
  if ('reason' in allowed) return allowed;
  await objectList.addObject({
    objectListId,
    objectIri,
    createdBy: allowed.userId,
  });
  revalidateLists(allowed.membership);
  return {ok: true};
}

export async function removeObjectFromList({
  itemId,
}: {
  itemId: number;
}): Promise<{ok: true} | Refusal> {
  if (!(await signedInUser())) return refuse('signedOut');
  const item = await objectList.findItem(itemId);
  if (!item) return refuse('noList');
  const allowed = await withList(item.objectListId, 'remove');
  if ('reason' in allowed) return allowed;
  await objectList.deleteObject(itemId);
  revalidateLists(allowed.membership);
  return {ok: true};
}

export async function createList({
  communityId,
  name,
  description,
}: {
  communityId: string;
  name: string;
  description?: string;
}): Promise<{ok: true; id: number} | Refusal> {
  const userId = await signedInUser();
  if (!userId) return refuse('signedOut');
  const membership = await membershipIn(userId, communityId);
  if (!listRights({userId, membership}).create) return refuse('notAllowed');
  const [made] = await objectList.create({
    communityId,
    name,
    description,
    createdBy: userId,
  });
  revalidateLists(membership!);
  return {ok: true, id: made.id};
}

export async function updateList({
  id,
  name,
  description,
}: {
  id: number;
  name: string;
  description?: string;
}): Promise<{ok: true} | Refusal> {
  const allowed = await withList(id, 'rename');
  if ('reason' in allowed) return allowed;
  // The maker stays who made the list, also when the administrator renames
  // it.
  await objectList.update({
    id,
    communityId: allowed.list.communityId!,
    name,
    description,
    createdBy: allowed.list.createdBy,
  });
  revalidateLists(allowed.membership);
  return {ok: true};
}

export async function deleteList({
  id,
}: {
  id: number;
}): Promise<{ok: true} | Refusal> {
  const allowed = await withList(id, 'delete');
  if ('reason' in allowed) return allowed;
  await objectList.deleteList(id);
  revalidateLists(allowed.membership);
  return {ok: true};
}

// A list as a sub-collection (spec of 2026-12-16).

// "Remove from list": the objects of the search on the list's page, as in its
// address; with no search, every object of the list, and the list stays. No
// limit. Any member.
export async function removeSearchFromList({
  query,
  objectListId,
  locale,
}: {
  query: string;
  objectListId: number;
  locale: string;
}): Promise<{ok: true; removed: number} | Refusal> {
  const allowed = await withList(objectListId, 'remove');
  if ('reason' in allowed) return allowed;
  const chips = chipsOf(query);
  let removed: number;
  if (chips.length === 0) {
    removed = await objectList.deleteAllObjects(objectListId);
  } else {
    const objectIds = await objectList.irisOfList(objectListId);
    const found = await heritageObjects.allIdsOfSearch({
      locale: locale === 'nl' ? 'nl' : 'en',
      chips,
      objectIds,
    });
    removed = await objectList.deleteObjectsByIri({
      objectListId,
      objectIris: found,
    });
  }
  revalidateLists(allowed.membership);
  return {ok: true, removed};
}

// The selection on a list's page (spec of 2026-12-16; canvas board 22): the
// objects by their IRIs. Any member.
export async function removeIrisFromList({
  objectListId,
  objectIris,
}: {
  objectListId: number;
  objectIris: string[];
}): Promise<{ok: true; removed: number} | Refusal> {
  const allowed = await withList(objectListId, 'remove');
  if ('reason' in allowed) return allowed;
  const removed = await objectList.deleteObjectsByIri({
    objectListId,
    objectIris,
  });
  revalidateLists(allowed.membership);
  return {ok: true, removed};
}
