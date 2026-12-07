import {mergeTexts} from '@p-322/content/src/merge-texts';

// The interface texts in one language, as the site shows them: the datahub's
// own wording of every text, with the texts the customer words differently
// laid over it. The customer's texts are texts/<language>.json in the content
// folder in use.
export async function loadMessages(locale: string) {
  const defaults = (await import(`./${locale}/messages.json`)).default;
  const customer = (await import(`@p-322/content/current/texts/${locale}.json`))
    .default;

  return mergeTexts(defaults, customer);
}
