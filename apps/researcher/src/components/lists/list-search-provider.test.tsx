/**
 * @jest-environment jsdom
 */
import {cleanup, render, screen} from '@testing-library/react';
import {
  defaultLimit,
  ListProvider,
  ListView,
  useListStore,
} from '@p-322/list-store';
import {ListSearchProvider} from './list-search-provider';

// A list's page has its own search state, as the search page has (fault
// found by the owner on 2026-12-16): without it, the page took the
// communities page's, so changing the view or the page size went to
// /communities, with that page's sorting and page size.

afterEach(cleanup);

function Probe() {
  const baseUrl = useListStore(s => s.baseUrl);
  const limit = useListStore(s => s.defaultLimit);
  const view = useListStore(s => s.defaultView);
  return <p data-testid="probe">{`${baseUrl} ${limit} ${view}`}</p>;
}

it("keeps the search on the list's own address, with the search page's defaults", () => {
  render(
    <ListProvider
      baseUrl="/communities"
      defaultSortBy="createdAtDesc"
      defaultLimit={100}
    >
      <ListSearchProvider communitySlug="rotterdam" listId={7}>
        <Probe />
      </ListSearchProvider>
    </ListProvider>
  );

  expect(screen.getByTestId('probe').textContent).toBe(
    `/communities/rotterdam/7 ${defaultLimit} ${ListView.Grid}`
  );
});
