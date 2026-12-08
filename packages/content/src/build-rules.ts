import {existsSync} from 'node:fs';
import {join} from 'node:path';

// A customer's own rules for the build, at the top of its content folder.
//
// The application is built from the datahub's files and the customer's
// together, and the build can only take in a kind of file it has a rule for.
// Which kinds of file a customer uses in its own parts is the customer's
// business, so its folder may hold rules of its own:
//
//   module.exports = {
//     webpack(config) {
//       config.module.rules.push({test: /\.yaml$/, type: 'asset/source'});
//       return config;
//     },
//   };
//
// The datahub applies them and does not look at what they are.
export const buildRulesFile = 'build-rules.cjs';

// For the build's settings (next.config.mjs, `webpack`): takes the settings
// of the build and returns them with the customer's rules applied. A
// customer without rules gets them back as they are.
export function withCustomerBuildRules(folder: string) {
  const file = join(folder, buildRulesFile);

  return <Settings>(settings: Settings): Settings => {
    if (!existsSync(file)) {
      return settings;
    }

    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const rules = require(file);
    if (typeof rules?.webpack !== 'function') {
      throw new Error(
        `${buildRulesFile} in the content folder does not say how to change ` +
          'the build: it has to export a function named "webpack" that ' +
          'takes the settings of the build and returns them.'
      );
    }

    return rules.webpack(settings) ?? settings;
  };
}
