/**
 * @jest-environment jsdom
 */
import {afterEach, describe, expect, it} from '@jest/globals';
import {cleanup, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import messages from '@/messages/en/messages.json';
import {ResultsHeading} from './heading';

// The title of the results (decided by the owner on 2026-12-11): the count;
// with no search, "All objects", so the page never looks empty.

afterEach(cleanup);

function show(total: number, hasSearch: boolean) {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ResultsHeading total={total} hasSearch={hasSearch} />
    </NextIntlClientProvider>
  );
  return screen.getByRole('heading');
}

describe('the title of the results', () => {
  it('is the count', () => {
    expect(show(458, true).textContent).toBe('458 results');
  });

  it('one result', () => {
    expect(show(1, true).textContent).toBe('1 result');
  });

  it('with no search, says every object is shown, and how many', () => {
    expect(show(1039214, false).textContent).toBe(
      'All objects1,039,214 results'
    );
  });
});
