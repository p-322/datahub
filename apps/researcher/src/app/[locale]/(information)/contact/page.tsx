import {LocalizedMarkdown} from '@p-322/ui';
import {getTranslations} from 'next-intl/server';

// No contact form: the customer's contact page, then a plain "Mail us" text.
export default async function Contact() {
  const t = await getTranslations('Contact');

  return (
    <>
      <LocalizedMarkdown name="contact" contentPath="@p-322/content" />
      <p className="font-semibold">{t('mailUs')}</p>
    </>
  );
}
