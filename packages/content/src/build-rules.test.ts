import {afterEach, describe, expect, it} from '@jest/globals';
import {cpSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildRulesFile, withCustomerBuildRules} from './build-rules';

// The application is built from the datahub's files and the customer's
// together, and the build can only take in a kind of file it has a rule for.
// Which kinds of file a customer uses in its own parts is the customer's
// business: its folder may hold its own rules for the build, and the datahub
// applies them without looking at what they are.
//
// The build hands its settings to `withCustomerBuildRules(folder)`; a rule
// is in force when it is in the settings that come back.

const exampleFolder = join(__dirname, '..', 'example');
const copies: string[] = [];

function copyOfExample() {
  const folder = mkdtempSync(join(tmpdir(), 'content-build-rules-'));
  cpSync(exampleFolder, folder, {recursive: true});
  copies.push(folder);
  return folder;
}

// The build's settings, as far as these cases need them.
const settingsOfTheBuild = () => ({
  module: {rules: [{test: /\.mdx$/, use: 'the-datahub-rule'}]},
});

afterEach(() => {
  for (const folder of copies.splice(0)) {
    rmSync(folder, {recursive: true, force: true});
  }
});

describe('a customer without rules of its own', () => {
  it('leaves the settings of the build as they are', () => {
    const settings = settingsOfTheBuild();

    expect(withCustomerBuildRules(exampleFolder)(settings)).toEqual(
      settingsOfTheBuild()
    );
  });
});

describe('a customer with rules of its own', () => {
  // A kind of file the datahub has never heard of.
  const rules = `
    module.exports = {
      webpack(config) {
        config.module.rules.push({test: /\\.made-up$/, type: 'asset/source'});
        return config;
      },
    };
  `;

  it('gets its rule into the settings of the build', () => {
    const folder = copyOfExample();
    writeFileSync(join(folder, buildRulesFile), rules);

    const settings = withCustomerBuildRules(folder)(settingsOfTheBuild());

    expect(settings.module.rules).toContainEqual({
      test: /\.made-up$/,
      type: 'asset/source',
    });
  });

  it("keeps the datahub's own rules", () => {
    const folder = copyOfExample();
    writeFileSync(join(folder, buildRulesFile), rules);

    const settings = withCustomerBuildRules(folder)(settingsOfTheBuild());

    expect(settings.module.rules).toContainEqual(
      settingsOfTheBuild().module.rules[0]
    );
  });

  // A file that holds no rules would otherwise be ignored without a word.
  it('is told when its file does not say how to change the build', () => {
    const folder = copyOfExample();
    writeFileSync(join(folder, buildRulesFile), 'module.exports = {};\n');

    expect(() => withCustomerBuildRules(folder)(settingsOfTheBuild())).toThrow(
      buildRulesFile
    );
  });
});
