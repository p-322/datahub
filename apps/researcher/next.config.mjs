// @ts-check

import createNextIntlPlugin from 'next-intl/plugin';
import MDXPlugin from '@next/mdx';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));

// The datahub is built for one customer at a time, from that customer's
// content folder. Stop here, with what to do, rather than at the first import
// that cannot be found.
if (
  !fs.existsSync(
    path.join(here, '../../packages/content/current/settings.json')
  )
) {
  throw new Error(
    'No content folder is in use. Run: npm run content -- <folder>\n' +
      'The example that ships with the datahub is packages/content/example.'
  );
}

// The customer's own rules for the build, when its content folder holds any
// (build-rules.cjs). `npm run content` compiles the module that applies them.
const {withCustomerBuildRules} = (
  await import('../../packages/content/build/build-rules.js')
).default;

const withNextIntl = createNextIntlPlugin('./src/i18n.ts');
const withMDX = MDXPlugin();

/** @type {import('next').NextConfig} */
const nextConfig = {
  // @p-322/content: the content folder in use holds a TypeScript module
  // (current/assets.ts) and the customer's pages.
  transpilePackages: ['@p-322/ui', '@p-322/content'],
  // Self-contained server bundle for the container image (see /Dockerfile):
  // .next/standalone holds server.js plus only the node_modules actually
  // imported. outputFileTracingRoot points at the monorepo root so workspace
  // packages are traced too.
  output: 'standalone',
  // Where the build is written. A second build beside a running `next dev`
  // (which owns .next) sets NEXT_DIST_DIR so the two do not write over each
  // other.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  experimental: {
    mdxRs: true,
    outputFileTracingRoot: path.join(here, '../../'),
  },
  webpack: withCustomerBuildRules(
    path.join(here, '../../packages/content/current')
  ),
  // https://vercel.com/docs/image-optimization
  images: {
    remotePatterns: [{hostname: '**'}],
    // https://nextjs.org/docs/app/api-reference/components/image#minimumcachettl
    minimumCacheTTL: 31_536_000, // 1 year
    deviceSizes: [360, 640, 768, 1024, 1280, 1536],
    imageSizes: [80, 90, 120, 160, 270, 360],
    formats: ['image/avif', 'image/webp'],
  },
};

export default withNextIntl(withMDX(nextConfig));
