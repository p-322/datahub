'use client';

// "Download" with a pulldown for the format (decided by the owner on
// 2026-12-11), by the result count. Each choice is a link to the download
// of the current search; above 10,000 objects the button is disabled and
// says why.
import {useLocale, useTranslations} from 'next-intl';
import {useEffect, useRef, useState} from 'react';
import {ChevronDownIcon} from '@heroicons/react/20/solid';
import {downloadMax} from '@/lib/download-limit';

const formats = ['csv', 'xlsx', 'json'] as const;

export function DownloadMenu({
  total,
  query,
}: {
  total: number;
  // The search, as in the address of the results page.
  query: string;
}) {
  const t = useTranslations('Download');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const tooMany = total > downloadMax;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const href = (format: string) =>
    `/${locale}/objects/download?${query ? `${query}&` : ''}format=${format}`;

  return (
    <div ref={menu} className="relative flex flex-col items-end">
      <button
        type="button"
        disabled={tooMany}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-1 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {t('button')}
        <ChevronDownIcon className="w-4 h-4" aria-hidden="true" />
      </button>
      {tooMany && (
        <p className="text-xs text-neutral-600 mt-1 max-w-xs text-right">
          {t('tooMany', {count: total})}
        </p>
      )}
      {open && (
        <ul
          role="menu"
          className="absolute top-full right-0 z-20 mt-1 w-32 rounded-md border border-gray-300 bg-white py-1 shadow-lg text-sm"
        >
          {formats.map(format => (
            <li key={format} role="none">
              <a
                role="menuitem"
                href={href(format)}
                download
                onClick={() => setOpen(false)}
                className="block px-3 py-1 hover:bg-gray-100"
              >
                {t(`formats.${format}`)}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
