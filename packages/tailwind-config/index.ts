import type {Config} from 'tailwindcss';
import formsPlugin from '@tailwindcss/forms';
import typographyPlugin from '@tailwindcss/typography';
import aspectRatioPlugin from '@tailwindcss/aspect-ratio';
// The colours, font names and shadows of the customer the datahub is built
// for: theme/theme.json in the content folder in use (npm run content).
//
// The names are semantic, not a customer's, so that every page works with
// any customer's theme:
//
//   ink     neutrals: page background, text, headings, dark bars
//   accent  the customer's own colour: primary actions, links, rules,
//           selected facets
import theme from '@p-322/content/current/theme/theme.json';

export const {colors, fontFamily, boxShadow, backgroundImage} = theme;

const {ink, accent} = colors;

// The files a style name ("rotate-2") is looked for in; a name found in none
// of them gets no style. The customer's own pages and own versions of parts
// are among them. Paths are read from the application's folder.
export function filesWithStyleNames(
  contentFolder = '../../packages/content/current'
) {
  return [
    'src/**/*.{js,ts,jsx,tsx}',
    '../../packages/ui/**/*.{js,ts,jsx,tsx}',
    `${contentFolder}/pages/**/*.mdx`,
    `${contentFolder}/parts/**/*.{ts,tsx}`,
  ];
}

export default {
  content: filesWithStyleNames(),
  theme: {
    extend: {
      colors,
      fontFamily,
      boxShadow,
      backgroundImage,
      letterSpacing: {
        heading: '0.08em',
        label: '0.12em',
        kicker: '0.24em',
      },
      typography: () => ({
        DEFAULT: {
          css: {
            color: ink[700],
            '--tw-prose-headings': ink[800],
            '--tw-prose-links': accent[600],
            '--tw-prose-bold': ink[800],
            '--tw-prose-quotes': ink[600],
            '--tw-prose-quote-borders': accent[200],
            '--tw-prose-hr': ink[300],
            '--tw-prose-th-borders': ink[300],
            '--tw-prose-td-borders': ink[300],
          },
        },
      }),
    },
  },
  plugins: [formsPlugin, typographyPlugin, aspectRatioPlugin],
} satisfies Config;
