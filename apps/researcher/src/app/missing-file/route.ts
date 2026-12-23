// The answer for a file that does not exist (next.config.mjs sends those
// here): browsers, search engines and bots ask for many. Never kept by a
// browser or by Cloudflare: the next release may bring the file.
export const dynamic = 'force-dynamic';

export function GET() {
  return new Response('Not found', {
    status: 404,
    headers: {'Cache-Control': 'no-store'},
  });
}

// Bots also send forms to such addresses.
export const POST = GET;
