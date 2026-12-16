/**
 * @jest-environment jsdom
 */
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import messages from '@/messages/en/messages.json';
import {ListHeader} from './list-header';

// The bar at the top of a list's page (spec of 2026-12-16; canvas board 20,
// with the owner's changes): one bar with back, the list's name and "List of
// <community>", the edit button only where the user may edit; under it the
// description's first line, with "Read more" to fold the rest open.

afterEach(cleanup);

const description =
  'Textiles from Suriname in the Wereldmuseum.\nGathered for the exhibition of 2027.';

function show(props: Partial<Parameters<typeof ListHeader>[0]> = {}) {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ListHeader
        name="Textiel uit Suriname"
        description={description}
        community={{name: 'Rotterdam', slug: 'rotterdam'}}
        {...props}
      />
    </NextIntlClientProvider>
  );
}

describe("a list's header", () => {
  it('names the list as the page heading, with its community', () => {
    show();

    expect(
      screen.getByRole('heading', {level: 1, name: 'Textiel uit Suriname'})
    ).toBeTruthy();
    expect(screen.getByText(/List of/)).toBeTruthy();
    expect(
      screen.getByRole('link', {name: 'Rotterdam'}).getAttribute('href')
    ).toBe('/communities/rotterdam');
    expect(screen.getByRole('link', {name: /Back/}).getAttribute('href')).toBe(
      '/communities/rotterdam'
    );
  });

  it('shows the edit button only when given one', () => {
    show({edit: <button>Edit list</button>});
    expect(screen.getByRole('button', {name: 'Edit list'})).toBeTruthy();
    cleanup();

    show();
    expect(screen.queryByRole('button', {name: 'Edit list'})).toBeNull();
  });

  it('folds the description to its first line, and opens it with Read more', async () => {
    show();
    const more = screen.getByRole('button', {name: /Read more/});
    const text = screen.getByTestId('list-description');

    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(text.className).toMatch(/truncate|line-clamp-1/);

    await act(async () => {
      fireEvent.click(more);
    });

    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(text.className).not.toMatch(/truncate|line-clamp-1/);
    expect(text.textContent).toContain('Gathered for the exhibition of 2027.');
  });

  it('gives the description the whole width of the header (owner, 2026-12-16)', () => {
    show();
    const text = screen.getByTestId('list-description');

    expect(text.parentElement!.className).not.toMatch(/max-w-/);
    expect(text.className).toMatch(/flex-1|grow/);
  });

  it('has no description and no Read more when the list has none', () => {
    show({description: null});

    expect(screen.queryByTestId('list-description')).toBeNull();
    expect(screen.queryByRole('button', {name: /Read more/})).toBeNull();
  });
});
