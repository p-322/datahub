import {existsSync, readdirSync} from 'node:fs';
import {join} from 'node:path';

export const locales = ['en', 'nl'] as const;

const pagesIn = (folder: string, locale: string) => {
  const directory = join(folder, 'pages', locale);

  return existsSync(directory)
    ? readdirSync(directory)
        .filter(file => file.endsWith('.mdx'))
        .map(file => file.slice(0, -'.mdx'.length))
    : [];
};

// The pages a customer has: the names with a file in every language, in
// alphabetical order. `npm run content` writes this list into the settings,
// which is where the application asks whether a page exists.
export function listPages(folder: string) {
  const [first, ...others] = locales.map(locale => pagesIn(folder, locale));

  return first
    .filter(page => others.every(pages => pages.includes(page)))
    .sort();
}

// Pages that some language has and another lacks, as the files that are
// missing.
export function missingPageFiles(folder: string) {
  const perLocale = locales.map(locale => pagesIn(folder, locale));
  const all = [...new Set(perLocale.flat())].sort();

  return all.flatMap(page =>
    locales
      .filter((_locale, index) => !perLocale[index].includes(page))
      .map(locale => `pages/${locale}/${page}.mdx`)
  );
}
