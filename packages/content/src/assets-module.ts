import {filesNamedIn, type Settings} from './settings-schema';

// The images and the font of a customer, as a module the application imports
// (`current/assets.ts`, written by `npm run content`). Written out in full
// because Next.js reads an image's size, and a font's files, from imports it
// can see when it compiles. An image the settings name and this module
// leaves out is an image that does not appear.
export function assetsModule(settings: Settings) {
  const fontFiles = new Set(settings.font?.files ?? []);
  const images = [
    ...new Set(
      filesNamedIn(settings)
        .map(({file}) => file)
        .filter(file => !fontFiles.has(file))
    ),
  ];

  const lines = [
    '// Written by `npm run content`. Do not edit: the next run replaces it.',
    "import type {StaticImageData} from 'next/image';",
  ];
  if (settings.font) {
    lines.push("import localFont from 'next/font/local';");
  }
  images.forEach((file, index) => {
    lines.push(`import image${index} from './${file}';`);
  });
  lines.push('', 'export const images: Record<string, StaticImageData> = {');
  images.forEach((file, index) => {
    lines.push(`  ${JSON.stringify(file)}: image${index},`);
  });
  lines.push('};', '');

  if (settings.font) {
    lines.push('export const font = localFont({', '  src: [');
    for (const file of settings.font.files) {
      lines.push(
        `    {path: ${JSON.stringify(`./${file}`)}, style: 'normal'},`
      );
    }
    lines.push(
      '  ],',
      `  weight: ${JSON.stringify(settings.font.weight)},`,
      "  display: 'swap',",
      "  variable: '--font-sans',",
      '});'
    );
  } else {
    lines.push("export const font = {variable: ''};");
  }

  return lines.join('\n') + '\n';
}
