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
  // A file that does not exist is "not found", and no page is started for it.
  // Next.js looks for a file before it comes here, so an address with a dot
  // that gets this far is no file. The datahub writes a dot inside an
  // object's or a person's address as %252E, which is no dot here.
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [{source: '/:path(.*\\..*)', destination: '/missing-file'}],
      fallback: [],
    };
  },
  webpack: withCustomerBuildRules(
    path.join(here, '../../packages/content/current')
  ),
  // https://vercel.com/docs/image-optimization
  images: {
    // The resizing takes images of this site, a museum's image among them
    // (/museum-image), and the pictures of communities at Clerk, where people
    // sign in. Without this limit anyone can have the datahub fetch and resize
    // any image on the internet.
    remotePatterns: [{protocol: 'https', hostname: 'img.clerk.com'}],
    // How long an image is kept, here and by the visitor's browser, before it is
    // asked for again: a museum may replace an image, so a week. The route for
    // museum images says the same.
    // https://nextjs.org/docs/app/api-reference/components/image#minimumcachettl
    minimumCacheTTL: 604_800, // 7 days
    deviceSizes: [360, 640, 768, 1024, 1280, 1536],
    imageSizes: [80, 90, 120, 160, 270, 360],
    formats: ['image/avif', 'image/webp'],
  },
};

export default withNextIntl(withMDX(nextConfig));
