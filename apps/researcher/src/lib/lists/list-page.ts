// A list's page in pages (request 6, decided by the owner on 2026-12-14):
// 48 objects to a page, the objects of a page fetched in one request. An
// object the index no longer holds keeps its place, so it can still be
// removed from the list.
import type {HeritageObject} from '@p-322/api';
import {objectList} from '@p-322/database';
import heritageObjects from '@/lib/heritage-objects-instance';

export const listPageSize = 48;

export async function listPage({
  objectListId,
  page,
  locale,
}: {
  objectListId: number;
  page: number;
  locale: string;
}): Promise<{
  total: number;
  pages: number;
  page: number;
  entries: {
    itemId: number;
    objectIri: string;
    object: HeritageObject | undefined;
  }[];
}> {
  const {total, items} = await objectList.pageOfList({
    objectListId,
    page,
    size: listPageSize,
  });
  const pages = Math.ceil(total / listPageSize);
  if (items.length === 0) return {total, pages, page, entries: []};

  const objects = await heritageObjects.getByIds({
    ids: items.map(item => item.objectIri),
    locale: locale === 'nl' ? 'nl' : 'en',
  });
  const byId = new Map(objects.map(object => [object.id, object]));
  return {
    total,
    pages,
    page,
    entries: items.map(item => ({
      itemId: item.id,
      objectIri: item.objectIri,
      object: byId.get(item.objectIri),
    })),
  };
}

// ?page= as a page number; anything else is the first page.
export function pageFromSearchParams(searchParams: {
  page?: string | string[];
}): number {
  const value = Array.isArray(searchParams.page)
    ? searchParams.page[0]
    : searchParams.page;
  return value !== undefined && /^[1-9]\d*$/.test(value) ? Number(value) : 1;
}
