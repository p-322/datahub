import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';

// A customer's archive page, in its content folder. The datahub serves it,
// unchanged, for every address that starts with /ark: (the language step
// leaves those addresses alone). Nothing in the datahub links to it.
export const archivePageFile = 'archive/index.html';

// The module `npm run content` writes in the folder in use. The application
// can only serve a file it imports, so the page goes into a module.
export const archiveModuleFile = 'archive.ts';

// The customer's archive page, or null for a customer without one.
export function customerArchivePage(folder: string) {
  const file = join(folder, archivePageFile);

  return existsSync(file) ? readFileSync(file, 'utf-8') : null;
}

// The module's text: the page as a string, or null.
export function archiveModule(page: string | null) {
  return [
    '// Written by `npm run content`. Do not edit: the next run replaces it.',
    `export const archivePage: string | null = ${JSON.stringify(page)};`,
    '',
  ].join('\n');
}
