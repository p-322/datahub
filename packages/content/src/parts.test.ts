import {afterEach, describe, expect, it} from '@jest/globals';
import {cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkContentFolder} from './check-folder';
import {listParts, partsModule, replaceableParts} from './parts';

// The datahub has one design. Some parts of a page are replaceable: a
// customer's folder may hold its own version of one, as
// parts/<name of the part>.tsx, and the datahub then shows that version in
// place of its own. A customer that holds none gets the datahub's own design.
//
// Every case below runs for every replaceable part, so that a part added to
// the list later is held to the same rule without anyone adding a test.

const exampleFolder = join(__dirname, '..', 'example');
const copies: string[] = [];

function copyOfExample() {
  const folder = mkdtempSync(join(tmpdir(), 'content-parts-'));
  cpSync(exampleFolder, folder, {recursive: true});
  copies.push(folder);
  return folder;
}

function addFile(folder: string, file: string) {
  mkdirSync(join(folder, file, '..'), {recursive: true});
  writeFileSync(join(folder, file), 'export default function Own() {}\n');
}

afterEach(() => {
  for (const folder of copies.splice(0)) {
    rmSync(folder, {recursive: true, force: true});
  }
});

describe('the parts a customer may replace', () => {
  it('are at least one', () => {
    expect(replaceableParts.length).toBeGreaterThan(0);
  });
});

describe.each([...replaceableParts])('the replaceable part "%s"', part => {
  it('is not listed for a customer without its own version', () => {
    expect(listParts(exampleFolder)).not.toContain(part);
  });

  it('is listed for a customer with its own version', () => {
    const folder = copyOfExample();
    addFile(folder, `parts/${part}.tsx`);

    expect(listParts(folder)).toContain(part);
  });

  it('is accepted by the check of the folder', () => {
    const folder = copyOfExample();
    addFile(folder, `parts/${part}.tsx`);

    expect(checkContentFolder({folder})).toEqual([]);
  });

  // `npm run content` writes current/parts.ts from this. The application
  // asks that module for the customer's version and falls back to its own.
  it("is the customer's version in the module the application reads", () => {
    const written = partsModule([part]);

    expect(written).toContain(`from './parts/${part}'`);
    expect(written).not.toContain(`"${part}": undefined`);
  });

  it('is left empty in that module when the customer has none', () => {
    const written = partsModule([]);

    expect(written).not.toContain(`from './parts/${part}'`);
    expect(written).toContain(`"${part}": undefined`);
  });
});

describe('a file in parts/ that is not a replaceable part', () => {
  // A misspelt name would otherwise be ignored without a word, and the
  // customer would see the datahub's own design and not know why.
  it('is named, together with the parts that can be replaced', () => {
    const folder = copyOfExample();
    addFile(folder, 'parts/no-such-part.tsx');

    const problems = checkContentFolder({folder});

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('parts/no-such-part.tsx');
    for (const part of replaceableParts) {
      expect(problems[0]).toContain(part);
    }
  });

  // The customer's own versions may need files of their own; those live in
  // folders under parts/ and are the customer's business.
  it('is accepted when it sits in a folder under parts/', () => {
    const folder = copyOfExample();
    addFile(folder, 'parts/own-files/anything.tsx');

    expect(checkContentFolder({folder})).toEqual([]);
    expect(listParts(folder)).toEqual([]);
  });
});
