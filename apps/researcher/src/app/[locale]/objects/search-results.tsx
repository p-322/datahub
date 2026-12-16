import {RecordPage} from '@/components/back/record-page';
import heritageObjects from '@/lib/heritage-objects-instance';
import {getTranslations, getLocale} from 'next-intl/server';
import HeritageObjectList from './heritage-object-list';
import {defaultSortByUserOption, sortMapping} from './sort-mapping';
import {
  defaultLimit,
  fromSearchParamsToSearchOptions,
  getClientSortBy,
  ImageFetchMode,
  ListView,
  Type as SearchParamType,
} from '@p-322/list-store';
import {
  HeritageObjectSearchResult,
  SearchResultFilter,
  SortBy,
  SortByEnum,
  SortOrder,
  SortOrderEnum,
} from '@p-322/api';
import {
  MultiSelectFacet,
  SearchableMultiSelectFacet,
  TreeFacet,
  Paginator,
} from '@p-322/ui/list';
import {
  Notifications,
  SmallScreenSubMenu,
  SubMenuButton,
  SubMenuDialog,
} from '@p-322/ui';
import {AdjustmentsHorizontalIcon} from '@heroicons/react/20/solid';
import {ElementType, Fragment, ReactNode} from 'react';
import {unstable_cache} from 'next/cache';
import {buildDateScale} from '@/lib/date-scale';
import {ListStoreUpdater} from '@/components/list-store-updater';
import {LocaleEnum} from '@/definitions';
import {ResultsHeading} from '@/components/results/heading';
import {ConnectedSortMenu, ConnectedViewMenu} from '@/components/results/menus';
import {
  ConnectedChipRow,
  ChipFacetTicks,
  ConnectedDateBlock,
  ConnectedResultsOverview,
  ConnectedSearchBox,
} from '@/components/search/connected';
import {chipsFromSearchParams, filtersFromChips} from '@/lib/search-chips';
import {SearchHelp} from '@/components/search/search-help';
import {DownloadMenu} from '@/components/search/download-menu';
import {AddToListMenu} from '@/components/search/add-to-list-menu';
import {HistoryLink} from '@/components/history/history-link';
import {RemoveFromList} from '@/components/lists/remove-from-list';
import {SelectionBar} from '@/components/lists/selection-bar';
import {ProtectList} from '@/lib/lists/protect-list';
import {settings} from '@p-322/content';
import {ChipFacet, chipFacets} from '@p-322/api';

// Revalidate the page every n seconds
export const revalidate = 60;

interface FilterSetting {
  name: keyof HeritageObjectSearchResult['filters'];
  searchParamType: SearchParamType;
}

const filterSettings: ReadonlyArray<FilterSetting> = [
  {name: 'locations', searchParamType: 'array'},
  {name: 'types', searchParamType: 'array'},
  {name: 'subjects', searchParamType: 'array'},
  {name: 'publishers', searchParamType: 'array'},
  {name: 'materials', searchParamType: 'array'},
  {name: 'cultures', searchParamType: 'array'},
  {name: 'placesDepicted', searchParamType: 'array'},
  {name: 'creators', searchParamType: 'array'},
  {name: 'centuries', searchParamType: 'array'},
  {name: 'decades', searchParamType: 'array'},
  {name: 'datePrecision', searchParamType: 'array'},
  {name: 'dateOpenness', searchParamType: 'array'},
];

interface Facet {
  name: string;
  // `Component` needs to be uppercase to be valid JSX
  Component: ElementType;
  // Render this facet only when another one has a selection.
  onlyWith?: keyof HeritageObjectSearchResult['filters'];
  // Passed through to the component, for facets that need it.
  props?: Record<string, unknown>;
}

