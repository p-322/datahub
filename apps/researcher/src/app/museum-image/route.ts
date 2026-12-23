import {env} from 'node:process';
import {
  fetchMuseumImage,
  museumTimeoutInMilliseconds,
} from '@/lib/museum-image';

// A museum's image, at /museum-image?src=<its address at the museum>. The
// pages show it through Next.js's resizing (/_next/image), the zoom view as it
// is. See docs/museum-images.md.
export const dynamic = 'force-dynamic';

export function GET(request: Request): Promise<Response> {
  const hosts = (env.IMAGE_HOSTS ?? '')
    .split(',')
    .map(host => host.trim())
    .filter(host => host !== '');
  if (hosts.length === 0) {
    console.error('IMAGE_HOSTS is not set, so no museum image is shown');
  }

  return fetchMuseumImage(new URL(request.url).searchParams.get('src') ?? '', {
    storeUrl: env.IMAGE_STORE_URL || undefined,
    hosts,
    museumTimeoutInMilliseconds,
  });
}
