'use client';

// The history of the objects a user visited (request 14, spec of
// 2026-12-16; canvas screens 18 and 19): kept in this browser only, off
// until the user switches it on. A list like the browser's own history,
// grouped by the day of the last visit: today open, earlier days closed.
import {useCallback, useEffect, useId, useRef, useState} from 'react';
import {useFormatter, useLocale, useTranslations} from 'next-intl';
import {ChevronDownIcon, ChevronRightIcon} from '@heroicons/react/24/solid';
import {XMarkIcon} from '@heroicons/react/24/outline';
import {
  clearObjects,
  groupByDay,
  readHistory,
  removeObject,
  setOn,
  storageWorks,
  type History,
  type HistoryObject,
} from '@/lib/history';
import {encodeRouteSegment} from '@/lib/clerk-route-segment-transformer';
import {browserStorage} from './browser-storage';

type Ask = 'clear' | 'off' | null;

// Name, museum, inventory number and the remove button, in one row; on a
// phone the row stacks.
const columns =
  'sm:grid sm:grid-cols-[11rem_minmax(0,1fr)_14rem_10rem_2.25rem] sm:items-center sm:gap-3';

export function HistoryPage({
  storageKey,
  now,
}: {
  storageKey: string;
  // For tests: the moment "today" is measured from.
  now?: Date;
}) {
  const t = useTranslations('History');
  const tc = useTranslations('HeritageObjectCard');
  const format = useFormatter();
  const locale = useLocale();
  const switchLabel = useId();
  // Undefined until read in the browser; null when the browser keeps nothing.
  const [history, setHistory] = useState<History | null | undefined>();
  const [ask, setAsk] = useState<Ask>(null);
  const [opened, setOpened] = useState<Set<number>>(new Set());

  const read = useCallback(() => {
    const storage = browserStorage();
    setHistory(
      storage && storageWorks(storage) ? readHistory(storage, storageKey) : null
    );
  }, [storageKey]);

  useEffect(() => {
    read();
    // Another tab of the same site changed it.
    const onStorage = (e: StorageEvent) => {
      if (e.key === storageKey) read();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [read, storageKey]);

  const change = (act: (storage: Storage) => void) => {
    const storage = browserStorage();
    if (!storage) return;
    act(storage);
    read();
  };

  if (history === undefined) return null;

  const back = (
    <a
      href={`/${locale}/objects`}
      onClick={e => {
        // Back to the very search, when the page was opened from it.
        try {
          const from = new URL(document.referrer);
          if (
            from.origin === window.location.origin &&
            from.pathname.startsWith(`/${locale}/objects`)
          ) {
            e.preventDefault();
            window.history.back();
          }
        } catch {
          // No referrer: follow the link
        }
      }}
      className="text-sm font-medium"
    >
      ← {t('back')}
    </a>
  );

  if (history === null) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <h1 className="text-2xl md:text-4xl">{t('title')}</h1>
        <p className="max-w-2xl rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {t('unavailable')}
        </p>
      </div>
    );
  }

  const {on, objects} = history;
  const days = groupByDay(objects, now ?? new Date());
  const name = (o: HistoryObject) =>
    o.name ||
    (o.nameFallback
      ? tc('nameFallback', {kind: o.nameFallback})
      : tc('noName'));

  return (
    <div className="flex flex-col gap-4">
      {back}
      <div className="flex items-baseline gap-3">
        <h1 className="text-2xl md:text-4xl">{t('title')}</h1>
        {objects.length > 0 && (
          <span className="text-sm">{t('count', {count: objects.length})}</span>
        )}
      </div>
      <p className="max-w-2xl text-sm leading-relaxed">
        {on || objects.length > 0 ? t('introOn') : t('introOff')}
      </p>

      <div className="flex flex-wrap items-center gap-3 rounded-md bg-neutral-100 px-3 py-2.5">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby={switchLabel}
          onClick={() => {
            if (!on) change(s => setOn(s, storageKey, true));
            else if (objects.length > 0) setAsk('off');
            else change(s => setOn(s, storageKey, false));
          }}
          className={`flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition ${
            on ? 'justify-end bg-accent-600' : 'justify-start bg-ink-300'
          }`}
        >
          <span className="block h-5 w-5 rounded-full bg-white" />
        </button>
        <span id={switchLabel} className="text-sm text-ink-800">
          {t('switch')}
        </span>
        {objects.length > 0 && (
          <button
            type="button"
            onClick={() => setAsk('clear')}
            className="ml-auto text-sm font-medium text-ink-700 underline"
          >
            {t('clearAll')}
          </button>
        )}
      </div>

      {ask === 'clear' && (
        <Question
          question={t('clearQuestion', {count: objects.length})}
          onCancel={() => setAsk(null)}
          cancel={t('cancel')}
          actions={[
            {
              label: t('clear'),
              onClick: () => {
                change(s => clearObjects(s, storageKey));
                setAsk(null);
              },
            },
          ]}
        />
      )}
      {ask === 'off' && (
        <Question
          title={t('offTitle')}
          question={t('offQuestion', {count: objects.length})}
          onCancel={() => setAsk(null)}
          cancel={t('cancel')}
          actions={[
            {
              label: t('keep'),
              onClick: () => {
                change(s => setOn(s, storageKey, false, {keep: true}));
                setAsk(null);
              },
            },
            {
              label: t('clear'),
              onClick: () => {
                change(s => setOn(s, storageKey, false, {keep: false}));
                setAsk(null);
              },
            },
          ]}
        />
      )}

      {days.length > 0 && (
        <div>
          <div
            aria-hidden="true"
            className={`hidden border-b border-ink-300 pb-1.5 pl-8 pr-2 text-xs font-semibold text-neutral-600 ${columns}`}
          >
            <span>{t('viewed')}</span>
            <span>{t('object')}</span>
            <span>{t('museum')}</span>
            <span>{t('identifier')}</span>
            <span />
          </div>
          {days.map(day => {
            const open = day.today || opened.has(day.date.getTime());
            return (
              <section key={day.date.getTime()}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() =>
                    setOpened(prev => {
                      const next = new Set(prev);
                      if (open) next.delete(day.date.getTime());
                      else next.add(day.date.getTime());
                      return next;
                    })
                  }
                  className="flex min-h-[2.75rem] w-full items-center gap-2 border-b border-neutral-200 px-2 text-left text-sm font-semibold text-ink-800"
                >
                  {open ? (
                    <ChevronDownIcon className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {day.today
                      ? t('today')
                      : format.dateTime(day.date, {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                  </span>
                  <span className="ml-auto font-normal text-neutral-600">
                    {t('count', {count: day.objects.length})}
                  </span>
                </button>
                {open && (
                  <ul className="m-0 list-none p-0">
                    {day.objects.map(o => (
                      <li
                        key={o.id}
                        className={`relative flex flex-col gap-0.5 border-b border-neutral-200 py-2 pl-8 pr-12 text-sm sm:min-h-[2.5rem] sm:py-0 sm:pr-2 ${columns}`}
                      >
                        <span className="order-2 text-neutral-600 tabular-nums sm:order-none">
                          {format.dateTime(new Date(o.visitedAt), {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            hourCycle: 'h23',
                          })}
                        </span>
                        <a
                          href={`/${locale}/objects/${encodeRouteSegment(
                            o.id
                          )}`}
                          className="order-1 truncate font-medium text-ink-800 no-underline hover:underline sm:order-none"
                        >
                          {name(o)}
                        </a>
                        <span className="order-3 truncate sm:order-none">
                          {o.publisher}
                        </span>
                        <span className="order-4 truncate text-neutral-600 sm:order-none">
                          {o.identifier}
                        </span>
                        <button
                          type="button"
                          aria-label={t('remove', {name: name(o)})}
                          onClick={() =>
                            change(s => removeObject(s, storageKey, o.id))
                          }
                          className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full border border-neutral-300 bg-white text-ink-800 hover:bg-neutral-50 sm:static"
                        >
                          <XMarkIcon
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

// A question in a small dialog, its first answer focused.
function Question({
  title,
  question,
  actions,
  cancel,
  onCancel,
}: {
  title?: string;
  question: string;
  actions: {label: string; onClick: () => void}[];
  cancel: string;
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
      className="flex max-w-md flex-col gap-3 rounded-lg border border-neutral-300 bg-white p-4 shadow-md"
    >
      {title ? (
        <>
          <h2 id={titleId} className="text-base font-semibold text-ink-800">
            {title}
          </h2>
          <p className="text-sm">{question}</p>
        </>
      ) : (
        <p id={titleId} className="text-sm text-ink-800">
          {question}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {actions.map((a, i) => (
          <button
            key={a.label}
            ref={i === 0 ? first : undefined}
            type="button"
            onClick={a.onClick}
            className={
              i === 0
                ? 'h-9 rounded-md bg-ink-800 px-3.5 text-sm font-medium text-white'
                : 'h-9 rounded-md border border-neutral-300 bg-white px-3.5 text-sm font-medium text-ink-800'
            }
          >
            {a.label}
          </button>
        ))}
        <button
          type="button"
          onClick={onCancel}
          className="h-9 px-1.5 text-sm font-medium text-ink-700 underline"
        >
          {cancel}
        </button>
      </div>
    </div>
  );
}
