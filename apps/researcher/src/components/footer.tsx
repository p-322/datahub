import {Link} from '@/navigation';
import {FundingDisclosure, Wordmark} from '@p-322/ui/branding';
import {getLocale, getTranslations} from 'next-intl/server';
import {settings} from '@p-322/content';
import {images} from '@p-322/content/current/assets';
import Image from 'next/image';
import {menuLinks} from '@p-322/content/src/menu';
import ToFilteredListButton from './to-filtered-list-button';

export default async function Footer() {
  const t = await getTranslations('Navigation');
  // The customer's own links, from its settings: the same ones the header
  // shows.
  const {main, more} = menuLinks(settings.menu, await getLocale());

  return (
    <footer className="w-full mt-20 text-ink-200">
      <div className="bg-ink-800 px-4 sm:px-10 pt-16 pb-12">
        <div className="max-w-7xl w-full mx-auto flex flex-col gap-8 lg:gap-10 lg:flex-row">
          <div className="w-full lg:w-1/3 border-ink-600 lg:border-r pr-4">
            <Link href="/" className="no-underline text-white">
              <Wordmark tagline={t('datahub')} />
            </Link>
          </div>
          <div className="w-full lg:w-1/3 border-ink-600 border-t lg:border-t-0 lg:border-r pt-6 lg:pt-0">
            <div className="flex flex-col gap-2 text-sm max-w-80 pr-4 leading-relaxed">
              <p className="whitespace-pre-wrap">{t('footerText')}</p>
            </div>
          </div>
          <div className="w-full lg:w-1/3 flex gap-10 border-t pt-6 lg:pt-0 lg:border-t-0 border-ink-600">
            <nav className="flex flex-col gap-1 text-lg font-semibold">
              <ToFilteredListButton baseUrl="/objects">
                {t('searchObjects')}
              </ToFilteredListButton>
              <ToFilteredListButton baseUrl="/communities">
                {t('communities')}
              </ToFilteredListButton>
              {main.map(link =>
                link.external ? (
                  <a key={link.href} href={link.href}>
                    {link.label}
                  </a>
                ) : (
                  <Link key={link.href} href={link.href}>
                    {link.label}
                  </Link>
                )
              )}
            </nav>
            {more.length > 0 && (
              <nav className="flex flex-col gap-1 text-sm">
                {more.map(link =>
                  link.external ? (
                    <a key={link.href} href={link.href}>
                      {link.label}
                    </a>
                  ) : (
                    <Link key={link.href} href={link.href}>
                      {link.label}
                    </Link>
                  )
                )}
              </nav>
            )}
          </div>
        </div>
        {/* The customer's drawing along the bottom of the footer. */}
        {settings.footerImage && (
          <div className="max-w-3xl mx-auto mt-12 -mb-12 opacity-20">
            <Image
              src={images[settings.footerImage]}
              alt=""
              className="w-full h-auto"
            />
          </div>
        )}
      </div>
      <div className="bg-ink-900 px-4 sm:px-10 py-6 border-t border-white/10">
        <FundingDisclosure className="max-w-7xl w-full mx-auto text-ink-200/90" />
      </div>
    </footer>
  );
}
