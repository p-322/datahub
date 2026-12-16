'use client';

// The back link on an object, History and a list (spec of 2026-12-16; canvas
// board 23): to the page below the current one in this tab's trail, naming
// it; the browser's own back when that page is the one just before, so the
// scroll position returns; the page's parent when the tab has none.
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {usePathname, useRouter} from 'next/navigation';
import {useTranslations} from 'next-intl';
import {ChevronLeftIcon} from '@heroicons/react/20/solid';
import {
  backTarget,
  readTrail,
  tabStorage,
  trailEvent,
  TrailPage,
} from '@/lib/back/trail';

export function BackLink({
  fallback,
  className,
}: {
  // Where it goes when this tab has no page to go back to.
  fallback: {href: string; label: string};
  className?: string;
}) {
  const t = useTranslations('Back');
  const router = useRouter();
  const pathname = usePathname();
  const [back, setBack] = useState<
    {target: TrailPage; justBefore: boolean} | undefined
  >();

  useEffect(() => {
    const read = () => {
      const trail = readTrail(tabStorage());
      const current = `${pathname}${window.location.search}`;
      const target = backTarget(trail, current);
      const here = trail[trail.length - 1];
      setBack(
        target ? {target, justBefore: here?.from === target.url} : undefined
      );
    };
    read();
    window.addEventListener(trailEvent, read);
    return () => window.removeEventListener(trailEvent, read);
  }, [pathname]);

  const label = back
    ? t(back.target.kind, {name: back.target.name ?? ''})
    : fallback.label;
  return (
    <Link
      href={back ? back.target.url : fallback.href}
      className={className}
      onClick={e => {
        if (back?.justBefore) {
          e.preventDefault();
          router.back();
        }
      }}
    >
      <ChevronLeftIcon className="w-4 h-4" aria-hidden="true" />
      {label}
    </Link>
  );
}
