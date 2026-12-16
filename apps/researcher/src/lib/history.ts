// The history of the objects a user visited (request 14, spec of
// 2026-12-16): kept in this browser only, under one key per site, off until
// the user switches it on. Nothing here talks to the server. Plain
// functions over a Storage, so the rules are tested without a browser.

export interface HistoryObject {
  id: string;
  name?: string;
  nameFallback?: string;
  publisher?: string;
  identifier?: string;
  // An ISO time: the last visit.
  visitedAt: string;
}

export interface History {
  on: boolean;
  objects: HistoryObject[];
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const maxObjects = 1000;

// The v1 is the version of the stored shape, so a later shape can convert or drop
// an older one. The site's host keeps two sites on one domain apart.
export function historyKey(siteUrl: string): string {
  return `datahub.history.v1:${new URL(siteUrl).host}`;
}

const empty = (): History => ({on: false, objects: []});

// What is stored, or nothing when there is nothing or it cannot be read.
function stored(storage: Store, key: string): History | undefined {
  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return undefined;
  }
  if (raw === null) return undefined;
  try {
    const value = JSON.parse(raw);
    if (
      typeof value === 'object' &&
      value !== null &&
      typeof value.on === 'boolean' &&
      Array.isArray(value.objects) &&
      value.objects.every(
        (o: unknown) =>
          typeof o === 'object' &&
          o !== null &&
          typeof (o as HistoryObject).id === 'string' &&
          typeof (o as HistoryObject).visitedAt === 'string'
      )
    ) {
      return {on: value.on, objects: value.objects};
    }
  } catch {
    // Not JSON
  }
  return undefined;
}

export function readHistory(storage: Store, key: string): History {
  return stored(storage, key) ?? empty();
}

// Writes, or does nothing when the browser will not keep it (full, refused).
function write(storage: Store, key: string, history: History) {
  try {
    storage.setItem(key, JSON.stringify(history));
  } catch {
    // The visit is skipped; nothing breaks
  }
}

export function recordVisit(
  storage: Store,
  key: string,
  object: Omit<HistoryObject, 'visitedAt'>,
  now: Date
) {
  // Off, or a value that cannot be read (which is left alone): keep nothing.
  const history = stored(storage, key);
  if (!history || !history.on) return;
  const objects = [
    {...object, visitedAt: now.toISOString()},
    ...history.objects.filter(o => o.id !== object.id),
  ].slice(0, maxObjects);
  write(storage, key, {on: true, objects});
}

export function removeObject(storage: Store, key: string, id: string) {
  const history = readHistory(storage, key);
  write(storage, key, {
    ...history,
    objects: history.objects.filter(o => o.id !== id),
  });
}

export function clearObjects(storage: Store, key: string) {
  write(storage, key, {...readHistory(storage, key), objects: []});
}

export function setOn(
  storage: Store,
  key: string,
  on: boolean,
  {keep = true}: {keep?: boolean} = {}
) {
  const history = readHistory(storage, key);
  write(storage, key, {on, objects: keep ? history.objects : []});
}

// Whether this browser keeps anything here: not in some private windows,
// not when refused or full.
export function storageWorks(storage: Store | undefined): boolean {
  if (!storage) return false;
  const probe = 'datahub.history.probe';
  try {
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

export interface HistoryDay {
  // The day, at midnight local time.
  date: Date;
  today: boolean;
  objects: HistoryObject[];
}

// The objects by the day of their last visit, newest day first; the list is
// already newest first.
export function groupByDay(objects: HistoryObject[], now: Date): HistoryDay[] {
  const midnight = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const today = midnight(now).getTime();
  const days = new Map<number, HistoryDay>();
  for (const object of objects) {
    const date = midnight(new Date(object.visitedAt));
    const day = days.get(date.getTime()) ?? {
      date,
      today: date.getTime() === today,
      objects: [],
    };
    day.objects.push(object);
    days.set(date.getTime(), day);
  }
  return [...days.values()].sort((a, b) => b.date.getTime() - a.date.getTime());
}
