// The title of the results (decided by the owner on 2026-12-11): the count;
// with no search, "All objects" with the count beside it, so the page never
// looks empty.
import {useTranslations} from 'next-intl';

export function ResultsHeading({
  total,
  hasSearch,
}: {
  total: number;
  hasSearch: boolean;
}) {
  const t = useTranslations('Results');
  if (hasSearch) {
    return (
      <h2 className="text-xl font-semibold text-ink-800" tabIndex={0}>
        {t('count', {count: total})}
      </h2>
    );
  }
  return (
    <h2 className="text-xl font-semibold text-ink-800" tabIndex={0}>
      {t('all')}
      <span className="ml-2 text-sm font-normal text-neutral-600">
        {t('count', {count: total})}
      </span>
    </h2>
  );
}
