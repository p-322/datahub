import {describe, expect, it} from '@jest/globals';
import {assetsModule} from './assets-module';
import {filesNamedIn, settingsSchema} from './settings-schema';

// `npm run content` writes a module that imports every image the settings
// name, because the application can only show an image it imports. An image
// left out of that module is a logo that does not appear.

const base = {
  siteName: 'Example Collections',
  siteUrl: 'https://datahub.example.org/',
  idPrefix: 'https://datahub.example.org/id/',
  nanopub: {
    vocabularyUrl: 'https://example.org/ns/nanopub#',
    agentUrl: 'https://datahub.example.org/nanopub-agent',
    agentName: 'Example Collections Bot',
    toolUrl: 'https://datahub.example.org/',
    toolName: 'Example Collections',
  },
};

const everything = settingsSchema.parse({
  ...base,
  logo: 'branding/logo.png',
  logoIcon: 'branding/icon.svg',
  favicon: 'branding/favicon.ico',
  footerImage: 'branding/footer.svg',
  home: {heroImage: 'branding/hero.jpg'},
  partners: [
    {
      name: 'A partner',
      url: 'https://example.org/',
      logo: 'branding/partner.png',
    },
  ],
  funding: {
    emblems: [{image: 'branding/funder.png', alt: 'A funder', width: 100}],
    paragraphs: [],
  },
  font: {
    files: ['theme/fonts/a.woff2', 'theme/fonts/b.woff2'],
    weight: '100 900',
  },
});

describe('assetsModule', () => {
  const fontFiles = new Set(everything.font?.files);
  const images = filesNamedIn(everything)
    .map(({file}) => file)
    .filter(file => !fontFiles.has(file));

  it('has an image for every setting that names one', () => {
    // The logo, the icon beside it, the icon in the browser tab, the drawing
    // in the footer, the photograph, a partner logo and an emblem.
    expect(images).toHaveLength(7);
  });

  it.each(images)('imports %s and offers it under that name', file => {
    const written = assetsModule(everything);

    expect(written).toContain(`from './${file}'`);
    expect(written).toContain(`"${file}":`);
  });

  it('declares the font from the files the settings name', () => {
    const written = assetsModule(everything);

    expect(written).toContain("from 'next/font/local'");
    expect(written).toContain('./theme/fonts/a.woff2');
    expect(written).toContain('./theme/fonts/b.woff2');
    expect(written).toContain('"100 900"');
  });

  it('declares no font and no images for a customer that names none', () => {
    const written = assetsModule(settingsSchema.parse(base));

    expect(written).not.toContain('next/font/local');
    expect(written).not.toMatch(/^import image/m);
    expect(written).toContain("export const font = {variable: ''};");
  });
});
