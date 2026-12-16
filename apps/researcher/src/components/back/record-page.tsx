'use client';

// Records the page in this tab's trail (spec of 2026-12-16; canvas board
// 23), with its address and what it is, so a back link on a later page can
// name it and go back to it. In a Suspense boundary: it reads the search.
import {Suspense, useEffect} from 'react';
import {usePathname, useSearchParams} from 'next/navigation';
import {
  PageKind,
  readTrail,
  tabStorage,
  trailEvent,
  visit,
  writeTrail,
} from '@/lib/back/trail';

function Record({kind, name}: {kind: PageKind; name?: string}) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => {
    const storage = tabStorage();
    const url = search ? `${pathname}?${search}` : pathname;
    writeTrail(
      storage,
      visit(readTrail(storage), {url, kind, ...(name ? {name} : {})})
    );
    window.dispatchEvent(new Event(trailEvent));
  }, [pathname, search, kind, name]);
  return null;
}

export function RecordPage(props: {kind: PageKind; name?: string}) {
  return (
    <Suspense fallback={null}>
      <Record {...props} />
    </Suspense>
  );
}
