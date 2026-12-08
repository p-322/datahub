import '../globals.css';
// The customer's own stylesheet, after the datahub's so that its rules win.
// Empty for a customer without one.
import '@p-322/content/current/styles.css';
import {ReactNode} from 'react';
import {notFound} from 'next/navigation';
import {NextIntlClientProvider} from 'next-intl';
import {ClerkProvider} from '@clerk/nextjs';
import {getTranslations} from 'next-intl/server';
import Navigation from '@/components/navigation';
import AuthHealthCheck from '@/lib/auth-health-check';
import Footer from '@/components/footer';
import {loadMessages} from '@/messages/load';
// The customer's own typeface, when its settings name one. It is exposed as
// --font-sans, which the theme's font names can then start with.
import {font, images} from '@p-322/content/current/assets';
import {settings} from '@p-322/content';

interface Props {
  children: ReactNode;
  params: {locale: string};
}

interface MetadataProps {
  params: {
    locale: string;
  };
}
export async function generateMetadata({params: {locale}}: MetadataProps) {
  const t = await getTranslations({locale, namespace: 'Meta'});
  return {
    title: t('title'),
  };
}

export default async function RootLayout({children, params: {locale}}: Props) {
  const t = await getTranslations('ScreenReaderMenu');

  let messages;
  try {
    messages = await loadMessages(locale);
  } catch (err) {
    notFound();
  }

  const clerkLocale = (await import(`@/messages/${locale}/clerk`)).default;

  return (
    <ClerkProvider localization={clerkLocale}>
      {/* The customer's own icon for the browser tab, when its settings name
          one. */}
      {settings.favicon && (
        <link rel="icon" href={images[settings.favicon].src} sizes="any" />
      )}
      <html lang={locale} className={`scroll-smooth ${font.variable}`}>
        <body style={{overscrollBehaviorX: 'auto'}}>
          <div className="min-h-screen flex flex-col">
            <AuthHealthCheck />
            <NextIntlClientProvider locale={locale} messages={messages}>
              <div className="sr-only">
                <ul>
                  <li>
                    <a href="#facets">{t('jumpFilters')}</a>
                  </li>
                  <li>
                    <a href="#search-results">{t('jumpResults')}</a>
                  </li>
                  <li>
                    <a href="#page-navigation">{t('jumpNavigation')}</a>
                  </li>
                </ul>
              </div>
              <header className="w-full bg-ink-800 text-white py-2" id="top">
                <Navigation />
              </header>
              {children}
              <Footer />
            </NextIntlClientProvider>
          </div>
        </body>
      </html>
    </ClerkProvider>
  );
}
