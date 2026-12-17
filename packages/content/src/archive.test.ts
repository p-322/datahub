import {afterEach, describe, expect, it} from '@jest/globals';
import {cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {
  archiveModule,
  archiveModuleFile,
  archivePageFile,
  customerArchivePage,
} from './archive';

// A customer may keep an archive page: archive/index.html in its content
// folder. The datahub serves it, unchanged, for every address that starts
// with /ark: (spec of 2026-12-17: the v1 knowledge graph as an archive page).
// Nothing links to it. `npm run content` writes the page into a module the
// application imports, because the application can only serve a file it
// imports; a customer without the page gets a module that says so.

const exampleFolder = join(__dirname, '..', 'example');
const copies: string[] = [];

function copyOfExample() {
  const folder = mkdtempSync(join(tmpdir(), 'content-archive-'));
  cpSync(exampleFolder, folder, {recursive: true});
  copies.push(folder);
  return folder;
}

afterEach(() => {
  for (const folder of copies.splice(0)) {
    rmSync(folder, {recursive: true, force: true});
  }
});

// The value the module exports, read back from the module's text.
function exportedPage(moduleText: string) {
  const match = moduleText.match(
    /^export const archivePage: string \| null = (.*);$/m
  );
  if (!match) {
    throw new Error('No archivePage export in:\n' + moduleText);
  }
  return JSON.parse(match[1]) as string | null;
}

describe('the archive page of a customer', () => {
  it('lives at archive/index.html in the content folder', () => {
    expect(archivePageFile).toBe('archive/index.html');
  });

  it('is written to the module archive.ts in the folder in use', () => {
    expect(archiveModuleFile).toBe('archive.ts');
  });

  it('is absent for a customer without one (the example folder)', () => {
    expect(customerArchivePage(exampleFolder)).toBeNull();
  });

  it('is read whole for a customer with one', () => {
    const folder = copyOfExample();
    const page = '<!doctype html>\n<title>Archief</title>\n<p>“ü” & </p>\n';
    mkdirSync(join(folder, 'archive'));
    writeFileSync(join(folder, archivePageFile), page);

    expect(customerArchivePage(folder)).toBe(page);
  });
});

describe('the module `npm run content` writes', () => {
  it('exports null for a customer without an archive page', () => {
    expect(exportedPage(archiveModule(null))).toBeNull();
  });

  it('exports the page unchanged, quotes, backslashes and line ends included', () => {
    const page =
      '<!doctype html>\n<script>const s = "a\\"b\\\\c";\n`x${1}`</script>\n';

    expect(exportedPage(archiveModule(page))).toBe(page);
  });

  it('says it is written by `npm run content`', () => {
    expect(archiveModule(null)).toMatch(/^\/\/ Written by `npm run content`/);
  });
});
