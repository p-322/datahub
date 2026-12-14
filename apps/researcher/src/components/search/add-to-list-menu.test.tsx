/**
 * @jest-environment jsdom
 */
// The global jest: with an import from @jest/globals the mocks below are not
// hoisted above the imports.
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {Notifications, useNotifications} from '@p-322/ui';
import messages from '@/messages/en/messages.json';

// "Add to list" in band 1 (request 6, decided by the owner on 2026-12-14):
// a pulldown in the style of the other three; every object of the search
// goes into the list chosen, after one question; the notification says how
// many went in, links to the list and can undo exactly that add. Signed out,
// or in no community, the button is visible but greyed out, with the reason
// as its description. Above 10,000 objects the menu opens with the reason at
// its top and the lists greyed out, as the download does.

const mockUser = jest.fn();
jest.mock('@/lib/user/hooks', () => ({useUser: () => mockUser()}));

const mockActions = {
  myLists: jest.fn(),
  previewSearchForList: jest.fn(),
  addSearchToList: jest.fn(),
  undoAddToList: jest.fn(),
  createList: jest.fn(),
};
jest.mock('@/lib/lists/actions', () => ({
  myLists: (...a: unknown[]) => mockActions.myLists(...a),
  previewSearchForList: (...a: unknown[]) =>
    mockActions.previewSearchForList(...a),
  addSearchToList: (...a: unknown[]) => mockActions.addSearchToList(...a),
  undoAddToList: (...a: unknown[]) => mockActions.undoAddToList(...a),
  createList: (...a: unknown[]) => mockActions.createList(...a),
}));

// eslint-disable-next-line import/first
import {AddToListMenu} from './add-to-list-menu';

const rotterdam = {id: 'org_1', slug: 'rotterdam', name: 'Rotterdam'};
const leiden = {id: 'org_2', slug: 'leiden', name: 'Leiden'};
const member = (community: typeof rotterdam) => ({
  id: `mem_${community.id}`,
  permissions: [],
  role: 'org:member',
  community,
});

function signedIn(memberships = [member(rotterdam), member(leiden)]) {
  mockUser.mockReturnValue({
    isLoaded: true,
    user: {id: 'user_1', communityMemberships: memberships},
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  useNotifications.getState().reset();
  mockActions.myLists.mockResolvedValue([
    {
      community: rotterdam,
      lists: [
        {id: 7, name: 'Hoeden'},
        {id: 9, name: 'Pijpen'},
      ],
    },
    {community: leiden, lists: []},
  ]);
});

afterEach(cleanup);

function show(total = 2345) {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <AddToListMenu total={total} query="q=abc" />
      <Notifications prefixFilters={['addToList']} />
    </NextIntlClientProvider>
  );
  return screen.getByRole('button', {name: /Add to list/}) as HTMLButtonElement;
}

async function open(total = 2345) {
  const button = show(total);
  await act(async () => {
    fireEvent.click(button);
  });
  return button;
}

async function click(element: HTMLElement) {
  await act(async () => {
    fireEvent.click(element);
  });
}

describe('the add-to-list button, when the user cannot use it', () => {
  it('is greyed out for a signed-out user, with the reason, and does not open', async () => {
    mockUser.mockReturnValue({isLoaded: true, user: null});
    const button = show();

    expect(button.disabled).toBe(true);
    expect(button.getAttribute('title')).toBe(
      'Sign in and join a community to add objects to a list'
    );
    expect(button.getAttribute('aria-describedby')).toBeTruthy();
    expect(
      document.getElementById(button.getAttribute('aria-describedby')!)!
        .textContent
    ).toBe('Sign in and join a community to add objects to a list');
    await click(button);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(mockActions.myLists).not.toHaveBeenCalled();
  });

  it('is greyed out for a user in no community', () => {
    signedIn([]);
    expect(show().disabled).toBe(true);
  });
});

describe('the lists to choose from', () => {
  it('shows each community with its lists, and a new list for each', async () => {
    signedIn();
    await open();

    expect(screen.getByText('Add 2,345 objects to a list')).toBeTruthy();
    const menu = screen.getByRole('menu');
    expect(within(menu).getByText('Rotterdam')).toBeTruthy();
    expect(within(menu).getByText('Leiden')).toBeTruthy();
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map(item => item.textContent)
    ).toEqual(['Hoeden', 'Pijpen', 'New list', 'New list']);
    expect(within(menu).getByText('No lists yet')).toBeTruthy();
  });

  it('above 10,000 objects, gives the reason and greys the lists out', async () => {
    signedIn();
    await open(12000);

    expect(
      screen.getByText(
        'Narrow your search to 10,000 objects or fewer to add them to a list.'
      )
    ).toBeTruthy();
    expect(screen.queryAllByRole('menuitem')).toEqual([]);
    const hoeden = screen.getByText('Hoeden').closest('[aria-disabled]');
    expect(hoeden?.getAttribute('aria-disabled')).toBe('true');
    await click(screen.getByText('Hoeden'));
    expect(mockActions.previewSearchForList).not.toHaveBeenCalled();
  });
});

