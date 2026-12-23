import createIntlMiddleware from 'next-intl/middleware';
import {clerkMiddleware} from '@clerk/nextjs/server';
import {locales} from './navigation';
import {LocaleEnum} from '@/definitions';
import {NextResponse} from 'next/server';
import {isArchivePath} from './lib/archive-path';
import {settings} from '@p-322/content';

export const config = {
  // Skip all internal paths, and the museums' images: they have no language
  matcher: ['/((?!.*\\..*|_next|museum-image).*)', '/', '/(api|trpc)(.*)'],
};

// This middleware intercepts requests to `/` and will redirect
// to one of the configured locales instead (e.g. `/en`).
// In the background a cookie is set that will remember the
// locale of the last page that the user has visited.
// The middleware furthermore passes the resolved locale
// to components.
const handleI18nRouting = createIntlMiddleware({
  locales,
  defaultLocale: LocaleEnum.En,
});

export default clerkMiddleware((auth, request) => {
  // An old ARK (/ark:/27023/…) gets no language: it is answered by the
  // customer's archive page, the address in the browser unchanged.
  // A host the settings name in archiveHosts (data.colonialcollections.nl)
  // shows nothing but the archive page, whatever the address.
  const host = (request.headers.get('host') ?? request.nextUrl.hostname)
    .split(':')[0]
    .toLowerCase();
  if (
    isArchivePath(request.nextUrl.pathname) ||
    (settings.archiveHosts ?? []).includes(host)
  ) {
    return NextResponse.rewrite(new URL('/archive-page', request.url));
  }
  return handleI18nRouting(request);
});
