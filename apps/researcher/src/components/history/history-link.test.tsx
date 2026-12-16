/**
 * @jest-environment jsdom
 */
import {afterEach, describe, expect, it} from '@jest/globals';
import {cleanup, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import messages from '@/messages/en/messages.json';
import nl from '@/messages/nl/messages.json';
import {HistoryLink} from './history-link';

// Request 14 (spec of 2026-12-16; canvas screen 17): "History" closes the
// results bar, a link in the bar's button style, on every site (owner,
// 2026-12-16: no site setting).

afterEach(cleanup);

describe('the history link in the results bar', () => {
  it('leads to the history page', () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <HistoryLink />
      </NextIntlClientProvider>
    );
    expect(
      screen.getByRole('link', {name: 'History'}).getAttribute('href')
    ).toBe('/en/history');
  });

  it('is Geschiedenis in Dutch', () => {
    render(
      <NextIntlClientProvider locale="nl" messages={nl}>
        <HistoryLink />
      </NextIntlClientProvider>
    );
    expect(
      screen.getByRole('link', {name: 'Geschiedenis'}).getAttribute('href')
    ).toBe('/nl/history');
  });
});
