/**
 * @jest-environment jsdom
 */
import {describe, expect, it} from '@jest/globals';
import {ReactElement} from 'react';
import {render} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {HeritageObject} from '@p-322/api';
import {ImageFetchMode} from '@p-322/list-store';
import messages from '@/messages/en/messages.json';
import {
  HeritageObjectCard,
  HeritageObjectListItem,
} from '@/app/[locale]/objects/heritage-object-card';
import Gallery from '@/app/[locale]/objects/[id]/gallery';
import SlideOverGallery from '@/app/[locale]/objects/[id]/slide-over-gallery';

// Every place that shows a museum's image takes it from /museum-image, which
// shows our own copy. A place that uses the museum's address itself is slow
// when the museum is, and empty when the museum is down. A place added later
// belongs in the list below.

const mockOpened: string[] = [];
jest.mock('openseadragon', () => ({
  __esModule: true,
  default: ({tileSources}: {tileSources: {url: string}}) => {
    mockOpened.push(tileSources.url);
    return {
      open: ({url}: {url: string}) => mockOpened.push(url),
      destroy: () => {},
    };
  },
}));
jest.mock('@/navigation', () => ({
  Link: ({href, children}: {href: string; children: never}) => (
    <a href={href}>{children}</a>
  ),
}));
jest.mock('@p-322/ui', () => {
  const Part = ({children}: {children?: never}) => <div>{children}</div>;
  return {
    SlideOver: Part,
    SlideOverOpenButton: Part,
    SlideOverDialog: Part,
    SlideOverHeader: Part,
    SlideOverContent: Part,
  };
});
jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: () => () => null,
}));

const museum = 'https://museum.example/proxy?file=';
const object = {
  id: 'https://example.org/1',
  name: 'Hat',
  images: [{id: '1', contentUrl: `${museum}1.jpg`}],
} as HeritageObject;
const images = [1, 2].map(n => ({
  id: `${n}`,
  src: `${museum}${n}.jpg`,
  alt: `Hat #${n}`,
}));

const places: [string, ReactElement][] = [
  [
    'the tile in the search results',
    <HeritageObjectCard
      key="1"
      heritageObject={object}
      imageFetchMode={ImageFetchMode.Large}
      listSettingsLoaded
    />,
  ],
  [
    'the row in the search results shown as a list',
    <HeritageObjectListItem
      key="2"
      heritageObject={object}
      imageFetchMode={ImageFetchMode.Small}
      listSettingsLoaded
    />,
  ],
  ['the images on an object page', <Gallery key="3" images={images} />],
  [
    'the small images beside the zoom view',
    <SlideOverGallery key="4" images={images} />,
  ],
];

const show = (element: ReactElement) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      {element}
    </NextIntlClientProvider>
  );

/** The address behind Next's resizing: /_next/image?url=<address>&w=… */
const addresses = (container: HTMLElement) =>
  [...container.querySelectorAll('img')]
    .flatMap(img => [
      img.getAttribute('src') ?? '',
      ...(img.getAttribute('srcset') ?? '')
        .split(', ')
        .map(part => part.split(' ')[0]),
    ])
    .filter(src => src !== '')
    .map(
      src =>
        new URL(src, 'https://datahub.example').searchParams.get('url') ?? src
    )
    .filter(src => !src.includes('image-placeholder'));

describe('a museum image comes from /museum-image', () => {
  it.each(places)('in %s', (_, element) => {
    const shown = addresses(show(element).container);

    expect(shown.length).toBeGreaterThan(0);
    for (const address of shown) {
      const url = new URL(address, 'https://datahub.example');
      expect(`${url.origin}${url.pathname}`).toBe(
        'https://datahub.example/museum-image'
      );
      expect(url.searchParams.get('src')).toMatch(
        /^https:\/\/museum\.example\/proxy\?file=[12]\.jpg$/
      );
    }
  });

  it('in the zoom view, at full size', () => {
    mockOpened.length = 0;
    show(<SlideOverGallery images={images} selected={1} />);

    expect(mockOpened.length).toBeGreaterThan(0);
    for (const address of mockOpened)
      expect(address).toBe(
        `/museum-image?src=${encodeURIComponent(`${museum}2.jpg`)}`
      );
  });
});
