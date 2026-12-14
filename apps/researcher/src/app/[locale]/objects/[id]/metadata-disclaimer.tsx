'use client';

// The disclaimer at the top of the object page, above the metadata (request
// 1, decided by the owner on 2026-12-14): a light green block, in the colours of the site's success
// notification, without a close button. The text is the implementation's
// own; the datahub's is empty, and an empty text shows no block.
import {useTranslations} from 'next-intl';
import {InformationCircleIcon} from '@heroicons/react/24/outline';

export function MetadataDisclaimer() {
  const t = useTranslations('ObjectDetails');
  if (String(t.raw('metadataDisclaimer') ?? '').trim() === '') return null;

  return (
    <div
      role="note"
      className="mt-10 flex gap-3 rounded-xl border border-accent-200 bg-accent-50 p-4 text-accent-800"
    >
      <InformationCircleIcon
        className="mt-0.5 h-5 w-5 shrink-0"
        aria-hidden="true"
      />
      <p>
        {t.rich('metadataDisclaimer', {
          b: chunks => <strong className="text-accent-800">{chunks}</strong>,
        })}
      </p>
    </div>
  );
}
