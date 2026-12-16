/**
 * @jest-environment jsdom
 */
// The global jest: with an import from @jest/globals the mocks below are not
// hoisted above the imports.
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {Notifications, useNotifications} from '@p-322/ui';
import messages from '@/messages/en/messages.json';

// "Remove from list" in the bar of a list's page (spec of 2026-12-16; canvas
// board 21): one question with the count, on the button too; with no search,
// every object of the list, and the list stays. No limit. Then a
// notification, and the page reads the list again.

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

describe('removing the search from a list', () => {
  it('asks with the count, then removes, tells and reads the list again', async () => {
    mockRemove.mockResolvedValue({ok: true, removed: 6140});
    await click(show(6140, 'q=abc'));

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
    await click(show(8912, ''));

    const dialog = screen.getByRole('dialog', {
      name: 'Remove all 8,912 objects from this list?',
    });
    expect(dialog.textContent).toMatch(/stays/);
    expect(
      screen.getByRole('button', {name: 'Remove all objects'})
    ).toBeTruthy();
  });

  it('has no limit: more than 10,000 objects can be removed', async () => {
    await click(show(25000, 'q=abc', 30000));

    expect(
      screen.getByRole('button', {name: 'Remove 25,000 objects'})
    ).toBeTruthy();
  });

  it('removes nothing on Cancel', async () => {
    await click(show(6140, 'q=abc'));
    await click(screen.getByRole('button', {name: 'Cancel'}));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it('is greyed out when the search finds nothing', () => {
    const button = show(0, 'q=abc') as HTMLButtonElement;

    expect(button.disabled).toBe(true);
  });
});
