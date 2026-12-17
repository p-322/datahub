import {archivePage} from '@p-322/content/current/archive';

// The customer's archive page, for every /ark: address (the language step
// sends them here). Kept out of search engines; "not found" for a customer
// without one.
export async function GET() {
  if (archivePage === null) {
    return new Response('Not found', {status: 404});
  }
  return new Response(archivePage, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Robots-Tag': 'noindex',
    },
  });
}
