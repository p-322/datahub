/**
 * @jest-environment jsdom
 */
// The global jest: with an import from @jest/globals the mocks below are not
// hoisted above the imports.
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import messages from '@/messages/en/messages.json';
import {TrailPage, trailKey, visit} from '@/lib/back/trail';

// The back link (spec of 2026-12-16; canvas board 23): to the page below the
// current one in this tab's trail, naming it; the browser's own back when
// that page is the one just before; the page's parent when the tab has none.

let mockPath = '/en/objects/abc';
const mockBack = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({back: mockBack}),
  usePathname: () => mockPath,
  useSearchParams: () => new URLSearchParams(''),
  useParams: () => ({}),
}));

// eslint-disable-next-line import/first
import {BackLink} from './back-link';

const object: TrailPage = {
  url: '/en/objects/abc',
  kind: 'object',
  name: 'Masker',
};

function trail(...pages: TrailPage[]) {
  window.sessionStorage.setItem(
    trailKey,
    JSON.stringify(pages.reduce(visit, [] as TrailPage[]))
  );
}

function show() {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <BackLink fallback={{href: '/en/objects', label: 'To search'}} />
    </NextIntlClientProvider>
  );
  return screen.getByRole('link');
}

beforeEach(() => {
  jest.clearAllMocks();
  window.sessionStorage.clear();
  mockPath = '/en/objects/abc';
});

afterEach(cleanup);

describe('the back link', () => {
  it.each([
    [
      {url: '/en/objects?q=hoed', kind: 'search'},
      'Back to your search results',
    ],
    [
      {url: '/en/communities/cb/7', kind: 'list', name: 'Preliminary list'},
      'Back to the list “Preliminary list”',
    ],
    [{url: '/en/history', kind: 'history'}, 'Back to your history'],
    [
      {url: '/en/communities/cb', kind: 'community', name: 'Consortium Bureau'},
      'Back to Consortium Bureau',
    ],
    [{url: '/en/communities', kind: 'communities'}, 'Back to all communities'],
    [{url: '/en', kind: 'home'}, 'Back to the home page'],
  ] as [TrailPage, string][])(
    'names the page it goes back to: %s',
    async (from, label) => {
      trail(from, object);

      const link = show();
      await act(async () => {});

      expect(screen.getByRole('link', {name: label}).getAttribute('href')).toBe(
        from.url
      );
      expect(link).toBeTruthy();
    }
  );

  it("uses the browser's own back for the page just before", async () => {
    trail({url: '/en/history', kind: 'history'}, object);
    show();
    await act(async () => {});

    await act(async () => {
      fireEvent.click(screen.getByRole('link', {name: 'Back to your history'}));
    });

    expect(mockBack).toHaveBeenCalled();
  });

  it('follows the address when the page below was not the one just before', async () => {
    // The list, then History; back from History to the list by its address,
    // then an object: the list is below, but the object came from History.
    const list: TrailPage = {
      url: '/en/communities/cb/7',
      kind: 'list',
      name: 'Preliminary list',
    };
    window.sessionStorage.setItem(
      trailKey,
      JSON.stringify([list, {...object, from: '/en/history'}])
    );
    show();
    await act(async () => {});

    await act(async () => {
      fireEvent.click(
        screen.getByRole('link', {name: 'Back to the list “Preliminary list”'})
      );
    });

    expect(mockBack).not.toHaveBeenCalled();
  });

  it("goes to the page's parent when the tab has nothing to go back to", async () => {
    show();
    await act(async () => {});

    expect(
      screen.getByRole('link', {name: 'To search'}).getAttribute('href')
    ).toBe('/en/objects');
  });
});
