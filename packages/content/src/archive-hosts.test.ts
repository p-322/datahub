import {describe, expect, it} from '@jest/globals';
import {settingsSchema} from './settings-schema';

// A customer may name hosts that show nothing but its archive page
// (owner, 2026-12-18): for Colonial Collections data.colonialcollections.nl,
// where Triply's platform served the datasets of version 1. Every address on
// such a host goes to the archive page; on every other host only /ark: does.

const minimal = {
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
};

describe('the hosts that show only the archive page', () => {
  it('are none unless the settings name them', () => {
    expect(settingsSchema.parse(minimal).archiveHosts).toEqual([]);
  });

  it('are the host names the settings give', () => {
    expect(
      settingsSchema.parse({
        ...minimal,
        archiveHosts: ['data.colonialcollections.nl'],
      }).archiveHosts
    ).toEqual(['data.colonialcollections.nl']);
  });

  it.each([
    'https://data.colonialcollections.nl',
    'data.colonialcollections.nl/',
    '',
    'Data.ColonialCollections.nl',
  ])('refuse "%s": a host name only, in lower case', host => {
    expect(() =>
      settingsSchema.parse({...minimal, archiveHosts: [host]})
    ).toThrow();
  });
});
