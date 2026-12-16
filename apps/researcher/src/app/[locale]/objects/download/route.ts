// The download of a search (spec agreed with the owner on 2026-12-11):
// /<locale>/objects/download?<the search>&format=csv|xlsx|json gives a zip.
// On a list's page also list=<id>&community=<slug>: the download keeps to the
// list's objects, and its address is the list's page (spec of 2026-12-16).
import {getTranslations} from 'next-intl/server';
import {defaultLimit, fromSearchParamsToSearchOptions} from '@p-322/list-store';
import {SortBy, SortByEnum, SortOrder, SortOrderEnum} from '@p-322/api';
import heritageObjects from '@/lib/heritage-objects-instance';
import {chipsFromSearchParams, SearchParams} from '@/lib/search-chips';
import {searchInWords} from '@/lib/chip-label';
import {buildDownload, DownloadFormat, downloadFormats} from '@/lib/download';
import {sortMapping} from '../sort-mapping';
import {listIdOf} from '@/lib/lists/list-scope';

// The database only where a list is asked for: the search page itself needs
// none.
async function irisOfList(listId: number) {
  const {objectList} = await import('@p-322/database');
  return objectList.irisOfList(listId);
}

export const dynamic = 'force-dynamic';

// The site's address as the user sees it: behind the proxy, the host and
// scheme it forwards.
function siteUrl(request: Request) {
  const url = new URL(request.url);
  const host =
    request.headers.get('x-forwarded-host') ??
    request.headers.get('host') ??
    url.host;
  const scheme =
    request.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '');
  return `${scheme}://${host}`;
}

export async function GET(
  request: Request,
  {params}: {params: {locale: string}}
) {
  const locale = params.locale === 'nl' ? 'nl' : 'en';
  const url = new URL(request.url);
  const format = url.searchParams.get('format') as DownloadFormat;
  if (!downloadFormats.includes(format)) {
    return new Response('Unknown format', {status: 400});
  }

  const searchParams: SearchParams = {};
  for (const key of new Set(url.searchParams.keys())) {
    if (key === 'format' || key === 'list' || key === 'community') continue;
    const values = url.searchParams.getAll(key);
    searchParams[key] = values.length === 1 ? values[0] : values;
  }
  // The order of the results page.
  const {sortBy, sortOrder} = fromSearchParamsToSearchOptions({
    sortOptions: {
      SortOrderEnum,
      defaultSortOrder: SortOrder.Descending,
      SortByEnum,
      defaultSortBy: SortBy.DateCreated,
      sortMapping,
    },
    filterKeys: [],
    searchParams: searchParams as Record<string, string>,
    defaultLimit,
  });
  const chips = chipsFromSearchParams(searchParams);

  const t = await getTranslations({locale});
  const translate = (key: string, values?: Record<string, string | number>) =>
    t(key, values);
  const site = siteUrl(request);
  const search = new URLSearchParams(url.searchParams);
  search.delete('format');
  const listId = listIdOf(url.searchParams);
  const community = url.searchParams.get('community') ?? '';
  search.delete('list');
  search.delete('community');
  const inList =
    listId !== undefined ? {objectIds: await irisOfList(listId)} : {};
  const query = search.toString();
  const address =
    listId !== undefined && /^[a-z0-9-]+$/.test(community)
      ? `${site}/${locale}/communities/${community}/${listId}${
          query ? `?${query}` : ''
        }`
      : `${site}/${locale}/objects?${query}`;

  const result = await buildDownload({
    format,
    chips,
    locale,
    documents: max =>
      heritageObjects.documentsForExport({
        locale,
        chips,
        sortBy,
        sortOrder,
        max,
        ...inList,
      }),
    address,
    siteUrl: site,
    now: new Date(),
    t: translate,
    searchInWords: words =>
      searchInWords(
        words,
        (key, values) => t(`SearchChips.${key}`, values),
        (key, values) => t(`Filters.${key}`, values)
      ),
  });

  if ('tooMany' in result) {
    return new Response(t('Download.tooMany', {count: result.tooMany}), {
      status: 413,
    });
  }
  return new Response(result.bytes, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${result.filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
