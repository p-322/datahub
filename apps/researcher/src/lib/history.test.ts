import {describe, expect, it} from '@jest/globals';
import {
  clearObjects,
  groupByDay,
  historyKey,
  maxObjects,
  readHistory,
  recordVisit,
  removeObject,
  setOn,
  storageWorks,
  type HistoryObject,
} from './history';

// Request 14 (spec of 2026-12-16): the objects a user visited, kept in this
// browser only, under one key per site; off until the user switches it on.

class FakeStorage {
  values = new Map<string, string>();
  full = false;
  getItem(key: string) {
    return this.values.has(key) ? this.values.get(key)! : null;
  }
  setItem(key: string, value: string) {
    if (this.full) throw new Error('QuotaExceededError');
    this.values.set(key, value);
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
}

const key = 'datahub.history.v1:v2.colonialcollections.nl';
const masker: Omit<HistoryObject, 'visitedAt'> = {
  id: 'https://example.org/id/1',
  name: 'Masker',
  publisher: 'Wereldmuseum',
  identifier: 'RV-2973-1',
};
const doek: Omit<HistoryObject, 'visitedAt'> = {
  id: 'https://example.org/id/2',
  name: 'Schouderdoek',
  publisher: 'Wereldmuseum',
  identifier: 'TM-5663-38',
};
const at = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m);

describe('the key', () => {
  it('is per site, with the version of the stored shape', () => {
    expect(historyKey('https://v2.colonialcollections.nl/')).toBe(key);
    expect(historyKey('https://datahub.sawubona.example/')).toBe(
      'datahub.history.v1:datahub.sawubona.example'
    );
  });
});

describe('reading', () => {
  it('is off and empty without a stored value', () => {
    expect(readHistory(new FakeStorage(), key)).toEqual({
      on: false,
      objects: [],
    });
  });

  it('reads a value it cannot understand as off and empty', () => {
    const s = new FakeStorage();
    s.setItem(key, 'not json');
    expect(readHistory(s, key)).toEqual({on: false, objects: []});
    s.setItem(key, JSON.stringify({on: true, objects: 'many'}));
    expect(readHistory(s, key)).toEqual({on: false, objects: []});
  });
});

describe('recording a visit', () => {
  it('keeps nothing while history is off', () => {
    const s = new FakeStorage();
    recordVisit(s, key, masker, at(16, 9, 28));
    expect(s.getItem(key)).toBeNull();
  });

  it('does not overwrite a value it cannot understand', () => {
    const s = new FakeStorage();
    s.setItem(key, 'not json');
    recordVisit(s, key, masker, at(16, 9, 28));
    expect(s.getItem(key)).toBe('not json');
  });

  it('puts the object at the top, newest first, with the time of the visit', () => {
    const s = new FakeStorage();
    setOn(s, key, true);
    recordVisit(s, key, masker, at(16, 9, 20));
    recordVisit(s, key, doek, at(16, 9, 28));
    const {on, objects} = readHistory(s, key);
    expect(on).toBe(true);
    expect(objects.map(o => o.id)).toEqual([doek.id, masker.id]);
    expect(objects[0]).toEqual({
      ...doek,
      visitedAt: at(16, 9, 28).toISOString(),
    });
  });

  it('moves an object visited again to the top, with the new time', () => {
    const s = new FakeStorage();
    setOn(s, key, true);
    recordVisit(s, key, masker, at(15, 10, 0));
    recordVisit(s, key, doek, at(15, 11, 0));
    recordVisit(s, key, masker, at(16, 9, 0));
    const {objects} = readHistory(s, key);
    expect(objects.map(o => o.id)).toEqual([masker.id, doek.id]);
    expect(objects[0].visitedAt).toBe(at(16, 9, 0).toISOString());
  });

  it('keeps at most 1,000 objects, dropping the oldest', () => {
    const s = new FakeStorage();
    setOn(s, key, true);
    for (let i = 0; i < maxObjects + 5; i++) {
      recordVisit(
        s,
        key,
        {...masker, id: `https://example.org/id/x${i}`},
        new Date(2026, 0, 1, 0, i)
      );
    }
    const {objects} = readHistory(s, key);
    expect(maxObjects).toBe(1000);
    expect(objects).toHaveLength(1000);
    expect(objects[0].id).toBe(`https://example.org/id/x${maxObjects + 4}`);
    expect(objects.some(o => o.id === 'https://example.org/id/x4')).toBe(false);
  });

  it('skips a visit when the browser is full, without failing', () => {
    const s = new FakeStorage();
    setOn(s, key, true);
    s.full = true;
    expect(() => recordVisit(s, key, masker, at(16, 9, 0))).not.toThrow();
  });
});

describe('removing and switching', () => {
  function withTwo() {
    const s = new FakeStorage();
    setOn(s, key, true);
    recordVisit(s, key, masker, at(16, 9, 0));
    recordVisit(s, key, doek, at(16, 9, 5));
    return s;
  }

  it('removes one object', () => {
    const s = withTwo();
    removeObject(s, key, masker.id);
    expect(readHistory(s, key).objects.map(o => o.id)).toEqual([doek.id]);
  });

  it('clears every object and leaves the switch as it is', () => {
    const s = withTwo();
    clearObjects(s, key);
    expect(readHistory(s, key)).toEqual({on: true, objects: []});
  });

  it('switching off keeps the objects, or clears them when asked', () => {
    const kept = withTwo();
    setOn(kept, key, false, {keep: true});
    expect(readHistory(kept, key).on).toBe(false);
    expect(readHistory(kept, key).objects).toHaveLength(2);

    const cleared = withTwo();
    setOn(cleared, key, false, {keep: false});
    expect(readHistory(cleared, key)).toEqual({on: false, objects: []});
  });
});

describe('a browser that keeps nothing', () => {
  it('is told apart from one that does', () => {
    expect(storageWorks(new FakeStorage())).toBe(true);
    const full = new FakeStorage();
    full.full = true;
    expect(storageWorks(full)).toBe(false);
    expect(storageWorks(undefined)).toBe(false);
  });
});

describe('the days', () => {
  it('groups the objects by the day of the last visit, today first', () => {
    const objects: HistoryObject[] = [
      {...masker, visitedAt: at(16, 9, 28).toISOString()},
      {...doek, visitedAt: at(16, 8, 0).toISOString()},
      {...masker, id: 'x', visitedAt: at(15, 20, 0).toISOString()},
      {...doek, id: 'y', visitedAt: at(11, 12, 0).toISOString()},
    ];
    const days = groupByDay(objects, at(16, 12, 0));
    expect(
      days.map(d => [d.today, d.date.getDate(), d.objects.length])
    ).toEqual([
      [true, 16, 2],
      [false, 15, 1],
      [false, 11, 1],
    ]);
  });
});
