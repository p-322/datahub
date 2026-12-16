'use client';

// Band 3 of the results page (decided by the owner on 2026-12-11; canvas
// screens 9 and 10): an overview of what was found, in cards of one size.
// It can be folded; whether it is open is remembered in this browser only
// (owner: fine). Not drawn while it has no cards: the charts come later.
import {ChevronDownIcon, ChevronUpIcon} from '@heroicons/react/20/solid';
import {useTranslations} from 'next-intl';
import {ReactNode, useEffect, useId, useState} from 'react';

export const overviewStorageKey = 'datahub.resultsOverview';

export interface OverviewCard {
  id: string;
  title: string;
  content: ReactNode;
  // The band's whole width, at the card's own height (the time-and-place
  // card, spec of 2026-12-14).
  wide?: boolean;
  // What the card shows while the band is folded; open() opens the band.
  folded?: (open: () => void) => ReactNode;
}

function storedOpen(): boolean {
  try {
    return window.localStorage.getItem(overviewStorageKey) !== 'closed';
  } catch {
    return true;
  }
}

export function ResultsOverview({
  hasSearch,
  inList = false,
  cards,
}: {
  hasSearch: boolean;
  // On a list's page, with no search: the list, not the whole collection
  // (owner, 2026-12-16).
  inList?: boolean;
  cards: OverviewCard[];
}) {
  const t = useTranslations('Results.overview');
  const titleId = useId();
  const [open, setOpen] = useState(true);
  useEffect(() => setOpen(storedOpen()), []);

  if (cards.length === 0) return null;

  const setRemembered = (next: boolean) => {
    setOpen(next);
    try {
      window.localStorage.setItem(overviewStorageKey, next ? 'open' : 'closed');
    } catch {
      // Not remembered; it still opens and closes.
    }
  };
  const toggle = () => setRemembered(!open);
  const foldedLines = cards.filter(card => card.folded);

  const Chevron = open ? ChevronUpIcon : ChevronDownIcon;
  return (
    <section
      aria-labelledby={titleId}
      className="rounded-lg border border-neutral-200 px-3.5 py-2.5"
    >
      <div className="flex items-center gap-2">
        <h3
          id={titleId}
          className="text-sm font-semibold normal-case tracking-normal text-ink-800"
        >
          {hasSearch ? t('title') : inList ? t('list') : t('whole')}
        </h3>
        <button
          type="button"
          aria-expanded={open}
          onClick={toggle}
          className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-sky-800 hover:underline"
        >
          {open ? t('hide') : t('show')}
          <Chevron className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
      {!open && foldedLines.length > 0 && (
        <div className="mt-2 flex flex-col gap-2">
          {foldedLines.map(card => (
            <div key={card.id}>{card.folded!(() => setRemembered(true))}</div>
          ))}
        </div>
      )}
      {open && (
        <div className="mt-2.5 grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map(card => (
            <div
              key={card.id}
              className={`flex flex-col gap-1.5 rounded-md bg-neutral-50 px-3 py-2.5 ${
                card.wide ? 'col-span-full' : 'h-32'
              }`}
            >
              {/* A wide card draws its own header (with its breadcrumb). */}
              {!card.wide && (
                <span className="text-xs font-semibold text-neutral-700">
                  {card.title}
                </span>
              )}
              {card.content}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
