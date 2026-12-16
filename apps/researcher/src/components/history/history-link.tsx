// "History" at the end of the results bar (request 14, spec of 2026-12-16;
// canvas screen 17): a link to the history page in the bar's button style,
// with no menu, so no chevron. Only for sites that have the history.
import {useLocale, useTranslations} from 'next-intl';
import {ClockIcon} from '@heroicons/react/24/outline';
import {toolbarButtonClass} from '@/components/results/toolbar-classes';

export function HistoryLink({enabled}: {enabled: boolean}) {
  const t = useTranslations('History');
  const locale = useLocale();
  if (!enabled) return null;
  return (
    <a
      href={`/${locale}/history`}
      className={`${toolbarButtonClass} no-underline`}
    >
      <ClockIcon className="w-4 h-4" aria-hidden="true" />
      {t('link')}
    </a>
  );
}
