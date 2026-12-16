/**
 * @jest-environment jsdom
 */
// The global jest: with an import from @jest/globals the mocks below are not
// hoisted above the imports.
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {Notifications, useNotifications} from '@p-322/ui';
import messages from '@/messages/en/messages.json';
import {useListSelection} from '@/lib/lists/selection-store';

// "Remove from list" in the bar of a list's page (spec of 2026-12-16; canvas
// boards 21 and 22): two choices (owner, 2026-12-16 16:14). Removing the
// search's objects asks once with the count, on the button too; with no
// search, every object of the list, and the list stays. No limit. Then a
// notification, and the page reads the list again. Selecting starts the
// selection, for this list and search.

const mockRemove = jest.fn();
jest.mock('@/lib/lists/actions', () => ({
  removeSearchFromList: (...a: unknown[]) => mockRemove(...a),
}));

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({refresh: mockRefresh}),
  // For next-intl's useLocale and the notifications.
  useParams: () => ({}),
  usePathname: () => '/en/communities/rotterdam/7',
}));

// eslint-disable-next-line import/first
import {RemoveFromList} from './remove-from-list';

beforeEach(() => {
  jest.clearAllMocks();
  useNotifications.getState().reset();
});

afterEach(cleanup);

function show(total: number, query: string, listTotal = 8912) {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <RemoveFromList
        objectListId={7}
        listName="Textiel uit Suriname"
        total={total}
        listTotal={listTotal}
        query={query}
      />
      <Notifications prefixFilters={['removeFromList']} />
    </NextIntlClientProvider>
  );
  return screen.getByRole('button', {name: /Remove from list/});
}

async function click(element: HTMLElement) {
  await act(async () => {
    fireEvent.click(element);
  });
}

// "Remove from list", then the first choice: the search's objects.
async function chooseSearch(button: HTMLElement, count: string) {
  await click(button);
  await click(
    screen.getByRole('menuitem', {name: new RegExp(`Remove ${count} objects`)})
  );
}

describe('removing the search from a list', () => {
  it('asks with the count, then removes, tells and reads the list again', async () => {
    mockRemove.mockResolvedValue({ok: true, removed: 6140});
    await chooseSearch(show(6140, 'q=abc'), '6,140');

    const dialog = screen.getByRole('dialog', {
      name: 'Remove 6,140 objects from this list?',
    });
    expect(dialog.textContent).toContain('Textiel uit Suriname');
    expect(dialog.textContent).toContain('2,772');
    await click(screen.getByRole('button', {name: 'Remove 6,140 objects'}));

    expect(mockRemove).toHaveBeenCalledWith({
      objectListId: 7,
      query: 'q=abc',
      locale: 'en',
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(
      screen.getByText('6,140 objects removed from “Textiel uit Suriname”.')
    ).toBeTruthy();
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('asks about the whole list when there is no search; the list stays', async () => {
    await chooseSearch(show(8912, ''), '8,912');

    const dialog = screen.getByRole('dialog', {
      name: 'Remove all 8,912 objects from this list?',
    });
    expect(dialog.textContent).toMatch(/stays/);
    expect(
      screen.getByRole('button', {name: 'Remove all objects'})
    ).toBeTruthy();
  });

  it('has no limit: more than 10,000 objects can be removed', async () => {
    await chooseSearch(show(25000, 'q=abc', 30000), '25,000');

    expect(
      screen.getByRole('button', {name: 'Remove 25,000 objects'})
    ).toBeTruthy();
  });

  it('removes nothing on Cancel', async () => {
    await chooseSearch(show(6140, 'q=abc'), '6,140');
    await click(screen.getByRole('button', {name: 'Cancel'}));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it('offers the two choices first, asking nothing yet', async () => {
    await click(show(6140, 'q=abc'));

    expect(screen.getAllByRole('menuitem').map(m => m.textContent)).toEqual([
      expect.stringContaining('Remove 6,140 objects'),
      expect.stringContaining('Select objects to remove'),
    ]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('starts selecting for this list and search', async () => {
    act(() => useListSelection.getState().stop());
    await click(show(6140, 'q=abc'));
    await click(
      screen.getByRole('menuitem', {name: /Select objects to remove/})
    );

    expect(useListSelection.getState()).toMatchObject({
      active: true,
      listId: 7,
      query: 'q=abc',
    });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(mockRemove).not.toHaveBeenCalled();
    act(() => useListSelection.getState().stop());
  });

  it('is greyed out when the search finds nothing', () => {
    const button = show(0, 'q=abc') as HTMLButtonElement;

    expect(button.disabled).toBe(true);
  });
});
