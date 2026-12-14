import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import type {ZodIssue} from 'zod';
import {locales, missingPageFiles} from './pages';
import {replaceableParts, unknownPartFiles} from './parts';
import {checkPlaces, placesFile} from './places';
import {
  filesNamedIn,
  settingsSchema,
  themeSchema,
  type Settings,
} from './settings-schema';

// Reads a customer's content folder before the datahub is built against it
// and says what is wrong with it, one sentence per problem. An empty list
// means the build may go ahead.

export {locales};

// A change to this list or the next breaks customer folders that exist.
export const requiredFiles = [
  'settings.json',
  'theme/theme.json',
  ...locales.map(locale => `texts/${locale}.json`),
] as const;

export const requiredSettings = [
  'siteName',
  'siteUrl',
  'idPrefix',
  'nanopub',
] as const;

interface Options {
  // The customer's content folder.
  folder: string;
}

type Read = {found: false} | {found: true; value?: unknown; error?: string};

function readJson(file: string): Read {
  if (!existsSync(file)) {
    return {found: false};
  }
  try {
    return {found: true, value: JSON.parse(readFileSync(file, 'utf-8'))};
  } catch (err) {
    return {found: true, error: (err as Error).message};
  }
}

function describe(file: string, issue: ZodIssue) {
  const name = issue.path.join('.');
  const missing =
    issue.code === 'invalid_type' && issue.received === 'undefined';

  return missing
    ? `${file}: "${name}" is missing.`
    : `${file}: "${name}" is not right: ${issue.message}.`;
}

export function checkContentFolder({folder}: Options) {
  const problems: string[] = [];

  for (const file of requiredFiles) {
    if (!existsSync(join(folder, file))) {
      problems.push(`${file} is missing.`);
    }
  }

  let settings: Settings | undefined;
  const settingsFile = readJson(join(folder, 'settings.json'));
  if (settingsFile.found) {
    if (settingsFile.error) {
      problems.push(
        `settings.json cannot be read as JSON: ${settingsFile.error}.`
      );
    } else {
      const result = settingsSchema.safeParse(settingsFile.value);
      if (result.success) {
        settings = result.data;
      } else {
        problems.push(
          ...result.error.issues.map(issue => describe('settings.json', issue))
        );
      }
    }
  }

  if (settings) {
    for (const {file, setting} of filesNamedIn(settings)) {
      if (!existsSync(join(folder, file))) {
        problems.push(
          `${file} does not exist; settings.json names it under "${setting}".`
        );
      }
    }

    // A page the menu names and no language has. One that some language has
    // and another lacks is reported below, for every page.
    for (const {page} of settings.menu) {
      if (
        page !== undefined &&
        !locales.some(locale =>
          existsSync(join(folder, 'pages', locale, `${page}.mdx`))
        )
      ) {
        problems.push(
          `The menu in settings.json names the page "${page}", and pages/ holds no such page.`
        );
      }
    }
  }

  // A page shown in one language only would give the other language's
  // readers an empty page.
  for (const file of missingPageFiles(folder)) {
    problems.push(
      `${file} does not exist; a page has to exist in every language.`
    );
  }

  // A file in parts/ under a name the application does not ask for would be
  // ignored without a word.
  for (const file of unknownPartFiles(folder)) {
    problems.push(
      `${file} is not a part the datahub lets a customer replace. ` +
        `Those are: ${replaceableParts.join(', ')}. ` +
        'Files of your own that such a part uses go in a folder under parts/.'
    );
  }

  // The points of the places of creation, for the map (spec of 2026-12-14).
  const places = readJson(join(folder, placesFile));
  if (places.found) {
    if (places.error) {
      problems.push(`${placesFile} is not valid JSON: ${places.error}.`);
    } else {
      problems.push(...checkPlaces(places.value));
    }
  }

  const themeFile = readJson(join(folder, 'theme/theme.json'));
  if (themeFile.found) {
    if (themeFile.error) {
      problems.push(
        `theme/theme.json cannot be read as JSON: ${themeFile.error}.`
      );
    } else {
      const result = themeSchema.safeParse(themeFile.value);
      if (!result.success) {
        problems.push(
          ...result.error.issues.map(issue =>
            describe('theme/theme.json', issue)
          )
        );
      }
    }
  }

  for (const locale of locales) {
    const file = `texts/${locale}.json`;
    const textsFile = readJson(join(folder, file));
    // A text the datahub does not have is not a problem: it is reported
    // (texts-report.ts) and the build goes on.
    if (textsFile.found && textsFile.error) {
      problems.push(`${file} cannot be read as JSON: ${textsFile.error}.`);
    }
  }

  return problems;
}
