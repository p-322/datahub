import {objectLists, objectItems} from './db/schema';
import {insertObjectItemSchema, insertObjectListSchema} from './db/validation';
import {sql} from 'drizzle-orm';
import {db} from './db/connection';
import {iriToHash} from './iri-to-hash';
import {DBQueryConfig, and, asc, eq, inArray} from 'drizzle-orm';
import {ObjectList} from './db/types';

interface Option {
  withObjects?: boolean;
  limitObjects?: number;
  objectIri?: string;
}

export async function getByCommunityId(
  communityId: string,
  {withObjects, limitObjects, objectIri}: Option = {withObjects: false}
  // Explicitly set the return type, or else `objects` will not be included.
): Promise<ObjectList[]> {
  const options: DBQueryConfig = {};

  if (withObjects) {
    options.with = {
      objects: limitObjects ? {limit: limitObjects} : true,
    };
  }

  if (objectIri) {
    const objectId = iriToHash(objectIri);
    options.with = {
      objects: {
        where: (objectItems, {eq}) => eq(objectItems.objectId, objectId),
      },
    };
  }

  return db.query.objectLists.findMany({
    ...options,
    where: (objectLists, {eq}) => eq(objectLists.communityId, communityId),
  });
}

export async function find(id: number) {
  return db.query.objectLists.findFirst({
    where: (objectLists, {eq}) => eq(objectLists.id, id),
    with: {
      objects: true,
    },
  });
}

export async function countByCommunityId(communityId: string) {
  const result = await db
    // Postgres returns count(*) as bigint, which the driver hands over as a
    // string; cast to int and map to a JS number.
    .select({count: sql<number>`count(*)::int`.mapWith(Number)})
    .from(objectLists)
    .where(eq(objectLists.communityId, communityId));

  // We assume that the aggregations with `count` always returns an array with one value that is an object with the count prop
  return result[0].count;
}

export interface ObjectListStats {
  objectCount: number;
  // When the newest object still in the list was added.
  lastAddedAt: Date | null;
}

/**
 * How many objects each of a community's lists holds, and when the newest of
 * them was added, in one query.
 *
 * The list's own `updated_at` is not that date. The trigger that sets it fires
 * on UPDATE of object_list, which is a rename or a new description; adding or
 * removing an object touches object_item and leaves the list's row alone.
 *
 * A list with no objects has no row here: callers read a missing entry as zero
 * objects and no date.
 */
export async function statsByCommunityId(
  communityId: string
): Promise<Map<number, ObjectListStats>> {
  const rows = await db
    .select({
      objectListId: objectItems.objectListId,
      // Postgres returns count(*) as bigint, which the driver hands over as a
      // string; cast to int and map to a JS number.
      objectCount: sql<number>`count(*)::int`.mapWith(Number),
      lastAddedAt: sql<Date>`max(${objectItems.createdAt})`.mapWith(
        objectItems.createdAt
      ),
    })
    .from(objectItems)
    .innerJoin(objectLists, eq(objectItems.objectListId, objectLists.id))
    .where(eq(objectLists.communityId, communityId))
    .groupBy(objectItems.objectListId);

  return new Map(
    rows.map(row => [
      row.objectListId,
      {objectCount: row.objectCount, lastAddedAt: row.lastAddedAt},
    ])
  );
}

interface CreateProps {
  communityId: string;
  name: string;
  createdBy: string;
  description?: string;
}

export async function create({
  communityId,
  name,
  createdBy,
  description,
}: CreateProps) {
  const objectList = insertObjectListSchema.parse({
    communityId,
    name,
    description,
    createdBy,
  });

  // Postgres has no insertId; return the new row's id explicitly.
  return db
    .insert(objectLists)
    .values(objectList)
    .returning({id: objectLists.id});
}

interface UpdateProps {
  id: number;
  communityId: string;
  name: string;
  createdBy: string;
  description?: string;
}

export async function update({
  id,
  communityId,
  name,
  createdBy,
  description,
}: UpdateProps) {
  const objectList = insertObjectListSchema.parse({
    communityId,
    name,
    description,
    createdBy,
  });

  return db.update(objectLists).set(objectList).where(eq(objectLists.id, id));
}

interface AddObjectProps {
  objectListId: number;
  objectIri: string;
  createdBy: string;
}

export async function addObject({
  objectListId,
  objectIri,
  createdBy,
}: AddObjectProps) {
  const objectItem = insertObjectItemSchema.parse({
    objectListId,
    objectIri,
    createdBy,
    objectId: iriToHash(objectIri),
  });

  return db.insert(objectItems).values(objectItem);
}

export async function deleteObject(id: number) {
  return db.delete(objectItems).where(eq(objectItems.id, id));
}

export async function deleteList(id: number) {
  // The FK object_item.object_list_id is ON DELETE CASCADE, so deleting the
  // list removes its items; the explicit item delete is kept as belt-and-braces.
  return db.transaction(async tx => {
    await tx.delete(objectItems).where(eq(objectItems.objectListId, id));
    await tx.delete(objectLists).where(eq(objectLists.id, id));
  });
}

// Request 6 (decided by the owner on 2026-12-14): a whole search added to a
// list, undone, counted; a list and an item read on their own; a list in
// pages.

