import {describe, expect, it} from '@jest/globals';
import {menuLinks} from './menu';
import {settingsSchema} from './settings-schema';

// The customer's own buttons, as the header and the footer show them.

const {menu} = settingsSchema.parse({
  siteName: 'Example Collections',
  siteUrl: 'https://datahub.example.org/',
  idPrefix: 'https://datahub.example.org/id/',
  nanopub: {
    vocabularyUrl: 'https://example.org/ns/nanopub#',
    agentUrl: 'https://datahub.example.org/nanopub-agent',
    agentName: 'Example Collections Bot',
    toolUrl: 'https://datahub.example.org/',
    toolName: 'Example Collections',
  },
  menu: [
    {
      label: {en: 'Research aids', nl: 'Onderzoekshulpen'},
      url: 'https://guides.example.org/',
      position: 'main',
    },
    {label: {en: 'About', nl: 'Over'}, page: 'about', position: 'more'},
    {
      label: {en: 'Roadmap', nl: 'Routekaart'},
      page: 'roadmap',
      position: 'more',
    },
  ],
});

describe('menuLinks', () => {
  it('gives a page of the customer an address inside the site', () => {
    const {more} = menuLinks(menu, 'en');

    expect(more[0]).toEqual({label: 'About', href: '/about', external: false});
  });

  it('gives an address elsewhere as it is, and says that it leaves the site', () => {
    const {main} = menuLinks(menu, 'en');

    expect(main).toEqual([
      {
        label: 'Research aids',
        href: 'https://guides.example.org/',
        external: true,
      },
    ]);
  });

  it('labels every link in the language asked for', () => {
    const {main, more} = menuLinks(menu, 'nl');

    expect([...main, ...more].map(link => link.label)).toEqual([
      'Onderzoekshulpen',
      'Over',
      'Routekaart',
    ]);
  });

  it('keeps the links of each position in the order the customer gave', () => {
    const {more} = menuLinks(menu, 'en');

    expect(more.map(link => link.label)).toEqual(['About', 'Roadmap']);
  });

  it('gives two empty lists for a customer without a menu', () => {
    expect(menuLinks([], 'en')).toEqual({main: [], more: []});
  });
});
