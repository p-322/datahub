'use client';

// "Remove from list" in the bar of a list's page (spec of 2026-12-16; canvas
// board 21), where the search page has "Add to list": the objects of the
// search, or every object with no search, after one question with the count
// on the button too. No limit. Only for members: the page leaves it out for
// anyone else. Then a notification, and the page reads the list again.
import {useEffect, useId, useRef, useState} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import {useRouter} from 'next/navigation';
import {useNotifications} from '@p-322/ui';
import {removeSearchFromList} from '@/lib/lists/actions';
import {toolbarButtonClass} from '@/components/results/toolbar-classes';
import {RemoveIcon} from './remove-icon';

export function RemoveFromList({
  objectListId,
  listName,
  total,
  listTotal,
  query,
}: {
  objectListId: number;
  listName: string;
  // What the search on the page finds, and what the list holds.
  total: number;
  listTotal: number;
  // The search, as in the page's address.
  query: string;
}) {
  const t = useTranslations('ObjectList');
  const locale = useLocale();
  const router = useRouter();
  const {addNotification} = useNotifications();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const all = !new URLSearchParams(query).get('q');

  async function remove() {
    setBusy(true);
    try {
      const answer = await removeSearchFromList({objectListId, query, locale});
      setAsking(false);
      if (!answer.ok) throw new Error(answer.reason);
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
    <div className="relative">
      <button
        type="button"
        className={toolbarButtonClass}
        disabled={total === 0 || busy}
        aria-expanded={asking}
        onClick={() => setAsking(!asking)}
      >
        <RemoveIcon />
        {t('removeFromList')}
      </button>
      {asking && (
        <Question
          title={
            all
              ? t('removeAllQuestion', {count: total})
              : t('removeQuestion', {count: total})
          }
          text={
            all
              ? t('removeAllText', {name: listName})
              : t('removeText', {name: listName, rest: listTotal - total})
          }
          action={
            all ? t('removeAllButton') : t('removeButton', {count: total})
          }
          cancel={t('cancelButton')}
          busy={busy}
          onAction={remove}
          onCancel={() => setAsking(false)}
        />
      )}
    </div>
  );
}

function Question({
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
