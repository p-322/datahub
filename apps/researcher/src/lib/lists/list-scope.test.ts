import {overviewUrl} from './list-scope';

// The overview card's request on a list's page carries the list (spec of
// 2026-12-16); on the search page it is as before.

describe("the overview card's request", () => {
  it('is as before on the search page', () => {
    expect(overviewUrl('nl', '')).toBe('/nl/objects/overview');
    expect(overviewUrl('nl', 'abc def')).toBe(
      '/nl/objects/overview?q=abc%20def'
    );
  });

  it("carries the list on a list's page", () => {
    expect(overviewUrl('nl', '', 7)).toBe('/nl/objects/overview?list=7');
    expect(overviewUrl('en', 'abc', 7)).toBe(
      '/en/objects/overview?q=abc&list=7'
    );
  });
});
