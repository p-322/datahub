import {existsSync, readdirSync} from 'node:fs';
import {join} from 'node:path';

// The datahub has one design. The parts of a page named here are
// replaceable: a customer's folder may hold its own version of one, as
// parts/<name>.tsx, and the application then shows that version in place of
// its own. Whatever else that version needs lives in folders under parts/.
//
// The application looks a part up by its name here, so a name on this list
// is a promise to every customer that replaced the part.
export const replaceableParts = ['home-page', 'community-card'] as const;

const extension = '.tsx';

// The files directly in parts/. Folders under it are the customer's own.
function filesIn(folder: string) {
  const directory = join(folder, 'parts');

  return existsSync(directory)
    ? readdirSync(directory, {withFileTypes: true})
        .filter(entry => entry.isFile())
        .map(entry => entry.name)
        .sort()
    : [];
}

// The replaceable parts a customer has its own version of.
export function listParts(folder: string) {
  const files = filesIn(folder);

  return replaceableParts.filter(part => files.includes(part + extension));
}

// Files directly in parts/ that are no replaceable part: a misspelt name,
// most likely.
export function unknownPartFiles(folder: string) {
  const known = replaceableParts.map(part => part + extension);

  return filesIn(folder)
    .filter(file => !known.includes(file))
    .map(file => `parts/${file}`);
}

// The module the application reads (`current/parts.ts`, written by
// `npm run content`): for every replaceable part the customer's own version,
// or nothing. Written out in full because the application can only show a
// file it imports.
export function partsModule(found: readonly string[]) {
  const lines = [
    '// Written by `npm run content`. Do not edit: the next run replaces it.',
  ];
  replaceableParts.forEach((part, index) => {
    if (found.includes(part)) {
      lines.push(`import part${index} from './parts/${part}';`);
    }
  });
  lines.push(
    '',
    "// A customer's own version of a part, whatever it is given to show.",
    '// eslint-disable-next-line @typescript-eslint/no-explicit-any',
    'type Part = (props: any) => any;',
    '',
    'export const parts: Record<string, Part | undefined> = {'
  );
  replaceableParts.forEach((part, index) => {
    lines.push(
      `  ${JSON.stringify(part)}: ${
        found.includes(part) ? `part${index}` : 'undefined'
      },`
    );
  });
  lines.push('};');

  return lines.join('\n') + '\n';
}
