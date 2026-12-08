import {describe, expect, it} from '@jest/globals';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {namesOfTexts, type Texts} from './merge-texts';
import {
  compareTexts,
  describeTexts,
  textsOnlyACustomerWrites,
} from './texts-report';

// What `npm run content` says about a customer's texts, so that whoever
// writes them sees two things in one place: what they have written that the
// datahub does not show, and what the datahub shows that they have not
// written.

const defaults: Texts = {
  Home: {title: 'Datahub', intro: 'Search the collections'},
  Footer: {contact: 'Contact'},
};

describe('compareTexts', () => {
  it('lists a text of the customer that the datahub does not have', () => {
    const {notUsed} = compareTexts(defaults, {
      Home: {title: 'Our collections'},
      ContactForm: {send: 'Send'},
    });

    expect(notUsed).toEqual(['ContactForm.send']);
  });

  // The datahub shows such a text, so "not used" would be wrong.
  it.each([...textsOnlyACustomerWrites])(
    'does not list %s, which the datahub shows only for a customer that writes it',
    name => {
      const [section, text] = name.split('.');
      const {notUsed} = compareTexts(defaults, {[section]: {[text]: 'Ours'}});

      expect(notUsed).toEqual([]);
    }
  );

  it('lists a text of the datahub that the customer does not word', () => {
    const {notWorded} = compareTexts(defaults, {
      Home: {title: 'Our collections'},
    });

    expect(notWorded).toEqual(['Home.intro', 'Footer.contact']);
  });

  it('lists nothing when the customer words exactly the texts of the datahub', () => {
    expect(compareTexts(defaults, defaults)).toEqual({
      notUsed: [],
      notWorded: [],
    });
  });
});

describe('describeTexts', () => {
  const comparison = {
    notUsed: ['ContactForm.send'],
    notWorded: ['Home.intro', 'Footer.contact'],
  };

  it('always names the texts that are not used', () => {
    const lines = describeTexts('en', comparison, {completeTexts: false});

    expect(lines.join('\n')).toContain('ContactForm.send');
  });

  // A customer that words only the texts it wants different leaves hundreds
  // to the datahub on purpose; naming them all would bury the rest.
  it('counts, and does not name, the texts a customer leaves to the datahub', () => {
    const lines = describeTexts('en', comparison, {completeTexts: false});

    expect(lines.join('\n')).not.toContain('Home.intro');
    expect(lines.join('\n')).toContain('2');
  });

  it('names them for a customer that means to word every text itself', () => {
    const lines = describeTexts('en', comparison, {completeTexts: true});

    expect(lines.join('\n')).toContain('Home.intro');
    expect(lines.join('\n')).toContain('Footer.contact');
  });

  it('says nothing when there is nothing to report', () => {
    expect(
      describeTexts('en', {notUsed: [], notWorded: []}, {completeTexts: true})
    ).toEqual([]);
  });
});

// The real files. The example words nothing itself, so every text of the
// datahub is one it leaves to the datahub.
describe.each(['en', 'nl'])(
  'the example folder against the %s texts',
  locale => {
    const read = (file: string): Texts =>
      JSON.parse(readFileSync(file, 'utf-8'));
    const datahub = read(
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
    const example = read(
      join(__dirname, '..', 'example', 'texts', `${locale}.json`)
    );

    it('has no text the datahub does not use', () => {
      expect(compareTexts(datahub, example).notUsed).toEqual([]);
    });

    it('leaves every text to the datahub', () => {
      expect(compareTexts(datahub, example).notWorded).toHaveLength(
        namesOfTexts(datahub).length
      );
    });
  }
);
