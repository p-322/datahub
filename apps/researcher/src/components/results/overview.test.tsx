/**
 * @jest-environment jsdom
 */
import {afterEach, beforeEach, describe, expect, it, jest} from '@jest/globals';
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import messages from '@/messages/en/messages.json';
import {ResultsOverview, overviewStorageKey} from './overview';

// Band 3 of the results page (decided by the owner on 2026-12-11): an
// overview of what was found, in cards of one size; it can be folded, and
// whether it is open is remembered in the browser. Its charts come later.

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
});

const cards = [
  {id: 'decades', title: 'Per decade', content: <p>chart</p>},
  {id: 'precision', title: 'Dating precision', content: <p>bars</p>},
];

function show(hasSearch = true, withCards = cards) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ResultsOverview hasSearch={hasSearch} cards={withCards} />
    </NextIntlClientProvider>
  );
}

describe('the overview', () => {
  it('shows its cards under a title, open at first', () => {
    show();
    expect(
      screen.getByRole('region', {name: 'Overview of these results'})
    ).toBeTruthy();
    expect(screen.getByText('Per decade')).toBeTruthy();
    expect(screen.getByText('chart')).toBeTruthy();
  });

  it('with no search, describes the whole collection', () => {
    show(false);
    expect(
      screen.getByRole('region', {name: 'Overview of the whole collection'})
    ).toBeTruthy();
  });

  it("on a list's page with no search, describes the list (owner, 2026-12-16)", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <ResultsOverview hasSearch={false} inList cards={cards} />
      </NextIntlClientProvider>
    );
    expect(
      screen.getByRole('region', {
        name: 'Overview of the objects in this list',
      })
    ).toBeTruthy();
  });

  it('"Hide" folds it to one line, and the browser remembers', async () => {
    show();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Hide'}));
    });
    expect(screen.queryByText('chart')).toBeNull();
    expect(screen.getByRole('button', {name: 'Show'})).toBeTruthy();
    expect(window.localStorage.getItem(overviewStorageKey)).toBe('closed');
  });

  it('opens folded when it was folded before', () => {
    window.localStorage.setItem(overviewStorageKey, 'closed');
    show();
    expect(screen.queryByText('chart')).toBeNull();
    expect(screen.getByRole('button', {name: 'Show'})).toBeTruthy();
  });

  it('a browser that refuses storage still shows it, open', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    show();
    expect(screen.getByText('chart')).toBeTruthy();
  });

  it('with no cards, is not drawn at all', () => {
    const {container} = show(true, []);
    expect(container.textContent).toBe('');
  });
});

// The time-and-place card (spec of 2026-12-14) needs the band's whole width
// and its own height, and its own folded line: a small map, the period and a
// play button, any of which opens the band.
describe('a wide card with a folded line of its own', () => {
  const wide = (onPlay = jest.fn()) => [
    {
      id: 'placeTime',
      title: 'Where and when made',
      wide: true,
      content: <p>map</p>,
      folded: (open: () => void) => (
        <span>
          <button type="button" onClick={open}>
            small map
          </button>
          <button
            type="button"
            onClick={() => {
              onPlay();
              open();
            }}
          >
            play
          </button>
        </span>
      ),
    },
  ];

  it('spans the band, at its own height', () => {
    show(true, wide());
    const card = screen.getByText('map').parentElement!;
    expect(card.className).toContain('col-span-full');
    expect(card.className).not.toContain('h-32');
  });

  it('shows its folded line when the band is folded, and that line opens it', async () => {
    window.localStorage.setItem(overviewStorageKey, 'closed');
    const onPlay = jest.fn();
    show(true, wide(onPlay));
    expect(screen.queryByText('map')).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'play'}));
    });
    expect(onPlay).toHaveBeenCalled();
    expect(screen.getByText('map')).toBeTruthy();
    expect(window.localStorage.getItem(overviewStorageKey)).toBe('open');
  });

  it('opens from the small map as well', async () => {
    window.localStorage.setItem(overviewStorageKey, 'closed');
    show(true, wide());
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'small map'}));
    });
    expect(screen.getByText('map')).toBeTruthy();
  });
});
