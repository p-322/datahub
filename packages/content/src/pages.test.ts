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
import {listPages} from './pages';

// The pages a customer has: the names with a file in every language. The
// application asks this list whether a page exists, so that an address for a
// page the customer does not have answers "not found", and so that the home
// page shows the customer's own block only when there is one.

const exampleFolder = join(__dirname, '..', 'example');
const copies: string[] = [];

function copyOfExample() {
  const folder = mkdtempSync(join(tmpdir(), 'content-pages-'));
  cpSync(exampleFolder, folder, {recursive: true});
  copies.push(folder);
  return folder;
}

afterEach(() => {
  for (const folder of copies.splice(0)) {
    rmSync(folder, {recursive: true, force: true});
  }
});

describe('listPages', () => {
  it('lists a page that has a file in every language', () => {
    expect(listPages(exampleFolder)).toContain('about');
  });

  it('lists a page the customer adds, under the name of its file', () => {
    const folder = copyOfExample();
    writeFileSync(join(folder, 'pages/en/home.mdx'), '# Welcome\n');
    writeFileSync(join(folder, 'pages/nl/home.mdx'), '# Welkom\n');

    expect(listPages(folder)).toContain('home');
  });

  it('does not list a page that one language lacks', () => {
    const folder = copyOfExample();
    rmSync(join(folder, 'pages/nl/about.mdx'));

    expect(listPages(folder)).not.toContain('about');
  });

  it('lists nothing for a customer without pages', () => {
    const folder = copyOfExample();
    rmSync(join(folder, 'pages'), {recursive: true});

    expect(listPages(folder)).toEqual([]);
  });
});

// The tests of every package read the example's settings.json as it is. The
// application reads the list of pages from the settings, so the example has
// to state the pages it really has.
describe('the example folder', () => {
  it('states in its settings the pages it has', () => {
    const settings = JSON.parse(
      readFileSync(join(exampleFolder, 'settings.json'), 'utf-8')
    );

    expect(settings.pages).toEqual(listPages(exampleFolder));
  });
});
