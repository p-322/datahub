/**
 * @jest-environment jsdom
 */
import {describe, expect, it} from '@jest/globals';
import {ReactElement} from 'react';
import {render, screen} from '@testing-library/react';
import {NextIntlClientProvider, createTranslator} from 'next-intl';
import {HeritageObject} from '@p-322/api';
import {ImageFetchMode} from '@p-322/list-store';
import messages from '@/messages/en/messages.json';
import {
  HeritageObjectCard as SearchResultCard,
  HeritageObjectListItem as SearchResultListItem,
} from '@/app/[locale]/objects/heritage-object-card';
import CommunityListCard from '@/app/[locale]/communities/[slug]/[listId]/heritage-object-card';
import ManageObjectCard from '@/app/[locale]/communities/[slug]/[listId]/manage-object-card';

// Every place that shows an object as a tile shows the museum's inventory
// number on it, when the object has one. Researchers in provenance research
// recognise an object by that number (requested by Colonial Collections,
// offer of 2026-11-10, item 3). The wording around the number is a text, so
// an implementation can word it differently in its own texts.
//
// A tile added later belongs in the list below.

jest.mock('@/navigation', () => ({
  Link: ({href, children, ...rest}: {href: string; children: unknown}) => (
    <a href={href} {...rest}>
      {children as never}
    </a>
  ),
}));

jest.mock('@/app/[locale]/communities/[slug]/[listId]/buttons', () => ({
  DeleteObjectButton: () => null,
}));

let mockObjectForManageCard: HeritageObject | undefined;
jest.mock('@/lib/heritage-objects-instance', () => ({
  __esModule: true,
  default: {getById: async () => mockObjectForManageCard},
}));

let mockMessages: typeof messages = messages;
jest.mock('next-intl/server', () => ({
  getLocale: async () => 'en',
  getTranslations: async (namespace: string) =>
    createTranslator({locale: 'en', messages: mockMessages, namespace}),
}));

const tiles: Array<{
  name: string;
  tile: (object: HeritageObject) => ReactElement | Promise<ReactElement | null>;
}> = [
  {
    name: 'the tile in the search results',
    tile: object => (
      <SearchResultCard
        heritageObject={object}
        imageFetchMode={ImageFetchMode.Large}
        listSettingsLoaded
      />
    ),
  },
  {
    name: 'the row in the search results shown as a list',
    tile: object => (
      <SearchResultListItem
        heritageObject={object}
        imageFetchMode={ImageFetchMode.Large}
        listSettingsLoaded
      />
    ),
  },
  {
    name: "the tile in a community's list",
    tile: object => <CommunityListCard heritageObject={object} />,
  },
  {
    name: "the row where a community's list is managed",
    tile: object => {
      mockObjectForManageCard = object;
      return ManageObjectCard({objectIri: object.id, object, id: 1});
    },
  },
];

async function renderTile(
  tile: (object: HeritageObject) => ReactElement | Promise<ReactElement | null>,
  object: HeritageObject,
  withMessages: typeof messages = messages
) {
  mockMessages = withMessages;
  const element = await tile(object);
  render(
    <NextIntlClientProvider locale="en" messages={withMessages}>
      {element}
    </NextIntlClientProvider>
  );
}

const withNumber: HeritageObject = {
  id: 'https://example.org/objects/1',
  identifier: 'TM-0-1',
  name: 'Hat',
  isPartOf: {id: 'https://example.org/datasets/1'},
};

const withoutNumber: HeritageObject = {
  id: 'https://example.org/objects/2',
  name: 'Hat',
  isPartOf: {id: 'https://example.org/datasets/1'},
};

describe.each(tiles)('$name', ({tile}) => {
  it('shows the inventory number of an object that has one', async () => {
    await renderTile(tile, withNumber);

    expect(screen.getByTestId('object-card-identifier').textContent).toBe(
      'ID: TM-0-1'
    );
  });

  it('shows no line for the number when the object has none', async () => {
    await renderTile(tile, withoutNumber);

    expect(screen.queryByTestId('object-card-identifier')).toBeNull();
  });

  it("words the number the way the implementation's texts say", async () => {
    const reworded = {
      ...messages,
      HeritageObjectCard: {
        ...messages.HeritageObjectCard,
        identifier: 'Inventarisnummer {identifier}',
      },
    };

    await renderTile(tile, withNumber, reworded);

    expect(screen.getByTestId('object-card-identifier').textContent).toBe(
      'Inventarisnummer TM-0-1'
    );
  });
});
