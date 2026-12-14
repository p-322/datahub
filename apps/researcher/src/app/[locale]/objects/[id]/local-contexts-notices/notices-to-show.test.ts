import {defaultNoticeOn, noticesToShow} from './notices-to-show';

// Request 1 (decided by the owner on 2026-12-14): only the default
// "attribution incomplete" notice can go; notices that communities added
// always show. Whether the default shows is the content folder's setting,
// on by default (Sawubona keeps it).

const community = (id: string) => ({id, title: `Notice ${id}`});
const fallback = {id: 'attributionIncomplete', title: 'Attribution incomplete'};

describe('the notices of an object', () => {
  it('ends with the default notice when it is on', () => {
    expect(
      noticesToShow({
        fromCommunities: [community('a'), community('b')],
        defaultNotice: fallback,
        showDefault: true,
      })
    ).toEqual([community('a'), community('b'), fallback]);
  });

  it("leaves the default notice out when it is off, keeping the communities' notices", () => {
    expect(
      noticesToShow({
        fromCommunities: [community('a')],
        defaultNotice: fallback,
        showDefault: false,
      })
    ).toEqual([community('a')]);
  });

  it('can be empty', () => {
    expect(
      noticesToShow({
        fromCommunities: [],
        defaultNotice: fallback,
        showDefault: false,
      })
    ).toEqual([]);
  });
});

describe('whether the default notice is on', () => {
  it('follows the setting', () => {
    expect(defaultNoticeOn({objectPage: {defaultNotice: false}})).toBe(false);
    expect(defaultNoticeOn({objectPage: {defaultNotice: true}})).toBe(true);
  });

  it('is on for a content folder written before the setting existed', () => {
    expect(defaultNoticeOn({})).toBe(true);
  });
});
