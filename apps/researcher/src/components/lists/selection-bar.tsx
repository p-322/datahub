'use client';

// The bar while selecting objects on a list's page (spec of 2026-12-16;
// canvas board 22): how many are selected, the whole page, clear, remove and
// stop. It sticks to the top of the screen and stays from page to page.
// Removing asks once, with the count, naming up to three objects; then a
// notification, the page reads the list again, and selecting stops.
import {useEffect, useId, useRef, useState} from 'react';
import {useTranslations} from 'next-intl';
import {useRouter} from 'next/navigation';
import {useNotifications} from '@p-322/ui';
import {removeIrisFromList} from '@/lib/lists/actions';
import {SelectedObject, useListSelection} from '@/lib/lists/selection-store';

export function SelectionBar({
  objectListId,
  listName,
  query,
  pageObjects,
}: {
  objectListId: number;
  listName: string;
  // The search, as in the page's address, without the page.
  query: string;
  pageObjects: SelectedObject[];
}) {
  const t = useTranslations('ObjectList');
  const router = useRouter();
  const {addNotification} = useNotifications();
  const {active, selected, selectAll, clear, stop, searchChanged} =
    useListSelection();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (active) searchChanged(query);
  }, [active, query, searchChanged]);

  if (!active) return null;
  const count = selected.length;

  const quoted = selected.slice(0, 3).map(o => `“${o.name}”`);
  const names =
    count > 3
      ? t('namesMore', {names: quoted.join(', '), more: count - 3})
      : count > 1
        ? t('namesAnd', {
            first: quoted.slice(0, -1).join(', '),
            last: quoted[quoted.length - 1],
          })
        : quoted[0] ?? '';

  async function remove() {
    setBusy(true);
    try {
      const answer = await removeIrisFromList({
        objectListId,
        objectIris: selected.map(o => o.iri),
      });
      if (!answer.ok) throw new Error(answer.reason);
      setAsking(false);
      stop();
      addNotification({
        id: `removeFromList.done.${Date.now()}`,
        type: 'success',
        message: t('removed', {count: answer.removed, name: listName}),
      });
      router.refresh();
    } catch {
      setAsking(false);
      addNotification({
        id: `removeFromList.error.${Date.now()}`,
        type: 'error',
        message: t('removeError'),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="toolbar"
      aria-label={t('selectedCount', {count})}
      className="sticky top-0 z-20 mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-sm text-ink-800 shadow-sm"
    >
      <b className="font-semibold">{t('selectedCount', {count})}</b>
      <button
        type="button"
        onClick={() => selectAll(pageObjects)}
        className="font-medium underline"
      >
        {t('selectPage')}
      </button>
      <button type="button" onClick={clear} className="font-medium underline">
        {t('clearSelection')}
      </button>
      <span className="sm:ml-auto" />
      <div className="relative flex flex-wrap gap-2">
        <button
          type="button"
          disabled={count === 0 || busy}
          aria-expanded={asking}
          onClick={() => setAsking(!asking)}
          className="h-8 rounded-md bg-red-700 px-3 font-medium text-white hover:bg-red-800 disabled:opacity-50"
        >
          {t('removeButton', {count})}
        </button>
        <button
          type="button"
          onClick={stop}
          className="h-8 rounded-md border border-neutral-300 bg-white px-3 font-medium"
        >
          {t('stopSelecting')}
        </button>
        {asking && (
          <Question
            title={t('removeSelectedQuestion', {count})}
            text={t('removeSelectedText', {names, count, name: listName})}
            action={t('removeButton', {count})}
            cancel={t('cancelButton')}
            busy={busy}
            onAction={remove}
            onCancel={() => setAsking(false)}
          />
        )}
      </div>
    </div>
  );
}

export function Question({
  title,
  text,
  action,
  cancel,
  busy,
  onAction,
  onCancel,
}: {
  title: string;
  text: string;
  action: string;
  cancel: string;
  busy: boolean;
  onAction: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      onKeyDown={e => {
        if (e.key === 'Escape') onCancel();
      }}
      className="absolute right-0 top-11 z-30 flex w-96 max-w-[90vw] flex-col gap-3 rounded-lg border border-neutral-300 bg-white p-4 shadow-md"
    >
      <h2
        id={titleId}
        className="text-base font-semibold normal-case tracking-normal text-ink-800"
      >
        {title}
      </h2>
      <p className="text-sm">{text}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          ref={first}
          type="button"
          disabled={busy}
          onClick={onAction}
          className="h-9 rounded-md bg-red-700 px-3 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
        >
          {action}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="h-9 px-2 text-sm font-medium text-ink-700 underline"
        >
          {cancel}
        </button>
      </div>
    </div>
  );
}
