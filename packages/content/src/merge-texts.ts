// Interface texts, as next-intl reads them: sections of named texts, nested
// to any depth.
export type Texts = {[key: string]: string | Texts};

// Lays a customer's texts over the datahub's own. The customer's file holds
// the texts that customer words differently; every other text keeps the
// datahub's wording. A text only the customer has is kept too: the datahub
// shows some texts only when a customer writes them, and a customer's own
// version of a part of a page has texts of its own. Neither argument is
// changed.
export function mergeTexts(defaults: Texts, customer: Texts): Texts {
  const merged: Texts = {};

  for (const [key, value] of Object.entries(defaults)) {
    const theirs = customer[key];

    if (typeof value === 'string') {
      merged[key] = typeof theirs === 'string' ? theirs : value;
    } else {
      merged[key] = mergeTexts(
        value,
        typeof theirs === 'object' && theirs !== null ? theirs : {}
      );
    }
  }

  for (const [key, theirs] of Object.entries(customer)) {
    if (!(key in defaults)) {
      merged[key] =
        typeof theirs === 'string' ? theirs : mergeTexts({}, theirs);
    }
  }

  return merged;
}

// The full name of every text, e.g. "Home.title".
export function namesOfTexts(texts: Texts, prefix = ''): string[] {
  return Object.entries(texts).flatMap(([key, value]) =>
    typeof value === 'string'
      ? [`${prefix}${key}`]
      : namesOfTexts(value, `${prefix}${key}.`)
  );
}
