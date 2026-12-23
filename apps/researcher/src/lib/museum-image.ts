import {createHash} from 'node:crypto';

// An object's image is on a museum's own server, which can be slow or down.
// A separate worker, cdn-worker, keeps a copy of each. An image comes from
// our copies, and from the museum only when there is no copy of it.

export type ImageSetting = {
  /** The folder with our own copies; undefined when there are none. */
  storeUrl?: string;
  /** The museums' image servers. No other address is asked for. */
  hosts: string[];
  museumTimeoutInMilliseconds: number;
};

/** How long a visitor waits for a museum before the image counts as failed. */
export const museumTimeoutInMilliseconds = 10_000;

// Our storage answered within 1.1 seconds, 20 times out of 20 (2026-12-23).
const storeTimeoutInMilliseconds = 3000;

// The worker looks for a replaced image every week or month.
const sevenDays = 'public, max-age=604800';

const maximumRedirects = 3;

/**
 * The place of our copy inside the folder. The worker works out the same place
 * in its own code (cdn-worker, src/lib/address.ts).
 */
export function placeOf(address: string): string {
  const hash = createHash('sha256').update(address).digest('hex');
  return `${new URL(address).hostname}/${hash}`;
}

function isAt(address: string, hosts: string[]): boolean {
  try {
    const {protocol, username, password, hostname} = new URL(address);
    return (
      (protocol === 'https:' || protocol === 'http:') &&
      username === '' &&
      password === '' &&
      hosts.includes(hostname)
    );
  } catch {
    return false;
  }
}

/** Follows a redirect only to a named host. */
async function ask(address: string, timeout: number, hosts: string[]) {
  const signal = AbortSignal.timeout(timeout);
  let current = address;
  for (let i = 0; i <= maximumRedirects; i++) {
    const response = await fetch(current, {
      signal,
      redirect: 'manual',
      // Next.js would keep the answer on disk.
      cache: 'no-store',
    });
    const location = response.headers.get('location');
    if (response.status < 300 || response.status > 399 || !location) {
      return response;
    }
    await response.body?.cancel();
    current = new URL(location, current).href;
    if (!isAt(current, hosts)) {
      throw new Error(`sent on to ${current}`);
    }
  }
  throw new Error('sent on too often');
}

type Answer = {image: Response} | {failure: string | number};

async function imageFrom(
  address: string,
  timeout: number,
  hosts: string[]
): Promise<Answer> {
  try {
    const response = await ask(address, timeout, hosts);
    const type = response.headers.get('content-type') ?? '';
    if (response.status !== 200 || !type.startsWith('image/')) {
      await response.body?.cancel();
      return {
        failure: response.status === 200 ? `sent ${type}` : response.status,
      };
    }
    // Read whole, so that an image that breaks off counts as failed.
    const body = await response.arrayBuffer();
    return {
      image: new Response(body, {
        headers: {
          'Content-Type': type,
          'Cache-Control': sevenDays,
          // The address is on this site: nothing in the file may run as ours.
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox",
        },
      }),
    };
  } catch (error) {
    return {failure: error instanceof Error ? error.message : String(error)};
  }
}

function noImage(status: number): Response {
  return new Response('No image', {
    status,
    headers: {'Cache-Control': 'no-store'},
  });
}

/** The image at a museum's address: our own copy, or else the museum's. */
export async function fetchMuseumImage(
  address: string,
  {storeUrl, hosts, museumTimeoutInMilliseconds: museumTimeout}: ImageSetting
): Promise<Response> {
  if (!isAt(address, hosts)) {
    return noImage(400);
  }

  if (storeUrl) {
    const copy = `${storeUrl.replace(/\/+$/, '')}/${placeOf(address)}`;
    const answer = await imageFrom(copy, storeTimeoutInMilliseconds, []);
    if ('image' in answer) {
      return answer.image;
    }
    if (answer.failure !== 404) {
      console.error(`our copy failed for ${address}`, answer.failure);
    }
  }

  const answer = await imageFrom(address, museumTimeout, hosts);
  if ('image' in answer) {
    return answer.image;
  }
  // The wording Next.js used when it asked the museum itself, so that the log
  // can be searched across the change.
  console.error(
    `upstream image response failed for ${address}`,
    answer.failure
  );
  return noImage(502);
}
