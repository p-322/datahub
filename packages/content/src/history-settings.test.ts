import {describe, expect, it} from '@jest/globals';
import {settingsSchema} from './settings-schema';

// Request 14 (decided by the owner on 2026-12-16): a history of the objects a
// user visited, kept in the browser. A datahub feature, on for a site only
// when its settings say so: Colonial Collections turns it on.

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

describe('the setting for the history of visited objects', () => {
  it('is off unless a site turns it on', () => {
    expect(settingsSchema.parse(minimal).objectHistory).toBe(false);
    expect(
      settingsSchema.parse({...minimal, objectHistory: true}).objectHistory
    ).toBe(true);
  });

  it('takes nothing but yes or no', () => {
    expect(() =>
      settingsSchema.parse({...minimal, objectHistory: 'yes'})
    ).toThrow();
  });
});
