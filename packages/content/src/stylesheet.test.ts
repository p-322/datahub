import {afterEach, describe, expect, it} from '@jest/globals';
import {cpSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {customerStylesheet, stylesheetFile} from './stylesheet';

// A customer's folder may hold a stylesheet. The application loads it after
// its own, so the customer's rules win. `npm run content` always writes a
// stylesheet into the folder in use, empty for a customer without one, so
// that the application can load it whoever it is built for.

const exampleFolder = join(__dirname, '..', 'example');
const copies: string[] = [];

function copyOfExample() {
  const folder = mkdtempSync(join(tmpdir(), 'content-styles-'));
  cpSync(exampleFolder, folder, {recursive: true});
  copies.push(folder);
  return folder;
}

afterEach(() => {
  for (const folder of copies.splice(0)) {
    rmSync(folder, {recursive: true, force: true});
  }
});

describe('customerStylesheet', () => {
  it('is empty for a customer without a stylesheet', () => {
    expect(customerStylesheet(exampleFolder)).toBe('');
  });

  it("is the customer's stylesheet, unchanged, when it has one", () => {
    const folder = copyOfExample();
    const rules = 'h1 {\n  text-transform: none;\n}\n';
    writeFileSync(join(folder, stylesheetFile), rules);

    expect(customerStylesheet(folder)).toBe(rules);
  });
});
