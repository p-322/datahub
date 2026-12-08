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

const check = (folder: string) => checkContentFolder({folder});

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
  const missing = 'branding/no-such-file.png';

  // Every setting that names a file. A file that is not there is named,
  // whichever setting points at it.
  const settingsThatNameAFile: [
    string,
    (settings: Record<string, unknown>) => void,
  ][] = [
    [
      'the photograph on the home page',
      settings => {
        settings.home = {heroImage: missing};
      },
    ],
    [
      'the logo',
      settings => {
        settings.logo = missing;
      },
    ],
    [
      'the icon in the browser tab',
      settings => {
        settings.favicon = missing;
      },
    ],
    [
      'the icon beside the logo',
      settings => {
        settings.logoIcon = missing;
      },
    ],
    [
      'the drawing in the footer',
      settings => {
        settings.footerImage = missing;
      },
    ],
    [
      'a partner logo',
      settings => {
        settings.partners = [
          {name: 'A partner', url: 'https://example.org/', logo: missing},
        ];
      },
    ],
    [
      "a funder's emblem",
      settings => {
        settings.funding = {
          emblems: [{image: missing, alt: '', width: 100}],
          paragraphs: [],
        };
      },
    ],
    [
      'a font file',
      settings => {
        settings.font = {files: [missing], weight: '400'};
      },
    ],
  ];

  it.each(settingsThatNameAFile)(
    'is named when %s does not exist',
    (_what, change) => {
      const folder = copyOfExample();
      changeSettings(folder, change);

      const problems = check(folder);

      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain(missing);
    }
  );
});

// The buttons in the header and the footer that are the customer's own. Each
// points at a page from the customer's pages/ folder or at an address
// elsewhere, and sits with the main buttons or under "more".
describe('the menu', () => {
  const label = {en: 'Roadmap', nl: 'Routekaart'};

  it('takes a page of the customer and an address elsewhere', () => {
    const folder = copyOfExample();
    changeSettings(folder, settings => {
      settings.menu = [
        {label, page: 'about', position: 'more'},
        {label, url: 'https://example.org/', position: 'main'},
      ];
    });

    expect(check(folder)).toEqual([]);
  });

  it('names a page that the folder does not have', () => {
    const folder = copyOfExample();
    changeSettings(folder, settings => {
      settings.menu = [{label, page: 'no-such-page', position: 'more'}];
    });

    const problems = check(folder);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('no-such-page');
    expect(problems[0]).toContain('menu');
  });

  it.each([
    [
      'both a page and an address',
      {page: 'about', url: 'https://example.org/'},
    ],
    ['neither a page nor an address', {}],
  ])('names a link that has %s', (_what, target) => {
    const folder = copyOfExample();
    changeSettings(folder, settings => {
      settings.menu = [{label, position: 'more', ...target}];
    });

    const problems = check(folder);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('menu');
  });

  it.each(['en', 'nl'])('names a link without a label in %s', locale => {
    const folder = copyOfExample();
    const incomplete: Record<string, string> = {...label};
    delete incomplete[locale];
    changeSettings(folder, settings => {
      settings.menu = [{label: incomplete, page: 'about', position: 'more'}];
    });

    const problems = check(folder);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(`label.${locale}`);
  });

  it('names an address that is not an address', () => {
    const folder = copyOfExample();
    changeSettings(folder, settings => {
      settings.menu = [{label, url: 'roadmap', position: 'more'}];
    });

    const problems = check(folder);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('menu.0.url');
  });
});

describe('a page', () => {
  // A page shown in one language only would give the other language's
  // readers an empty page.
  it('is named when it exists in one language only', () => {
    const folder = copyOfExample();
    changeSettings(folder, settings => {
      settings.menu = [];
    });
    rmSync(join(folder, 'pages/nl/about.mdx'));

    const problems = check(folder);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('pages/nl/about.mdx');
  });
});

describe('a text file', () => {
  // A customer may word a text for something the datahub does not have, or
  // does not have yet. That is reported (texts-report.ts), and it does not
  // stop the build.
  it('may hold a text the datahub does not have', () => {
    const folder = copyOfExample();
    writeFileSync(
      join(folder, 'texts/en.json'),
      JSON.stringify({NoSuchSection: {noSuchText: 'Hello'}})
    );

    expect(check(folder)).toEqual([]);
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
