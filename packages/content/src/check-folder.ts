import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import type {ZodIssue} from 'zod';
import {namesOfTexts, type Texts} from './merge-texts';
import {
  filesNamedIn,
  settingsSchema,
  themeSchema,
  type Settings,
} from './settings-schema';

// Reads a customer's content folder before the datahub is built against it
// and says what is wrong with it, one sentence per problem. An empty list
// means the build may go ahead.

export const locales = ['en', 'nl'] as const;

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
  // The datahub's own interface texts: <locale>/messages.json per language.
  defaultTextsFolder: string;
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

export function checkContentFolder({folder, defaultTextsFolder}: Options) {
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

    for (const page of settings.menu) {
      for (const locale of locales) {
        const file = `pages/${locale}/${page}.mdx`;
        if (!existsSync(join(folder, file))) {
          problems.push(
            `${file} does not exist; the menu in settings.json names the page "${page}".`
          );
        }
      }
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
    if (!textsFile.found) {
      continue;
    }
    if (textsFile.error) {
      problems.push(`${file} cannot be read as JSON: ${textsFile.error}.`);
      continue;
    }

    const defaults = JSON.parse(
      readFileSync(join(defaultTextsFolder, locale, 'messages.json'), 'utf-8')
    ) as Texts;
    const known = new Set(namesOfTexts(defaults));

    for (const name of namesOfTexts(textsFile.value as Texts)) {
      if (!known.has(name)) {
        problems.push(
          `${file} rewords "${name}", a text the datahub does not have.`
        );
      }
    }
  }

  return problems;
}
