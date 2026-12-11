/**
 * @jest-environment jsdom
 */
import {afterEach, describe, expect, it} from '@jest/globals';
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import messages from '@/messages/en/messages.json';
import {DownloadMenu} from './download-menu';

// "Download" with a pulldown for the format (decided by the owner on
// 2026-12-11), by the result count; disabled above 10,000 objects.

afterEach(cleanup);

function show(total: number) {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <DownloadMenu total={total} query="q=abc&sortBy=name" />
    </NextIntlClientProvider>
  );
  return screen.getByRole('button', {name: 'Download'}) as HTMLButtonElement;
}

describe('the download button', () => {
  it('opens a choice of CSV, Excel and JSON, each a link to its download', async () => {
    const button = show(120);
    await act(async () => {
      fireEvent.click(button);
    });
    const links = screen.getAllByRole('menuitem') as HTMLAnchorElement[];
    expect(links.map(l => l.textContent)).toEqual(['CSV', 'Excel', 'JSON']);
    expect(links.map(l => l.getAttribute('href'))).toEqual([
      '/en/objects/download?q=abc&sortBy=name&format=csv',
      '/en/objects/download?q=abc&sortBy=name&format=xlsx',
      '/en/objects/download?q=abc&sortBy=name&format=json',
    ]);
  });

  it('at 10,000 objects, still downloads', () => {
    expect(show(10000).disabled).toBe(false);
  });

  it('above 10,000 objects, is disabled and says why', () => {
    expect(show(23456).disabled).toBe(true);
    expect(
      screen.getByText(
        'Narrow your search to 10,000 objects or fewer to download (now 23,456).'
      )
    ).toBeTruthy();
  });
});
