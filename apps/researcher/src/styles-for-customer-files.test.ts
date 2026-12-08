/**
 * @jest-environment node
 */
import {afterEach, describe, expect, it} from '@jest/globals';
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import config, {filesWithStyleNames} from '@p-322/tailwind-config';

// A page writes its styling as short style names in its markup ("rotate-2").
// The datahub turns a style name into a style only when it finds the name in
// one of the files it reads for that. A customer's own pages and own versions
// of parts are such files too: without that, a customer's file asks for a
// shape or a colour and nothing happens.
//
// Each case writes a customer file that uses a style name found nowhere in
// the datahub, produces the styles the way the application's build does, and
// looks for that style in the result.

// A size nobody would write by accident. The name is put together here and
// not written out: this file is itself one the datahub reads style names
// from, and written out it would get its style whatever the customer's files
// hold.
const styleName = ['max-w', '[41.37rem]'].join('-');
const style = 'max-width: 41.37rem';

const folders: string[] = [];

function customerFolderWith(file: string, content: string) {
  const folder = mkdtempSync(join(tmpdir(), 'content-style-names-'));
  folders.push(folder);
  mkdirSync(join(folder, file, '..'), {recursive: true});
  writeFileSync(join(folder, file), content);
  return folder;
}

async function stylesFor(contentFolder: string) {
  const result = await postcss([
    tailwindcss({...config, content: filesWithStyleNames(contentFolder)}),
  ]).process('@tailwind utilities;', {from: undefined});

  return result.css;
}

afterEach(() => {
  for (const folder of folders.splice(0)) {
    rmSync(folder, {recursive: true, force: true});
  }
});

describe('a style name in a file of the customer', () => {
  it.each([
    [
      'a page',
      'pages/en/about.mdx',
      `<div className="${styleName}">About</div>\n`,
    ],
    [
      "the customer's own version of a part",
      'parts/home-page.tsx',
      `export default () => <main className="${styleName}" />;\n`,
    ],
    [
      "a file that the customer's own version of a part uses",
      'parts/own-files/card.tsx',
      `export const Card = () => <div className="${styleName}" />;\n`,
    ],
  ])('gets its style when it is in %s', async (_what, file, content) => {
    const folder = customerFolderWith(file, content);

    expect(await stylesFor(folder)).toContain(style);
  });

  it('gets no style when no file uses it', async () => {
    const folder = customerFolderWith('pages/en/about.mdx', 'About\n');

    expect(await stylesFor(folder)).not.toContain(style);
  });
});

describe('the files the application reads style names from', () => {
  // The build uses this list as it stands in the configuration; the cases
  // above pass it a folder of their own.
  it('are, in the build, those of the content folder in use', () => {
    expect(config.content).toEqual(filesWithStyleNames());
  });
});
