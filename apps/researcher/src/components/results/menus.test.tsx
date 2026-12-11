/**
 * @jest-environment jsdom
 */
import {afterEach, describe, expect, it, jest} from '@jest/globals';
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {ImageFetchMode, ListView} from '@p-322/list-store';
import messages from '@/messages/en/messages.json';
import {SortByUserOption} from '@/app/[locale]/objects/sort-mapping';
import {DownloadMenu} from '@/components/search/download-menu';
import {SortMenu, ViewMenu} from './menus';

// Band 1 of the results page: sort, view and download, in one button style,
// each opening a menu in one panel style (decided by the owner on
// 2026-12-11; canvas screens 9 and 11).

afterEach(cleanup);

function withText(ui: React.ReactNode) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      {ui}
    </NextIntlClientProvider>
  );
}

async function click(element: Element) {
  await act(async () => {
    fireEvent.click(element);
  });
}

describe('the sort menu', () => {
  function show(value = SortByUserOption.DateCreatedDesc) {
    const onChange = jest.fn();
    withText(<SortMenu value={value} onChange={onChange} />);
    return {
      onChange,
      button: screen.getByRole('button', {name: /Date made, newest first/}),
    };
  }

  it('shows the current order on its button', () => {
    expect(show().button).toBeTruthy();
  });

  it('lists the orders grouped by field, the current one ticked', async () => {
    await click(show().button);
    expect(screen.getByText('Date made')).toBeTruthy();
    expect(screen.getByText('Name')).toBeTruthy();
    const items = screen.getAllByRole('menuitemradio');
    expect(items.map(i => i.textContent)).toEqual([
      'Newest first',
      'Oldest first',
      'A to Z',
      'Z to A',
    ]);
    expect(items.map(i => i.getAttribute('aria-checked'))).toEqual([
      'true',
      'false',
      'false',
      'false',
    ]);
  });

  it('choosing an order changes it and closes the menu', async () => {
    const {onChange, button} = show();
    await click(button);
    await click(screen.getByRole('menuitemradio', {name: 'A to Z'}));
    expect(onChange).toHaveBeenCalledWith(SortByUserOption.NameAsc);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('the view menu', () => {
  function show() {
    const handlers = {
      onViewChange: jest.fn(),
      onLimitChange: jest.fn(),
      onImageFetchModeChange: jest.fn(),
    };
    withText(
      <ViewMenu
        view={ListView.Grid}
        limit={25}
        imageFetchMode={ImageFetchMode.Small}
        {...handlers}
      />
    );
    return {handlers, button: screen.getByRole('button', {name: /View/})};
  }

  it("holds today's three settings, the current values shown", async () => {
    await click(show().button);
    const pressed = (name: string) =>
      screen.getByRole('button', {name}).getAttribute('aria-pressed');
    expect([pressed('Grid'), pressed('List')]).toEqual(['true', 'false']);
    expect([pressed('10'), pressed('25'), pressed('50')]).toEqual([
      'false',
      'true',
      'false',
    ]);
    const radio = (name: string) =>
      (screen.getByRole('radio', {name}) as HTMLInputElement).checked;
    expect([
      radio('No images'),
      radio('Smaller images'),
      radio('Larger images'),
    ]).toEqual([false, true, false]);
  });

  it('changes each setting', async () => {
    const {handlers, button} = show();
    await click(button);
    await click(screen.getByRole('button', {name: 'List'}));
    expect(handlers.onViewChange).toHaveBeenCalledWith(ListView.List);
    await click(screen.getByRole('button', {name: '50'}));
    expect(handlers.onLimitChange).toHaveBeenCalledWith(50);
    await click(screen.getByRole('radio', {name: 'Larger images'}));
    expect(handlers.onImageFetchModeChange).toHaveBeenCalledWith(
      ImageFetchMode.Large
    );
  });
});

describe('the three buttons together', () => {
  function showAll() {
    withText(
      <>
        <SortMenu
          value={SortByUserOption.DateCreatedDesc}
          onChange={() => {}}
        />
        <ViewMenu
          view={ListView.Grid}
          limit={25}
          imageFetchMode={ImageFetchMode.Small}
          onViewChange={() => {}}
          onLimitChange={() => {}}
          onImageFetchModeChange={() => {}}
        />
        <DownloadMenu total={458} query="q=abc" />
      </>
    );
    return [
      screen.getByRole('button', {name: /Date made, newest first/}),
      screen.getByRole('button', {name: /View/}),
      screen.getByRole('button', {name: /Download/}),
    ];
  }

  it('share one button style', () => {
    const [sort, view, download] = showAll();
    expect(view.className).toBe(sort.className);
    expect(download.className).toBe(sort.className);
  });

  it.each([0, 1, 2])(
    'menu %i closes on a click outside it, and on Escape',
    async index => {
      const button = showAll()[index];
      await click(button);
      expect(screen.getByRole('menu')).toBeTruthy();
      await act(async () => {
        fireEvent.mouseDown(document.body);
      });
      expect(screen.queryByRole('menu')).toBeNull();
      await click(button);
      await act(async () => {
        fireEvent.keyDown(document, {key: 'Escape'});
      });
      expect(screen.queryByRole('menu')).toBeNull();
    }
  );
});
