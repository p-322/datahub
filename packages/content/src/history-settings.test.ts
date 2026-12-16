import {describe, expect, it} from '@jest/globals';
import {settingsSchema} from './settings-schema';

// Request 14: a history of the objects a user visited, kept in the browser.
// No site setting (owner, 2026-12-16): every site has it, and each visitor
// switches it on for themselves.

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

describe('the history of visited objects', () => {
  it('has no site setting', () => {
    expect('objectHistory' in settingsSchema.parse(minimal)).toBe(false);
  });

  it('is not turned off by an old settings file that still names it', () => {
    expect(
      'objectHistory' in
        settingsSchema.parse({...minimal, objectHistory: false})
    ).toBe(false);
  });
});
