import {describe, expect, it} from '@jest/globals';
import {searchHelpSource} from './search-help-source';

// The help is the datahub's own text, unless an implementation brings its
// own page "search-help" (decided by the owner on 2026-12-09, through the
// rule that an implementation overrides a default).
describe('the search help shown', () => {
  it("is the datahub's own text when the implementation has no such page", () => {
    expect(searchHelpSource(['about', 'faq'])).toBe('@/messages');
  });

  it("is the implementation's page search-help when it has one", () => {
    expect(searchHelpSource(['about', 'search-help'])).toBe('@p-322/content');
  });
});
