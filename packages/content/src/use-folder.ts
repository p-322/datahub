import {placesFile, placesFileContent} from './places';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import {basename, join, resolve} from 'node:path';
import {archiveModule, archiveModuleFile, customerArchivePage} from './archive';
import {assetsModule} from './assets-module';
import {checkContentFolder} from './check-folder';
import type {Texts} from './merge-texts';
import {listPages, locales} from './pages';
import {listParts, partsModule} from './parts';
import {settingsSchema} from './settings-schema';
import {customerStylesheet, stylesheetFile} from './stylesheet';
import {compareTexts, describeTexts} from './texts-report';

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

  const problems = checkContentFolder({folder});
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
  // The settings as the application reads them: checked, with every setting
  // the customer left out filled in, and with the pages the customer has.
  const settings = settingsSchema.parse(
    JSON.parse(readFileSync(join(folder, 'settings.json'), 'utf-8'))
  );
  settings.pages = listPages(folder);
  writeFileSync(
    join(currentFolder, 'settings.json'),
    JSON.stringify(settings, null, 2) + '\n'
  );
  writeFileSync(join(currentFolder, 'assets.ts'), assetsModule(settings));
  // The customer's own versions of replaceable parts, and its own stylesheet.
  // Both files are written for every customer, empty for one that has none.
  writeFileSync(
    join(currentFolder, 'parts.ts'),
    partsModule(listParts(folder))
  );
  writeFileSync(
    join(currentFolder, stylesheetFile),
    customerStylesheet(folder)
  );
  // The points of the places of creation; empty for a site without a map.
  writeFileSync(join(currentFolder, placesFile), placesFileContent(folder));
  // The customer's archive page, served for every /ark: address; null for a
  // customer without one.
  writeFileSync(
    join(currentFolder, archiveModuleFile),
    archiveModule(customerArchivePage(folder))
  );

  console.log(`The datahub now builds "${settings.siteName}", from ${folder}.`);

  // For whoever writes the customer's texts: what they wrote that is not
  // shown, and what is shown that they did not write.
  const readTexts = (file: string): Texts =>
    JSON.parse(readFileSync(file, 'utf-8'));
  for (const locale of locales) {
    const lines = describeTexts(
      locale,
      compareTexts(
        readTexts(join(defaultTextsFolder, locale, 'messages.json')),
        readTexts(join(folder, 'texts', `${locale}.json`))
      ),
      {completeTexts: settings.completeTexts}
    );
    if (lines.length > 0) {
      console.log('\n' + lines.join('\n'));
    }
  }
  return 0;
}

process.exitCode = main();
