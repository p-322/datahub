// The search state of a list's page (a list as a sub-collection, spec of
// 2026-12-16): the search page's, on the list's own address. Without it the
// page took the communities page's, so changing the view or the page size
// went to /communities (fault found by the owner on 2026-12-16). A server
// component, as the objects layout: the sort settings stay on the server.
import {ReactNode} from 'react';
import {ListView, defaultImageFetchMode, defaultLimit} from '@p-322/list-store';
import {ChipsListProvider} from '@/components/search/connected';
import {defaultSortByUserOption} from '@/app/[locale]/objects/sort-mapping';

export function ListSearchProvider({
  communitySlug,
  listId,
  children,
}: {
  communitySlug: string;
  listId: number;
  children: ReactNode;
}) {
  return (
    <ChipsListProvider
      baseUrl={`/communities/${communitySlug}/${listId}`}
      defaultSortBy={defaultSortByUserOption}
      defaultImageFetchMode={defaultImageFetchMode}
      defaultView={ListView.Grid}
      defaultLimit={defaultLimit}
    >
      {children}
    </ChipsListProvider>
  );
}
