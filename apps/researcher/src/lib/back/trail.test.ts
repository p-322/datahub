import {
  backTarget,
  maxTrail,
  readTrail,
  TrailPage,
  trailKey,
  visit,
  writeTrail,
} from './trail';

// The pages visited in this tab, to go back to (spec of 2026-12-16; canvas
// board 23): visiting a page adds it; the same page with another search or
// page number takes its place; coming back to the page below pops, so going
// back twice goes back twice.

const search: TrailPage = {url: '/nl/objects?q=hoed', kind: 'search'};
const list: TrailPage = {
  url: '/nl/communities/cb/7',
  kind: 'list',
  name: 'Preliminary list',
};
const history: TrailPage = {url: '/nl/history', kind: 'history'};
const object: TrailPage = {
  url: '/nl/objects/abc',
  kind: 'object',
  name: 'Masker',
};

class FakeStorage {
  map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
}

describe("a tab's trail", () => {
  it('adds each page visited, remembering where it came from', () => {
    let trail = visit([], search);
    trail = visit(trail, object);

    expect(trail.map(p => p.url)).toEqual([search.url, object.url]);
    expect(trail[1].from).toBe(search.url);
    expect(trail[0].from).toBeUndefined();
  });

  it('takes the place of the same page with another search or page', () => {
    let trail = visit([], search);
    trail = visit(trail, {url: '/nl/objects?q=hoed&offset=48', kind: 'search'});

    expect(trail.map(p => p.url)).toEqual(['/nl/objects?q=hoed&offset=48']);
  });

  it('goes back down when the page below is visited again', () => {
    let trail = [list, history, object].reduce(visit, [] as TrailPage[]);
    trail = visit(trail, history);
    expect(trail.map(p => p.kind)).toEqual(['list', 'history']);

    trail = visit(trail, list);
    expect(trail.map(p => p.kind)).toEqual(['list']);
  });

  it('keeps at most the last pages', () => {
    let trail: TrailPage[] = [];
    for (let n = 0; n < maxTrail + 10; n++) {
      trail = visit(trail, {url: `/nl/objects/${n}`, kind: 'object'});
    }

    expect(trail).toHaveLength(maxTrail);
    expect(trail[trail.length - 1].url).toBe(`/nl/objects/${maxTrail + 9}`);
  });
});

describe('where back goes', () => {
  it('is the page below the current one', () => {
    const trail = [list, history, object].reduce(visit, [] as TrailPage[]);

    expect(backTarget(trail, object.url)).toMatchObject(history);
  });

  it('is nothing when the tab has no page before', () => {
    expect(backTarget(visit([], object), object.url)).toBeUndefined();
    expect(backTarget([], object.url)).toBeUndefined();
  });

  it('is nothing when the current page is not the last of the trail', () => {
    const trail = [list, history].reduce(visit, [] as TrailPage[]);

    expect(backTarget(trail, object.url)).toBeUndefined();
  });
});

describe('kept in the tab', () => {
  it('reads what it wrote', () => {
    const storage = new FakeStorage() as unknown as Storage;
    const trail = [search, object].reduce(visit, [] as TrailPage[]);
    writeTrail(storage, trail);

    expect(readTrail(storage)).toEqual(trail);
  });

  it('reads nothing from storage that is missing, broken or refused', () => {
    const storage = new FakeStorage();
    expect(readTrail(storage as unknown as Storage)).toEqual([]);
    storage.setItem(trailKey, 'not json');
    expect(readTrail(storage as unknown as Storage)).toEqual([]);
    storage.setItem(trailKey, JSON.stringify([{url: 3}]));
    expect(readTrail(storage as unknown as Storage)).toEqual([]);
    expect(readTrail(undefined)).toEqual([]);
  });
});