describe('adding the search to a list', () => {
  async function choose(name = 'Hoeden') {
    signedIn();
    await open();
    await click(screen.getByRole('menuitem', {name}));
  }

  it('asks first, with how many objects and how many are already in it', async () => {
    mockActions.previewSearchForList.mockResolvedValue({
      ok: true,
      total: 2345,
      alreadyIn: 44,
    });
    await choose();

    expect(mockActions.previewSearchForList).toHaveBeenCalledWith({
      query: 'q=abc',
      objectListId: 7,
      locale: 'en',
    });
    expect(screen.getByText('Add 2,345 objects to “Hoeden”?')).toBeTruthy();
    expect(screen.getByText('44 are already in it.')).toBeTruthy();
    expect(mockActions.addSearchToList).not.toHaveBeenCalled();
  });

  it('says nothing about objects already in it when there are none', async () => {
    mockActions.previewSearchForList.mockResolvedValue({
      ok: true,
      total: 3,
      alreadyIn: 0,
    });
    await choose();

    expect(screen.getByText('Add 3 objects to “Hoeden”?')).toBeTruthy();
    expect(screen.queryByText(/already in it/)).toBeNull();
  });

  it('adds nothing on cancel', async () => {
    mockActions.previewSearchForList.mockResolvedValue({
      ok: true,
      total: 3,
      alreadyIn: 0,
    });
    await choose();
    await click(screen.getByRole('button', {name: 'Cancel'}));

    expect(mockActions.addSearchToList).not.toHaveBeenCalled();
    expect(screen.queryByText('Add 3 objects to “Hoeden”?')).toBeNull();
  });

  it('adds on yes, and says how many went in, with a link to the list', async () => {
    mockActions.previewSearchForList.mockResolvedValue({
      ok: true,
      total: 2345,
      alreadyIn: 44,
    });
    mockActions.addSearchToList.mockResolvedValue({
      ok: true,
      added: 2301,
      alreadyIn: 44,
      addedIds: [21, 22],
    });
    await choose();
    await click(screen.getByRole('button', {name: 'Add'}));

    expect(mockActions.addSearchToList).toHaveBeenCalledWith({
      query: 'q=abc',
      objectListId: 7,
      locale: 'en',
    });
    const note = screen.getByTestId('notification');
    expect(note.textContent).toContain('2,301 objects added to “Hoeden”.');
    expect(note.textContent).toContain('44 were already in it.');
    expect(
      within(note)
        .getByRole('link', {name: 'Open the list'})
        .getAttribute('href')
    ).toBe('/en/communities/rotterdam/7');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('undoes exactly that add', async () => {
    mockActions.previewSearchForList.mockResolvedValue({
      ok: true,
      total: 2,
      alreadyIn: 0,
    });
    mockActions.addSearchToList.mockResolvedValue({
      ok: true,
      added: 2,
      alreadyIn: 0,
      addedIds: [21, 22],
    });
    mockActions.undoAddToList.mockResolvedValue({ok: true});
    await choose();
    await click(screen.getByRole('button', {name: 'Add'}));
    await click(screen.getByRole('button', {name: 'Undo'}));

    expect(mockActions.undoAddToList).toHaveBeenCalledWith({
      objectListId: 7,
      ids: [21, 22],
    });
    expect(screen.getByTestId('notification').textContent).toContain(
      'Undone: 2 objects removed from “Hoeden”.'
    );
  });

  it('says so when the server refuses', async () => {
    mockActions.previewSearchForList.mockResolvedValue({
      ok: true,
      total: 2,
      alreadyIn: 0,
    });
    mockActions.addSearchToList.mockResolvedValue({
      ok: false,
      reason: 'notAllowed',
    });
    await choose();
    await click(screen.getByRole('button', {name: 'Add'}));

    expect(screen.getByTestId('notification').textContent).toContain(
      'The objects could not be added. Try again.'
    );
  });
});

describe('a new list from the menu', () => {
  it('makes the list in that community, then asks as for any list', async () => {
    signedIn();
    mockActions.createList.mockResolvedValue({ok: true, id: 8});
    mockActions.previewSearchForList.mockResolvedValue({
      ok: true,
      total: 2345,
      alreadyIn: 0,
    });
    await open();
    await click(screen.getAllByRole('menuitem', {name: 'New list'})[0]);
    const name = screen.getByRole('textbox', {name: 'Name of the new list'});
    await act(async () => {
      fireEvent.change(name, {target: {value: 'Petten'}});
    });
    await click(screen.getByRole('button', {name: 'Create and add'}));

    expect(mockActions.createList).toHaveBeenCalledWith({
      communityId: 'org_1',
      name: 'Petten',
    });
    expect(mockActions.previewSearchForList).toHaveBeenCalledWith({
      query: 'q=abc',
      objectListId: 8,
      locale: 'en',
    });
    expect(screen.getByText('Add 2,345 objects to “Petten”?')).toBeTruthy();
  });
});
