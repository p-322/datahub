'use client';

// "Remove from list" in the bar of a list's page (spec of 2026-12-16; canvas
// boards 21 and 22), where the search page has "Add to list". Two choices
// (owner, 2026-12-16): the search's objects, or with no search every object
// of the list, after one question with the count on the button too, no
// limit; or selecting objects to remove (the selection bar takes over). Only
// for members: the page leaves it out for anyone else.
import {useEffect, useRef, useState} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import {useRouter} from 'next/navigation';
import {ChevronDownIcon} from '@heroicons/react/20/solid';
import {useNotifications} from '@p-322/ui';
import {removeSearchFromList} from '@/lib/lists/actions';
import {useListSelection} from '@/lib/lists/selection-store';
import {toolbarButtonClass} from '@/components/results/toolbar-classes';
import {RemoveIcon} from './remove-icon';
import {Question} from './selection-bar';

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
  // The search, as in the page's address, without the page.
  query: string;
}) {
  const t = useTranslations('ObjectList');
  const locale = useLocale();
  const router = useRouter();
  const {addNotification} = useNotifications();
  const startSelecting = useListSelection(s => s.start);
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const here = useRef<HTMLDivElement>(null);
  const all = !new URLSearchParams(query).get('q');

  // The menu closes on a click outside it and on Escape, as the bar's
  // other menus.
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!here.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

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

  const item =
    'flex w-full flex-col items-start gap-0.5 rounded-md px-2.5 py-2 text-left text-sm text-ink-800 hover:bg-neutral-100 focus:bg-neutral-100 focus:outline-none';

  return (
    <div
      className="relative"
      ref={here}
      onKeyDown={e => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <button
        type="button"
        className={toolbarButtonClass}
        disabled={total === 0 || busy}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setAsking(false);
          setOpen(!open);
        }}
      >
        <RemoveIcon />
        {t('removeFromList')}
        <ChevronDownIcon className="w-4 h-4" aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-11 z-30 flex w-80 flex-col rounded-lg border border-neutral-300 bg-white p-1.5 shadow-md"
        >
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              setOpen(false);
              setAsking(true);
            }}
          >
            <span className="font-semibold">
              {t('removeButton', {count: total})}
            </span>
            <span className="text-xs text-neutral-600">
              {t('removeSearchHint')}
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              setOpen(false);
              startSelecting(objectListId, query);
            }}
          >
            <span className="font-semibold">{t('selectToRemove')}</span>
            <span className="text-xs text-neutral-600">
              {t('selectToRemoveHint')}
            </span>
          </button>
        </div>
      )}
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
