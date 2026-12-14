import {describe, expect, it} from '@jest/globals';
import {settingsSchema} from './settings-schema';

// Request 1 (decided by the owner on 2026-12-14): Colonial Collections
// replaces the default "attribution incomplete" notice with a disclaimer.
// Sawubona keeps the notice, so it stays on unless a content folder turns it
// off.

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

describe("the object page's settings", () => {
  it('show the default notice unless told otherwise', () => {
    expect(settingsSchema.parse(minimal).objectPage).toEqual({
      defaultNotice: true,
    });
    expect(
      settingsSchema.parse({...minimal, objectPage: {}}).objectPage
    ).toEqual({defaultNotice: true});
  });

  it('can turn the default notice off', () => {
    expect(
      settingsSchema.parse({...minimal, objectPage: {defaultNotice: false}})
        .objectPage
    ).toEqual({defaultNotice: false});
  });

  it('take nothing but yes or no for it', () => {
    expect(() =>
      settingsSchema.parse({...minimal, objectPage: {defaultNotice: 'no'}})
    ).toThrow();
  });
});
