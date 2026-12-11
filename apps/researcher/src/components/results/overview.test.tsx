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