// The two "from"/"to" year boxes are gone. They asked the user to know the
// numbers, they filtered by containment so an object dated 1830/1860 vanished
// from a search for 1840–1850, and an object dated "before 1887" — a sixth of
// everything dated — was dropped the moment a start year was typed, because
// it has no start year to compare. Periods are now browsable buckets read
// from the museum's own dating statement.
//
// The four thesaurus facets filter on their *Path field, whose values are
// whole chains, and TreeFacet renders those as the hierarchy they describe:
// the sidebar keeps the five broadest terms, the modal opens the tree.
// Choosing a broad term finds everything catalogued beneath it.
const facets: ReadonlyArray<Facet> = [
  {name: 'locations', Component: TreeFacet},
  {name: 'types', Component: TreeFacet},
  // Subjects: thousands of distinct terms in the data, where the
  // Triply index had a handful — which is exactly what a tree is for.
  {name: 'subjects', Component: TreeFacet},
  {name: 'materials', Component: TreeFacet},
  // New in the second delivery. Where an object was made is `locations`;
  // what it depicts is its own question, and the culture it belongs to is a
  // third. Both used to land in `subjects` as bare thesaurus IRIs.
  {name: 'placesDepicted', Component: SearchableMultiSelectFacet},
  {name: 'cultures', Component: TreeFacet},
  {name: 'creators', Component: SearchableMultiSelectFacet},
  {name: 'publishers', Component: MultiSelectFacet},
];

// The date facets come out of Elasticsearch as bare keys — 1800, 1830,
// "openStart" — because that is what is indexed. Turning them into "19de
// eeuw", "jaren 1830" and "begin onbekend" is a presentation concern, so it
// happens here rather than in the index.
type Labeller = (
  filters: SearchResultFilter[],
  t: (key: string, values?: Record<string, string | number>) => string
) => SearchResultFilter[];

// Ordering is the facet's job here — it sorts by id, which is the century's
// first year, so it stays chronological in any language.
const asCentury: Labeller = (filters, t) =>
  filters.map(filter => {
    const firstYear = Number(filter.id);
    const ordinal = Math.floor(Math.abs(firstYear) / 100) + 1;
    return {
      ...filter,
      name: t(firstYear < 0 ? 'centuryBeforeCommonEra' : 'century', {
        century: ordinal,
      }),
    };
  });

const asDecade: Labeller = (filters, t) =>
  [...filters]
    .sort((a, b) => Number(a.id) - Number(b.id))
    .map(filter => ({...filter, name: t('decade', {decade: filter.id})}));

// Fixed vocabularies, so each value gets its own message key.
const asTerm =
  (prefix: string): Labeller =>
  (filters, t) =>
    filters.map(filter => ({...filter, name: t(`${prefix}.${filter.id}`)}));

const labellers: Partial<
  Record<keyof HeritageObjectSearchResult['filters'], Labeller>
> = {
  centuries: asCentury,
  decades: asDecade,
  datePrecision: asTerm('datePrecisionValue'),
  dateOpenness: asTerm('dateOpennessValue'),
};

interface FacetMenuProps {
  filters: HeritageObjectSearchResult['filters'];
  selected: Record<string, unknown>;
  // On a list's page (spec of 2026-12-16).
  listId?: number;
  searchLabel?: string;
  // In place of the four date facets, after the places (spec of
  // 2026-12-12, "Search by date").
  dateBlock?: ReactNode;
}

async function FacetMenu({
  filters,
  selected,
  dateBlock,
  listId,
  searchLabel,
}: FacetMenuProps) {
  const t = await getTranslations('Filters');

  // The facets show what the chips hold (decided by the owner on
  // 2026-12-09).
  return (
    <ChipFacetTicks>
      <div className="w-full flex flex-col gap-6">
        <ConnectedSearchBox
          help={<SearchHelp />}
          listId={listId}
          label={searchLabel}
        />
        {facets.map(({name, Component, onlyWith, props}, index) => {
          if (onlyWith !== undefined && !hasSelection(selected[onlyWith])) {
            return null;
          }

          const key = name as keyof HeritageObjectSearchResult['filters'];
          const label = labellers[key];

          return (
            <Fragment key={name}>
              <Component
                title={t(`${name}Filter`)}
                testId={`${name}Filter`}
                filterKey={name}
                filters={label ? label(filters[key], t) : filters[key]}
                {...props}
              />
              {index === 0 && dateBlock}
            </Fragment>
          );
        })}
      </div>
    </ChipFacetTicks>
  );
}

// The search in the address, for the download: without the page, the page
// size or how the results are shown.
function downloadQuery(searchParams: {[filter: string]: string}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (['offset', 'limit', 'view', 'imageFetchMode'].includes(key)) continue;
    for (const one of Array.isArray(value) ? value : [value]) {
      query.append(key, String(one));
    }
  }
  return query.toString();
}

function hasSelection(value: unknown) {
  return Array.isArray(value) && value.length > 0;
}

