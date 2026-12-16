// "History" at the end of the results bar (request 14, spec of 2026-12-16;
// canvas screen 17): a link to the history page in the bar's button style,
// with no menu, so no chevron. On every site (owner, 2026-12-16).
import {useLocale, useTranslations} from 'next-intl';
import {ClockIcon} from '@heroicons/react/24/outline';
import {toolbarButtonClass} from '@/components/results/toolbar-classes';

export function HistoryLink() {
  const t = useTranslations('History');
  const locale = useLocale();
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
