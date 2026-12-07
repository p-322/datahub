import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import {basename, join, resolve} from 'node:path';
import {checkContentFolder, locales} from './check-folder';
import {filesNamedIn, settingsSchema} from './settings-schema';

// `npm run content -- <folder>`: makes a customer's content folder the one
// the datahub is built against.
//
// It checks the folder first and stops, naming every problem, when something
// is wrong. Only a folder that passes is copied to packages/content/current,
// which is where the application reads settings, colours, texts, pages and
// images from.

const packageFolder = resolve(__dirname, '..');
const repositoryFolder = resolve(packageFolder, '..', '..');
const currentFolder = join(packageFolder, 'current');
const defaultTextsFolder = join(
  repositoryFolder,
  'apps',
  'researcher',
  'src',
  'messages'
);

// The images and the font, as a module the application imports. Written out
// in full because Next.js reads an image's size, and a font's files, from
// imports it can see when it compiles.
function assetsModule(folder: string) {
  const settings = settingsSchema.parse(
    JSON.parse(readFileSync(join(folder, 'settings.json'), 'utf-8'))
  );
  const fontFiles = new Set(settings.font?.files ?? []);
  const images = [
    ...new Set(
      filesNamedIn(settings)
        .map(({file}) => file)
        .filter(file => !fontFiles.has(file))
    ),
  ];

  const lines = [
    '// Written by `npm run content`. Do not edit: the next run replaces it.',
    "import type {StaticImageData} from 'next/image';",
  ];
  if (settings.font) {
    lines.push("import localFont from 'next/font/local';");
  }
  images.forEach((file, index) => {
    lines.push(`import image${index} from './${file}';`);
  });
  lines.push('', 'export const images: Record<string, StaticImageData> = {');
  images.forEach((file, index) => {
    lines.push(`  ${JSON.stringify(file)}: image${index},`);
  });
  lines.push('};', '');

  if (settings.font) {
    lines.push('export const font = localFont({', '  src: [');
    for (const file of settings.font.files) {
      lines.push(
        `    {path: ${JSON.stringify(`./${file}`)}, style: 'normal'},`
      );
    }
    lines.push(
      '  ],',
      `  weight: ${JSON.stringify(settings.font.weight)},`,
      "  display: 'swap',",
      "  variable: '--font-sans',",
      '});'
    );
  } else {
    lines.push("export const font = {variable: ''};");
  }

  return lines.join('\n') + '\n';
}

function main() {
  const given = process.argv[2];
  if (!given) {
    console.error(
      'Which content folder? Run: npm run content -- <folder>\n' +
        'The example that ships with the datahub is packages/content/example.'
    );
    return 1;
  }

  const folder = resolve(given);
  if (!existsSync(folder)) {
    console.error(`There is no folder at ${folder}.`);
    return 1;
  }

  const problems = checkContentFolder({folder, defaultTextsFolder});
  if (problems.length > 0) {
    console.error(
      `The content folder at ${folder} cannot be used. ` +
        `${
          problems.length === 1
            ? 'One thing is'
            : `${problems.length} things are`
        } wrong:\n`
    );
    for (const problem of problems) {
      console.error(`  ${problem}`);
    }
    console.error('\nThe folder in use has not been changed.');
    return 1;
  }

  rmSync(currentFolder, {recursive: true, force: true});
  cpSync(folder, currentFolder, {
    recursive: true,
    // Keep the copy to what the build reads.
    filter: source => !['.git', '.github'].includes(basename(source)),
  });
  // The application loads a page by its language; both folders have to be
  // there even when the customer has no pages of its own.
  for (const locale of locales) {
    mkdirSync(join(currentFolder, 'pages', locale), {recursive: true});
  }
  writeFileSync(join(currentFolder, 'assets.ts'), assetsModule(folder));
  // The settings as the application reads them: checked, and with every
  // setting the customer left out filled in.
  const settings = settingsSchema.parse(
    JSON.parse(readFileSync(join(folder, 'settings.json'), 'utf-8'))
  );
  writeFileSync(
    join(currentFolder, 'settings.json'),
    JSON.stringify(settings, null, 2) + '\n'
  );

  console.log(`The datahub now builds "${settings.siteName}", from ${folder}.`);
  return 0;
}

process.exitCode = main();
