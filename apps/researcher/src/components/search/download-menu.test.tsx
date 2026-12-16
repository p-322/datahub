/**
 * @jest-environment jsdom
 */
import {afterEach, describe, expect, it} from '@jest/globals';
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import messages from '@/messages/en/messages.json';
import {DownloadMenu} from './download-menu';

// "Download" with a pulldown for the format (decided by the owner on
// 2026-12-11), styled as the other menus of the results (canvas screen 11).
// Above 10,000 objects the menu still opens, with the reason at its top and
// the formats greyed out (screen 10, B).

afterEach(cleanup);

async function open(total: number) {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <DownloadMenu total={total} query="q=abc&sortBy=name" />
    </NextIntlClientProvider>
  );
  const button = screen.getByRole('button', {
    name: /Download/,
  }) as HTMLButtonElement;
  await act(async () => {
    fireEvent.click(button);
  });
  return button;
}

describe('the download menu', () => {
  it('offers CSV, Excel and JSON, each a link to its download', async () => {
    await open(120);
    const links = screen.getAllByRole('menuitem') as HTMLAnchorElement[];
    expect(links.map(l => l.getAttribute('href'))).toEqual([
      '/en/objects/download?q=abc&sortBy=name&format=csv',
      '/en/objects/download?q=abc&sortBy=name&format=xlsx',
      '/en/objects/download?q=abc&sortBy=name&format=json',
    ]);
  });

  it('says who each format is for, and what the zip holds', async () => {
    await open(120);
    const items = screen.getAllByRole('menuitem').map(l => l.textContent);
    expect(items[0]).toContain('CSV');
    expect(items[0]).toContain('The standard, for any program');
    expect(items[1]).toContain('Excel');
    expect(items[1]).toContain('Numbers and dates stay as written');
    expect(items[2]).toContain('JSON');
    expect(items[2]).toContain('Provenance nested per object');
    expect(screen.getByText('Download 120 objects')).toBeTruthy();
    expect(
      screen.getByText(
        'A zip with a read-me. Without community contributions and without images.'
      )
    ).toBeTruthy();
  });

  it('at 10,000 objects, still downloads', async () => {
    await open(10000);
    expect(screen.getAllByRole('menuitem')).toHaveLength(3);
  });

  it('above 10,000, opens with the reason at the top and the formats greyed out', async () => {
    const button = await open(23456);
    expect(button.disabled).toBe(false);
    expect(
      screen.getByText(
        'Narrow your search to 10,000 objects or fewer to download (now 23,456).'
      )
    ).toBeTruthy();
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0);
    const greyed = screen
      .getByRole('menu')
      .querySelectorAll('[aria-disabled="true"]');
    expect(greyed).toHaveLength(3);
    ['CSV', 'Excel', 'JSON'].forEach((title, i) =>
      expect(greyed[i].textContent).toContain(title)
    );
  });
});

describe("the download menu on a list's page", () => {
  it('asks for the list too, so the download keeps to it (spec of 2026-12-16)', async () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <DownloadMenu
          total={120}
          query="q=abc"
          list={{id: 7, communitySlug: 'rotterdam'}}
        />
      </NextIntlClientProvider>
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: /Download/}));
    });
    const [csv] = screen.getAllByRole('menuitem') as HTMLAnchorElement[];
    expect(csv.getAttribute('href')).toBe(
      '/en/objects/download?q=abc&list=7&community=rotterdam&format=csv'
    );
  });
});
