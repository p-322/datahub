import {afterEach, describe, expect, it} from '@jest/globals';
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {
  checkContentFolder,
  requiredFiles,
  requiredSettings,
} from './check-folder';
import {requiredColours, settingsSchema} from './settings-schema';

// A content folder holds everything that belongs to one customer: its
// settings, colours, texts and pages. The datahub is built against one such
// folder. `checkContentFolder` reads a folder before the build starts and
// returns one sentence per thing that is wrong with it; an empty list means
// the build may go ahead.
//
// The folder under test is the example the datahub ships, because that is the
// folder CI builds the application from. Each case below copies it, breaks
// one thing, and expects that thing to be named.

const exampleFolder = join(__dirname, '..', 'example');

// The datahub's own wording of every interface text. A customer's text files
// may only reword texts that exist here.
const defaultTextsFolder = join(
  __dirname,
  '..',
  '..',
  '..',
  'apps',
  'researcher',
  'src',
  'messages'
);

const copies: string[] = [];

function copyOfExample() {
  const folder = mkdtempSync(join(tmpdir(), 'content-folder-'));
  cpSync(exampleFolder, folder, {recursive: true});
  copies.push(folder);
  return folder;
}

function changeSettings(
  folder: string,
  change: (settings: Record<string, unknown>) => void
) {
  const file = join(folder, 'settings.json');
  const settings = JSON.parse(readFileSync(file, 'utf-8'));
  change(settings);
  writeFileSync(file, JSON.stringify(settings, null, 2));
}

const check = (folder: string) =>
  checkContentFolder({folder, defaultTextsFolder});

afterEach(() => {
  for (const folder of copies.splice(0)) {
    rmSync(folder, {recursive: true, force: true});
  }
});

describe('the example folder the datahub ships', () => {
  it('has nothing wrong with it', () => {
    expect(check(exampleFolder)).toEqual([]);
  });

  // Every package's tests read the example's settings.json as it is, without
  // the step that fills in what a customer left out. So the example leaves
  // nothing out.
  it('spells out every setting', () => {
    const settings = JSON.parse(
      readFileSync(join(exampleFolder, 'settings.json'), 'utf-8')
    );

    expect(settingsSchema.parse(settings)).toEqual(settings);
  });
});

describe('the files every content folder must hold', () => {
  // Adding a file to this list breaks every customer folder that exists, so
  // a change here is a change of the datahub's first version number.
  it('are these four', () => {
    expect([...requiredFiles].sort()).toEqual([
      'settings.json',
      'texts/en.json',
      'texts/nl.json',
      'theme/theme.json',
    ]);
  });

  it.each([...requiredFiles])('names %s when it is missing', file => {
    const folder = copyOfExample();
    rmSync(join(folder, file));

    const problems = check(folder);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(file);
  });

  it('names every missing file, not only the first', () => {
    const folder = copyOfExample();
    rmSync(join(folder, 'texts/en.json'));
    rmSync(join(folder, 'theme/theme.json'));

    const problems = check(folder).join('\n');

    expect(problems).toContain('texts/en.json');
    expect(problems).toContain('theme/theme.json');
  });
});

describe('the settings every content folder must give', () => {
  // The site's name and address, the start of the identifiers it gives to
  // people and communities, and how its nanopublications are signed.
  it('are these four', () => {
    expect([...requiredSettings].sort()).toEqual([
      'idPrefix',
      'nanopub',
      'siteName',
      'siteUrl',
    ]);
  });

  it.each([...requiredSettings])('names %s when it is missing', setting => {
    const folder = copyOfExample();
    changeSettings(folder, settings => {
      delete settings[setting];
    });

    const problems = check(folder);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(setting);
    expect(problems[0]).toContain('settings.json');
  });

  it.each(['vocabularyUrl', 'agentUrl', 'agentName', 'toolUrl', 'toolName'])(
    'names nanopub.%s when it is missing',
    value => {
      const folder = copyOfExample();
      changeSettings(folder, settings => {
        delete (settings.nanopub as Record<string, unknown>)[value];
      });

      const problems = check(folder);

      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain(`nanopub.${value}`);
      expect(problems[0]).toContain('settings.json');
    }
  );

  it('names the site address when it is not an address', () => {
    const folder = copyOfExample();
    changeSettings(folder, settings => {
      settings.siteUrl = 'datahub example';
    });

    const problems = check(folder);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('siteUrl');
  });
});

describe('the colours every theme must give', () => {
  // The names the datahub's own pages use. Without one of them, the parts of
  // a page that use it have no colour.
  it.each([...requiredColours])('names %s when it is missing', colour => {
    const folder = copyOfExample();
    const file = join(folder, 'theme/theme.json');
    const theme = JSON.parse(readFileSync(file, 'utf-8'));
    delete theme.colors[colour];
    writeFileSync(file, JSON.stringify(theme, null, 2));

    const problems = check(folder);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(`colors.${colour}`);
    expect(problems[0]).toContain('theme/theme.json');
  });
});

describe('a file the settings point at', () => {
  it('is named when a partner logo does not exist', () => {
    const folder = copyOfExample();
    changeSettings(folder, settings => {
      settings.partners = [
        {
          name: 'A partner',
          url: 'https://example.org/',
          logo: 'branding/no-such-logo.png',
        },
      ];
    });

    const problems = check(folder);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('branding/no-such-logo.png');
  });

  it('is named when a page in the menu has no file in one language', () => {
    const folder = copyOfExample();
    changeSettings(folder, settings => {
      settings.menu = ['about'];
    });
    rmSync(join(folder, 'pages/nl/about.mdx'));

    const problems = check(folder);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('pages/nl/about.mdx');
  });
});

describe('a text file', () => {
  it('is named, with the text, when it rewords a text the datahub does not have', () => {
    const folder = copyOfExample();
    writeFileSync(
      join(folder, 'texts/en.json'),
      JSON.stringify({NoSuchSection: {noSuchText: 'Hello'}})
    );

    const problems = check(folder);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('texts/en.json');
    expect(problems[0]).toContain('NoSuchSection.noSuchText');
  });

  it('is named when it cannot be read as JSON', () => {
    const folder = copyOfExample();
    writeFileSync(
      join(folder, 'texts/nl.json'),
      '{"Home": {"title": "Hallo",}'
    );

    const problems = check(folder);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('texts/nl.json');
  });
});