// Rows per insert: 1,000 rows of four values stay far below Postgres's
// 65,535 parameters, and a search holds at most 10,000 objects.
const batchSize = 1000;

// Adds the objects to the list, all or none. Objects already in the list are
// skipped (the unique key on object and list); the ids of the rows made are
// returned, so the add can be undone exactly.
export async function addObjects({
  objectListId,
  objectIris,
  createdBy,
}: {
  objectListId: number;
  objectIris: string[];
  createdBy: string;
}): Promise<{addedIds: number[]}> {
  if (objectIris.length === 0) return {addedIds: []};

  const rows = objectIris.map(objectIri =>
    insertObjectItemSchema.parse({
      objectListId,
      objectIri,
      createdBy,
      objectId: iriToHash(objectIri),
    })
  );

  return db.transaction(async tx => {
    const addedIds: number[] = [];
    for (let start = 0; start < rows.length; start += batchSize) {
      const made = await tx
        .insert(objectItems)
        .values(rows.slice(start, start + batchSize))
        .onConflictDoNothing()
        .returning({id: objectItems.id});
      addedIds.push(...made.map(row => row.id));
    }
    return {addedIds};
  });
}

// How many of the objects the list holds already.
export async function countInList({
  objectListId,
  objectIris,
}: {
  objectListId: number;
  objectIris: string[];
}): Promise<number> {
  if (objectIris.length === 0) return 0;

  const result = await db
    .select({count: sql<number>`count(*)::int`.mapWith(Number)})
    .from(objectItems)
    .where(
      and(
        eq(objectItems.objectListId, objectListId),
        inArray(objectItems.objectId, objectIris.map(iriToHash))
      )
    );
  return result[0]?.count ?? 0;
}

// Removes the given items, only where they are in the given list.
export async function deleteObjects({
  objectListId,
  ids,
}: {
  objectListId: number;
  ids: number[];
}): Promise<void> {
  if (ids.length === 0) return;
  await db
    .delete(objectItems)
    .where(
      and(
        eq(objectItems.objectListId, objectListId),
        inArray(objectItems.id, ids)
      )
    );
}

// A list without its objects, for checking who may change it.
export async function get(id: number) {
  const [list] = await db
    .select({
      id: objectLists.id,
      name: objectLists.name,
      description: objectLists.description,
      communityId: objectLists.communityId,
      createdBy: objectLists.createdBy,
    })
    .from(objectLists)
    .where(eq(objectLists.id, id))
    .limit(1);
  return list;
}

// Which list an item is in.
export async function findItem(
  id: number
): Promise<{id: number; objectListId: number} | undefined> {
  const [item] = await db
    .select({id: objectItems.id, objectListId: objectItems.objectListId})
    .from(objectItems)
    .where(eq(objectItems.id, id))
    .limit(1);
  return item;
}

// One page of a list's items, in the order they were added, and how many
// the list holds.
export async function pageOfList({
  objectListId,
  page,
  size,
}: {
  objectListId: number;
  page: number;
  size: number;
}): Promise<{total: number; items: {id: number; objectIri: string}[]}> {
  const [counted] = await db
    .select({count: sql<number>`count(*)::int`.mapWith(Number)})
    .from(objectItems)
    .where(eq(objectItems.objectListId, objectListId));

  const items = await db
    .select({id: objectItems.id, objectIri: objectItems.objectIri})
    .from(objectItems)
    .where(eq(objectItems.objectListId, objectListId))
    .orderBy(asc(objectItems.id))
    .limit(size)
    .offset((Math.max(1, page) - 1) * size);

  return {total: counted?.count ?? 0, items};
}

// A list as a sub-collection (spec of 2026-12-16).

// Every object of a list, as its IRI: the search on the list's page keeps to
// these.
export async function irisOfList(objectListId: number): Promise<string[]> {
  const rows = await db
    .select({objectIri: objectItems.objectIri})
    .from(objectItems)
    .where(eq(objectItems.objectListId, objectListId));
  return rows.map(row => row.objectIri);
}

// "Remove from list" with no search: the list stays, empty. Gives how many
// objects went.
export async function deleteAllObjects(objectListId: number): Promise<number> {
  const gone = await db
    .delete(objectItems)
    .where(eq(objectItems.objectListId, objectListId))
    .returning({id: objectItems.id});
  return gone.length;
}

// "Remove from list" with a search, and the x on a tile: the objects by their
// IRIs, found by their hashes, in statements of 1,000, in one transaction.
// Gives how many went.
export async function deleteObjectsByIri({
  objectListId,
  objectIris,
}: {
  objectListId: number;
  objectIris: string[];
}): Promise<number> {
  if (objectIris.length === 0) return 0;
  const hashes = objectIris.map(iriToHash);
  return db.transaction(async tx => {
    let removed = 0;
    for (let start = 0; start < hashes.length; start += batchSize) {
      const gone = await tx
        .delete(objectItems)
        .where(
          and(
            eq(objectItems.objectListId, objectListId),
            inArray(
              objectItems.objectId,
              hashes.slice(start, start + batchSize)
            )
          )
        )
        .returning({id: objectItems.id});
      removed += gone.length;
    }
    return removed;
  });
}
