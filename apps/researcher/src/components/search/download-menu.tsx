'use client';

// "Download" with a pulldown for the format (decided by the owner on
// 2026-12-11), in the style of the other menus of the results (canvas
// screen 11). Each choice is a link to the download of the current search.
// Above 10,000 objects the menu still opens, with the reason at its top and
// the formats greyed out (screen 10, B).
import {useLocale, useTranslations} from 'next-intl';
import {
  ArrowDownTrayIcon,
  InformationCircleIcon,
} from '@heroicons/react/20/solid';
import {downloadMax} from '@/lib/download-limit';
import {ToolbarMenu, menuHeadingClass} from '@/components/results/toolbar-menu';

const formats = [
  {
    format: 'csv',
    mark: 'CSV',
    markClass: 'bg-white border-neutral-300 text-ink-800',
  },
  {
    format: 'xlsx',
    mark: 'XLSX',
    markClass: 'bg-green-50 border-green-300 text-green-900',
  },
  {
    format: 'json',
    mark: '{ }',
    markClass: 'bg-neutral-100 border-neutral-300 text-ink-800',
  },
] as const;

export function DownloadMenu({
  total,
  query,
  list,
}: {
  total: number;
  // The search, as in the address of the results page.
  query: string;
  // On a list's page: the list, so the download keeps to it (spec of
  // 2026-12-16).
  list?: {id: number; communitySlug: string};
}) {
  const t = useTranslations('Download');
  const locale = useLocale();
  const tooMany = total > downloadMax;
  const inList = list
    ? `list=${list.id}&community=${encodeURIComponent(list.communitySlug)}&`
    : '';
  const href = (format: string) =>
    `/${locale}/objects/download?${
      query ? `${query}&` : ''
    }${inList}format=${format}`;

  return (
    <ToolbarMenu
      label={t('button')}
      icon={<ArrowDownTrayIcon className="w-4 h-4" aria-hidden="true" />}
      width="w-80"
    >
      {close =>
        tooMany ? (
          <>
            <div className="m-0.5 mb-1.5 flex gap-2.5 rounded-md bg-amber-50 px-2.5 py-2 text-xs leading-relaxed text-amber-900">
              <InformationCircleIcon
                className="mt-0.5 w-4 h-4 shrink-0"
                aria-hidden="true"
              />
              {t('tooMany', {count: total})}
            </div>
            {formats.map(({format, mark, markClass}) => (
              <div
                key={format}
                aria-disabled="true"
                className="flex items-center gap-3 px-2.5 py-1.5 opacity-50"
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-[9px] font-bold ${markClass}`}
                  aria-hidden="true"
                >
                  {mark}
                </span>
                <span className="text-sm font-semibold text-ink-800">
                  {t(`formats.${format}`)}
                </span>
              </div>
            ))}
          </>
        ) : (
          <>
            <div className={menuHeadingClass}>
              {t('heading', {count: total})}
            </div>
            {formats.map(({format, mark, markClass}) => (
              <a
                key={format}
                role="menuitem"
                href={href(format)}
                download
                onClick={close}
                className="flex items-center gap-3 rounded-md px-2.5 py-2 no-underline hover:bg-sky-50"
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-[9px] font-bold ${markClass}`}
                  aria-hidden="true"
                >
                  {mark}
                </span>
                <span className="flex flex-col">
                  <span className="text-sm font-semibold text-ink-800">
                    {t(`formats.${format}`)}
                  </span>
                  <span className="text-xs text-neutral-600">
                    {t(`describe.${format}`)}
                  </span>
                </span>
              </a>
            ))}
            <p className="mx-1 mt-1.5 border-t border-neutral-200 px-1.5 pt-2 pb-1 text-xs leading-relaxed text-neutral-600">
              {t('about')}
            </p>
          </>
        )
      }
    </ToolbarMenu>
  );
}