// A list as a sub-collection (spec of 2026-12-16): the results page limited
// to the list's objects, on the list's own address, with "Remove from list"
// where the search page has "Add to list".
export interface ListScope {
  id: number;
  name: string;
  community: {id: string; slug: string};
  objectIds: string[];
}

interface Props {
  searchParams?: {[filter: string]: string};
  list?: ListScope;
}

// The whole collection's counts by century, for the scale of the date
// slider; they change only with a new index, so once a day is enough.
const collectionDating = unstable_cache(
  () => heritageObjects.collectionDating(),
  ['collection-dating'],
  {revalidate: 86400}
);

export default async function SearchResults({searchParams = {}, list}: Props) {
  const locale = (await getLocale()) as LocaleEnum;

  const searchOptions = fromSearchParamsToSearchOptions({
    sortOptions: {
      SortOrderEnum,
      defaultSortOrder: SortOrder.Descending,
      SortByEnum,
      defaultSortBy: SortBy.DateCreated,
      sortMapping: sortMapping,
    },
    filterKeys: filterSettings.map(({name, searchParamType}) => ({
      name,
      type: searchParamType,
    })),
    searchParams,
    defaultLimit,
  });

  const sortBy = getClientSortBy({
    sortMapping,
    sortPair: {
      sortBy: searchOptions.sortBy,
      sortOrder: searchOptions.sortOrder,
    },
  });

  // The chips are the search: from ?q=, plus what an older address holds.
  const chips = chipsFromSearchParams(searchParams);
  const selectedFilters = filtersFromChips(chips);

  let hasError;
  let searchResult: HeritageObjectSearchResult | undefined;
  try {
    searchResult = await heritageObjects.search({
      ...searchOptions,
      chips,
      locale,
      ...(list ? {objectIds: list.objectIds} : {}),
    });
  } catch (err) {
    hasError = true;
    console.error(err);
  }

  const t = await getTranslations('ObjectSearchResults');
  const tList = await getTranslations('ObjectList');

  // The date block: the scale from the whole collection's counts, kept for a
  // day, or on a list's page the list's own; the bars from this search
  // without its date chip.
  const collection = await (list
    ? heritageObjects.collectionDating({objectIds: list.objectIds})
    : collectionDating()
  ).catch(() => undefined);
  // What the whole list holds, for "6,140 of 8,912 objects": the index's
  // count, so objects it no longer has are not counted (owner, 2026-12-16).
  const listTotal =
    list && chips.length > 0
      ? await heritageObjects
          .search({locale, limit: 1, objectIds: list.objectIds})
          .then(r => r.totalCount)
          .catch(() => undefined)
      : searchResult?.totalCount;
  const scale = buildDateScale(collection?.centuries ?? [], {
    endYear: new Date().getFullYear(),
  });
  const dateBlock =
    scale.length > 0 && searchResult?.dating ? (
      <ConnectedDateBlock scale={scale} histogram={searchResult.dating} />
    ) : null;

  return (
    <>
      {hasError && (
        <div
          className="bg-orange-100 border-l-4 border-orange-500 text-orange-700 p-4 lg:col-span-3 xl:col-span-4"
          role="alert"
          data-testid="fetch-error"
        >
          <p>{t('fetchError')}</p>
        </div>
      )}

      {/* The search page in this tab's trail; a list's page records itself
          (canvas board 23). */}
      {!list && <RecordPage kind="search" />}
      {searchResult && (
        <>
          <ListStoreUpdater
            {...{
              totalCount: searchResult.totalCount,
              offset: searchResult.offset,
              limit: searchResult.limit,
              query: '',
              sortBy,
              selectedFilters,
              baseUrl: list
                ? `/communities/${list.community.slug}/${list.id}`
                : '/objects',
              defaultSortBy: defaultSortByUserOption,
              view: searchParams.view as ListView,
              imageFetchMode: searchParams.imageFetchMode as ImageFetchMode,
            }}
          />
          <aside
            id="facets"
            className="hidden md:block w-full md:w-1/3 lg:w-1/5 order-2 md:order-1"
          >
            <div className="sr-only">
              <h1 tabIndex={0}>Search for objects</h1>
              <h2 tabIndex={0}>Search facets</h2>
            </div>
            <FacetMenu
              filters={searchResult.filters}
              selected={selectedFilters}
              dateBlock={dateBlock}
              listId={list?.id}
              searchLabel={list ? tList('searchInList') : undefined}
            />
          </aside>

          <main
            className="w-full md:w-2/3 lg:w-4/5 order-2 md:order-1"
            id="search-results"
          >
            <SmallScreenSubMenu>
              <SubMenuButton className="md:hidden py-2 px-3 rounded-full bg-accent-300 text-ink-800 transition flex items-center gap-1 text-sm my-2">
                <AdjustmentsHorizontalIcon
                  className="ml-1 h-4 w-4 flex-shrink-0 text-ink-800"
                  aria-hidden="true"
                />
                <span>{t('filters')}</span>
              </SubMenuButton>
              <SubMenuDialog title={t('filters')}>
                <FacetMenu
                  filters={searchResult.filters}
                  selected={selectedFilters}
                  dateBlock={dateBlock}
                  listId={list?.id}
                  searchLabel={list ? tList('searchInList') : undefined}
                />
              </SubMenuDialog>
            </SmallScreenSubMenu>
            {/* Three bands above the results (decided by the owner on
                2026-12-11; canvas screens 9 to 12): the tools, the search,
                the overview. */}
            <div className="flex flex-col gap-3.5 mt-2 mb-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-full sm:w-auto sm:mr-auto">
                  {list ? (
                    <h2
                      className="text-xl font-semibold text-ink-800"
                      tabIndex={0}
                    >
                      {chips.length > 0 && listTotal !== undefined ? (
                        <>
                          {searchResult.totalCount.toLocaleString(locale)}
                          <span className="ml-2 text-sm font-normal text-neutral-600">
                            {tList('listCountOf', {total: listTotal})}
                          </span>
                        </>
                      ) : (
                        tList('listCount', {count: searchResult.totalCount})
                      )}
                    </h2>
                  ) : (
                    <ResultsHeading
                      total={searchResult.totalCount}
                      hasSearch={chips.length > 0}
                    />
                  )}
                </div>
                {/* The buttons: two by two on a phone, in a row above; History,
                    where a site has it, last. */}
                <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
                  <ConnectedSortMenu />
                  <ConnectedViewMenu />
                  <DownloadMenu
                    total={searchResult.totalCount}
                    query={downloadQuery(searchParams)}
                    list={
                      list
                        ? {id: list.id, communitySlug: list.community.slug}
                        : undefined
                    }
                  />
                  {list ? (
                    // On a list's page, for its community's members (spec
                    // of 2026-12-16).
                    <ProtectList communityId={list.community.id} right="remove">
                      <RemoveFromList
                        objectListId={list.id}
                        listName={list.name}
                        total={searchResult.totalCount}
                        listTotal={listTotal ?? searchResult.totalCount}
                        query={downloadQuery(searchParams)}
                      />
                    </ProtectList>
                  ) : (
                    // Request 6 (decided by the owner on 2026-12-14).
                    <AddToListMenu
                      total={searchResult.totalCount}
                      query={downloadQuery(searchParams)}
                    />
                  )}
                  {/* Request 14 (decided by the owner on 2026-12-16). */}
                  <HistoryLink enabled={settings.objectHistory} />
                </div>
              </div>
              <ConnectedChipRow
                facetBuckets={Object.fromEntries(
                  chipFacets.map((facet: ChipFacet) => [
                    facet,
                    (searchResult.filters[facet] ?? []).map(f => ({
                      id: String(f.id),
                      count: f.totalCount,
                    })),
                  ])
                )}
              />
              <ConnectedResultsOverview
                hasSearch={chips.length > 0}
                scale={scale}
                listId={list?.id}
              />
            </div>
            <Notifications prefixFilters={['addToList', 'removeFromList']} />
            {list && (
              // While a member selects objects to remove (canvas board 22).
              // Straight under the results' column, so it sticks to the top
              // of the screen while scrolling.
              <ProtectList communityId={list.community.id} right="remove">
                <SelectionBar
                  objectListId={list.id}
                  listName={list.name}
                  query={downloadQuery(searchParams)}
                  pageObjects={searchResult.heritageObjects.map(o => ({
                    iri: o.id,
                    name: o.name ?? o.nameFallback ?? o.identifier ?? o.id,
                  }))}
                />
              </ProtectList>
            )}
            <HeritageObjectList
              heritageObjects={searchResult.heritageObjects}
              totalCount={searchResult.totalCount}
              removable={
                list
                  ? {objectListId: list.id, communityId: list.community.id}
                  : undefined
              }
            />
            <Paginator />
          </main>
        </>
      )}
    </>
  );
}
