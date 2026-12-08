import {describe, expect, it} from '@jest/globals';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {mergeTexts} from './merge-texts';

// The datahub holds its own wording of every interface text. A customer's
// text file holds only the texts that customer words differently.
// `mergeTexts` lays the customer's texts over the datahub's and returns what
// the site shows.

type Texts = {[key: string]: string | Texts};

function namesOf(texts: Texts, prefix = ''): string[] {
  return Object.entries(texts).flatMap(([key, value]) =>
    typeof value === 'string'
      ? [`${prefix}${key}`]
      : namesOf(value, `${prefix}${key}.`)
  );
}

const readTexts = (file: string): Texts =>
  JSON.parse(readFileSync(file, 'utf-8'));

describe('mergeTexts', () => {
  const defaults: Texts = {
    Home: {title: 'Datahub', intro: 'Search the collections'},
    Footer: {contact: 'Contact'},
  };

  it('shows the customer wording of a text the customer rewords', () => {
    const texts = mergeTexts(defaults, {Home: {title: 'Our collections'}});

    expect(texts).toHaveProperty('Home.title', 'Our collections');
  });

  it('keeps the datahub wording of every text the customer leaves alone', () => {
    const texts = mergeTexts(defaults, {Home: {title: 'Our collections'}});

    expect(texts).toHaveProperty('Home.intro', 'Search the collections');
    expect(texts).toHaveProperty('Footer.contact', 'Contact');
  });

  it('returns the datahub wording when the customer rewords nothing', () => {
    expect(mergeTexts(defaults, {})).toEqual(defaults);
  });

  // The datahub shows some texts only when a customer writes them (the line
  // under the title of the home page), and a customer's own version of a
  // part of a page has texts of its own.
  it('keeps a text only the customer has', () => {
    const texts = mergeTexts(defaults, {
      Home: {subtitle: 'For everyone'},
      Walkthrough: {title: 'How it works'},
    });

    expect(texts).toHaveProperty('Home.subtitle', 'For everyone');
    expect(texts).toHaveProperty('Walkthrough.title', 'How it works');
    expect(texts).toHaveProperty('Home.title', 'Datahub');
  });

  it('leaves the datahub texts it was given unchanged', () => {
    const before = JSON.stringify(defaults);

    mergeTexts(defaults, {Home: {title: 'Our collections'}});

    expect(JSON.stringify(defaults)).toBe(before);
  });
});

// The real files: the datahub's own texts and the example folder's. A new
// feature adds texts to the datahub's file only; every one of them must reach
// the site without the customer's file being touched.
describe.each(['en', 'nl'])('the example folder over the %s texts', locale => {
  const defaults = readTexts(
    join(
      __dirname,
      '..',
      '..',
      '..',
      'apps',
      'researcher',
      'src',
      'messages',
      locale,
      'messages.json'
    )
  );
  const customer = readTexts(
    join(__dirname, '..', 'example', 'texts', `${locale}.json`)
  );

  it('shows every text the datahub has, and no other', () => {
    const texts = mergeTexts(defaults, customer);

    expect(namesOf(texts).sort()).toEqual(namesOf(defaults).sort());
  });
});
