import {namesOfTexts, type Texts} from './merge-texts';

// What `npm run content` says about a customer's texts. Nothing here stops a
// build: it is a report for whoever writes the texts.

export interface TextsComparison {
  // Texts the customer has written that the datahub does not show: for
  // something it does not have, or under a name it does not know.
  notUsed: string[];
  // Texts the datahub shows in its own wording, because the customer has not
  // written them.
  notWorded: string[];
}

// Texts the datahub has no wording of its own for, and shows only for a
// customer that writes them. A customer that writes one is using it.
export const textsOnlyACustomerWrites = [
  // The line under the title of the home page.
  'Home.subtitle',
] as const;

export function compareTexts(datahub: Texts, customer: Texts): TextsComparison {
  const ofDatahub = namesOfTexts(datahub);
  const ofCustomer = namesOfTexts(customer);
  const known = new Set<string>([...ofDatahub, ...textsOnlyACustomerWrites]);
  const worded = new Set(ofCustomer);

  return {
    notUsed: ofCustomer.filter(name => !known.has(name)),
    notWorded: ofDatahub.filter(name => !worded.has(name)),
  };
}

interface Options {
  // Whether this customer means to word every text itself (`completeTexts`
  // in its settings). Only then is a text left to the datahub worth naming:
  // a customer that words just the texts it wants different leaves hundreds
  // to the datahub on purpose.
  completeTexts: boolean;
}

// The lines to print for one language; none when there is nothing to say.
export function describeTexts(
  locale: string,
  {notUsed, notWorded}: TextsComparison,
  {completeTexts}: Options
) {
  const lines: string[] = [];

  if (notUsed.length > 0) {
    lines.push(
      `texts/${locale}.json: ${notUsed.length} ${
        notUsed.length === 1 ? 'text is' : 'texts are'
      } not used by the datahub:`,
      ...notUsed.map(name => `  ${name}`)
    );
  }

  if (notWorded.length > 0) {
    const count = `texts/${locale}.json: ${notWorded.length} ${
      notWorded.length === 1 ? 'text is' : 'texts are'
    } shown in the datahub's own wording`;
    if (completeTexts) {
      lines.push(`${count}:`, ...notWorded.map(name => `  ${name}`));
    } else {
      lines.push(`${count}.`);
    }
  }

  return lines;
}
