'use client';

// Decided by the owner on 2026-12-14: with the default notice off, an object
// without notices from communities says so, instead of an empty list.
import {useTranslations} from 'next-intl';

export function NoNotices() {
  const t = useTranslations('LocalContextsNoticesOverview');
  return (
    <p className="mt-4 text-sm italic text-neutral-600">{t('noNotices')}</p>
  );
}
