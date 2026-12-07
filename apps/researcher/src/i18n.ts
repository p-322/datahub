import {notFound} from 'next/navigation';
import {getRequestConfig} from 'next-intl/server';
import {locales} from './navigation';
import {LocaleEnum} from '@/definitions';
import {loadMessages} from './messages/load';

export default getRequestConfig(async ({locale}) => {
  if (!locales.includes(locale as LocaleEnum)) {
    notFound();
  }

  return {
    messages: await loadMessages(locale),
  };
});
