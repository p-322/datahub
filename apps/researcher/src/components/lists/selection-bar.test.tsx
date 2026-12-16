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

// The bar while selecting on a list's page (spec of 2026-12-16; canvas board
// 22): how many are selected, the whole page, clear, remove and stop. It
// sticks to the top of the screen. Removing asks once, with the count,
// naming up to three objects; then a notification, the page reads the list
// again, and selecting stops.

const mockRemove = jest.fn();
jest.mock('@/lib/lists/actions', () => ({
  removeIrisFromList: (...a: unknown[]) => mockRemove(...a),
}));

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({refresh: mockRefresh}),
  useParams: () => ({}),
  usePathname: () => '/en/communities/rotterdam/7',
}));

// eslint-disable-next-line import/first
import {SelectionBar} from './selection-bar';

const o = (n: number, name: string) => ({
  iri: `https://data.example.org/objects/${n}`,
  name,
});
const page = [o(1, 'Masker'), o(2, 'Kris'), o(3, 'Klewang'), o(4, 'Hoed')];
const state = () => useListSelection.getState();

beforeEach(() => {
  jest.clearAllMocks();
  useNotifications.getState().reset();
  act(() => state().stop());
});

afterEach(cleanup);

function show(query = 'q=abc') {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <SelectionBar
        objectListId={7}
        listName="Textiel uit Suriname"
        query={query}
        pageObjects={page}
      />
      <Notifications prefixFilters={['removeFromList']} />
    </NextIntlClientProvider>
  );
}

async function click(element: HTMLElement) {
  await act(async () => {
    fireEvent.click(element);
  });
}

describe('the selection bar', () => {
  it('is not there when not selecting', () => {
    show();

    expect(screen.queryByRole('toolbar')).toBeNull();
  });

  it('counts the selection and sticks to the top of the screen', () => {
    act(() => state().start(7, 'q=abc'));
    act(() => state().toggle(page[0]));
    act(() => state().toggle(page[1]));
    show();

    const bar = screen.getByRole('toolbar');
    expect(bar.textContent).toContain('2 objects selected');
    expect(bar.className).toMatch(/sticky/);
  });

  it('selects the whole page, and clears', async () => {
    act(() => state().start(7, 'q=abc'));
    show();

    await click(screen.getByRole('button', {name: 'Select all on this page'}));
    expect(state().selected).toHaveLength(4);

    await click(screen.getByRole('button', {name: 'Clear selection'}));
    expect(state().selected).toHaveLength(0);
  });

  it('cannot remove when nothing is selected', () => {
    act(() => state().start(7, 'q=abc'));
    show();

    expect(
      (screen.getByRole('button', {name: /Remove/}) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it('asks once, naming up to three, then removes, tells and stops', async () => {
    mockRemove.mockResolvedValue({ok: true, removed: 4});
    act(() => state().start(7, 'q=abc'));
    act(() => state().selectAll(page));
    show();

    await click(screen.getByRole('button', {name: 'Remove 4 objects'}));
    const dialog = screen.getByRole('dialog', {
      name: 'Remove 4 selected objects from this list?',
    });
    expect(dialog.textContent).toContain(
      '“Masker”, “Kris”, “Klewang” and 1 more'
    );
    expect(dialog.textContent).toContain('Textiel uit Suriname');
    expect(mockRemove).not.toHaveBeenCalled();

    const confirm = Array.from(dialog.querySelectorAll('button')).find(
      b => b.textContent === 'Remove 4 objects'
    )!;
    await click(confirm);

    expect(mockRemove).toHaveBeenCalledWith({
      objectListId: 7,
      objectIris: page.map(p => p.iri),
    });
    expect(
      screen.getByText('4 objects removed from “Textiel uit Suriname”.')
    ).toBeTruthy();
    expect(mockRefresh).toHaveBeenCalled();
    expect(state().active).toBe(false);
  });

  it('removes nothing on Cancel', async () => {
    act(() => state().start(7, 'q=abc'));
    act(() => state().toggle(page[0]));
    show();

    await click(screen.getByRole('button', {name: 'Remove 1 object'}));
    await click(screen.getByRole('button', {name: 'Cancel'}));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mockRemove).not.toHaveBeenCalled();
    expect(state().selected).toHaveLength(1);
  });

  it('stops selecting and forgets the selection', async () => {
    act(() => state().start(7, 'q=abc'));
    act(() => state().toggle(page[0]));
    show();

    await click(screen.getByRole('button', {name: 'Stop selecting'}));

    expect(state()).toMatchObject({active: false, selected: []});
  });

  it('clears the selection when the search changes', () => {
    act(() => state().start(7, 'q=abc'));
    act(() => state().toggle(page[0]));
    show('q=def');

    expect(state().selected).toHaveLength(0);
    expect(state().active).toBe(true);
  });
});
