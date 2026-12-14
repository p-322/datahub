const nextJest = require('next/jest');

const createJestConfig = nextJest();

/** @type {import('jest').Config} */
const customJestConfig = {
  testTimeout: 60000,
  testMatch: ['**/*.test.ts(x)?'],
  modulePathIgnorePatterns: ['<rootDir>/e2e/'],
  collectCoverage: true,
  setupFiles: ['<rootDir>/jest.setup.cjs'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    // The tests run against the example content folder, whichever customer's
    // folder is in use.
    'current/settings\\.json$':
      '<rootDir>/../../packages/content/example/settings.json',
    // d3-geo and d3-array, for the map of the results' overview, ship as
    // .mjs modules, which the tests do not transform; their UMD builds are
    // the same code as plain scripts.
    '^d3-geo$': '<rootDir>/../../node_modules/d3-geo/dist/d3-geo.js',
    '^d3-array$': '<rootDir>/../../node_modules/d3-array/dist/d3-array.js',
  },
  /**
   * Don't try to transform the package `next-intl`, or else you will get the error:
   * "SyntaxError: Cannot use import statement outside a module"
   *
   * `next-intl` uses ECMAScript Modules (ESM) and Jest provides some experimental support for it
   * but "node_modules" are not transpiled by next/jest yet.
   *
   * @link https://github.com/vercel/next.js/issues/36077#issuecomment-1096698456
   * @link https://jestjs.io/docs/ecmascript-modules
   */
  transformIgnorePatterns: ['node_modules/(?!(next-intl)/)'],
};

module.exports = createJestConfig(customJestConfig);
