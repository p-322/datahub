'use client';

// The object page adds its object to the history, in the browser, only while
// the history is on (request 14, spec of 2026-12-16). It shows nothing.
import {useEffect} from 'react';
import {recordVisit, storageWorks, type HistoryObject} from '@/lib/history';
import {browserStorage} from './browser-storage';

export function RecordVisit({
  storageKey,
  object,
}: {
  storageKey: string;
  object: Omit<HistoryObject, 'visitedAt'>;
}) {
  useEffect(() => {
    const storage = browserStorage();
    if (!storage || !storageWorks(storage)) return;
    recordVisit(storage, storageKey, object, new Date());
    // One record per object page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, object.id]);
  return null;
}
