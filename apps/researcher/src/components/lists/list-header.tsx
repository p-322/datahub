'use client';

// The bar at the top of a list's page (a list as a sub-collection, spec of
// 2026-12-16; canvas board 20, with the owner's changes): back, the list's
// name, the community, and the edit button where the user may edit; under it
// the description's first line, with "Read more" to fold the rest open.
import {ReactNode, useState} from 'react';
import {useTranslations} from 'next-intl';
import Link from 'next/link';
import {ChevronDownIcon} from '@heroicons/react/20/solid';
import {BackLink} from '@/components/back/back-link';

export function ListHeader({
  name,
  description,
  community,
  edit,
}: {
  name: string;
  description: string | null;
  community: {name: string; slug: string};
  edit?: ReactNode;
}) {
  const t = useTranslations('ObjectList');
  const more = useTranslations('ReadMoreText');
  const back = useTranslations('Back');
  const [open, setOpen] = useState(false);
  const communityHref = `/communities/${community.slug}`;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {/* Back to the page you came from (canvas board 23). */}
        <BackLink
          fallback={{
            href: communityHref,
            label: back('community', {name: community.name}),
          }}
          className="no-underline rounded-full px-3 py-1 text-xs bg-neutral-100 flex gap-1 items-center text-ink-800"
        />
        <h1 className="text-xl md:text-2xl" tabIndex={0}>
          {name}
        </h1>
        <span className="text-sm text-neutral-600">
          {t('listOf')} <Link href={communityHref}>{community.name}</Link>
        </span>
        {edit && <div className="sm:ml-auto">{edit}</div>}
      </div>
      {description && (
        <div className="flex items-baseline gap-2">
          <p
            data-testid="list-description"
            className={`m-0 text-sm min-w-0 flex-1 ${
              open ? 'whitespace-pre-line' : 'truncate'
            }`}
          >
            {description}
          </p>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="shrink-0 inline-flex items-center gap-1 text-sm font-medium text-ink-700"
          >
            {open ? more('readLess') : more('readMore')}
            <ChevronDownIcon
              className={`w-4 h-4 ${open ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      )}
    </div>
  );
}
