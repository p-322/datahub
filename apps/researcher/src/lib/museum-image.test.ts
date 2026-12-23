/**
 * @jest-environment node
 */
import {afterEach, beforeEach, describe, expect, it} from '@jest/globals';
import {createServer, Server} from 'node:http';
import {AddressInfo} from 'node:net';
import {
  fetchMuseumImage,
  museumTimeoutInMilliseconds,
  placeOf,
} from './museum-image';
import {museumImageUrl} from './museum-image-url';

// An object's image is on a museum's own server, which can be slow or down.
// A separate worker (cdn-worker) keeps a copy of each; the datahub looks
// there first and asks the museum only for what is not there.

describe('the place of our copy', () => {
  // The worker cdn-worker works out the same place in its own code, and has the
  // same examples in its test (src/lib/address.test.ts). If the two ever
  // differ, no copy is found and every image comes from the museum again.
  it.each([
    [
      'https://collectie.wereldculturen.nl/cc/imageproxy.ashx?server=localhost&port=17581&filename=images//Images/TM//TM-0-1.jpg',
      'collectie.wereldculturen.nl/3ce264e1311ac22ce3f0356f06d8eb6e75f262a9372cf7ca9f9f126d11b95e65',
    ],
    [
      'http://www.museumbronbeek.nl/imageproxy.aspx?server=localhost&port=15413&maxwidth=800&maxheight=800&cache=yes&filename=images/nf%20840-46-4.jpg',
      'www.museumbronbeek.nl/239251238eb296395c012aebacd9fdac0c2a21bd860279aff4717aeaa3b201d0',
    ],
    [
      'https://iiif.micr.io/XMeew/full/max/0/default.jpg',
      'iiif.micr.io/881a2450041bcad3b3b904c84dc489a709114e7188c3142bde3f3c4e07b53104',
    ],
  ])('of %s', (address, key) => {
    expect(placeOf(address)).toBe(key);
  });
});

describe('the address on this site', () => {
  it('gives back the museum address exactly as it is in the index', () => {
    const address =
      'http://museum.nl/proxy?a=1&filename=images//nf%20840 é+\\5.jpg';
    const url = new URL(museumImageUrl(address), 'https://datahub.example');

    expect(url.origin).toBe('https://datahub.example');
    expect(url.pathname).toBe('/museum-image');
    expect(url.searchParams.get('src')).toBe(address);
  });
});

type Answer = {
  status: number;
  type?: string;
  body?: string;
  location?: string;
};

async function serve(answer: (path: string) => Answer | 'hangs') {
  const asked: string[] = [];
  const server: Server = createServer((request, response) => {
    asked.push(request.url ?? '');
    const given = answer(request.url ?? '');
    if (given === 'hangs') return;
    const {status, type, body, location} = given;
    response.writeHead(status, {
      ...(type && {'content-type': type}),
      ...(location && {location}),
    });
    response.end(body);
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const {port} = server.address() as AddressInfo;
  return {
    asked,
    port,
    stop: () => {
      server.closeAllConnections();
      return new Promise(resolve => server.close(resolve));
    },
  };
}

type Running = Awaited<ReturnType<typeof serve>>;

describe('showing an image', () => {
  const photo: Answer = {status: 200, type: 'image/jpeg', body: 'the museum'};
  let atMuseum: Answer | 'hangs';
  let inStore: Answer | 'hangs';
  let museum: Running;
  let store: Running;
  let address: string;

  beforeEach(async () => {
    atMuseum = photo;
    inStore = {status: 200, type: 'image/jpeg', body: 'our copy'};
    museum = await serve(() => atMuseum);
    store = await serve(() => inStore);
    address = `http://127.0.0.1:${museum.port}/image?file=1.jpg`;
  });
  afterEach(async () => {
    await museum.stop();
    await store.stop();
  });

  const show = (src = address, storeUrl?: string) =>
    fetchMuseumImage(src, {
      storeUrl: storeUrl ?? `http://127.0.0.1:${store.port}`,
      hosts: ['127.0.0.1'],
      museumTimeoutInMilliseconds: 300,
    });

  it('shows our copy, and does not ask the museum', async () => {
    const response = await show();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/jpeg');
    expect(await response.text()).toBe('our copy');
    expect(store.asked).toEqual([`/${placeOf(address)}`]);
    expect(museum.asked).toEqual([]);
  });

  it('shows our copy while the museum is down', async () => {
    atMuseum = 'hangs';
    expect(await (await show()).text()).toBe('our copy');
  });

  it('asks the museum for an image we have no copy of', async () => {
    inStore = {status: 404};
    const response = await show();

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('the museum');
    expect(museum.asked).toEqual(['/image?file=1.jpg']);
  });

  it.each<[string, Answer | 'hangs']>([
    ['fails', {status: 500}],
    ['does not answer', 'hangs'],
  ])('asks the museum when our storage %s', async (_, answer) => {
    inStore = answer;
    expect(await (await show()).text()).toBe('the museum');
  });

  it('works without a storage of our own', async () => {
    const response = await fetchMuseumImage(address, {
      hosts: ['127.0.0.1'],
      museumTimeoutInMilliseconds: 300,
    });
    expect(await response.text()).toBe('the museum');
  });

  it('may be kept for a week: we look for a replaced image every month or week', async () => {
    const fromStore = await show();
    inStore = {status: 404};
    const fromMuseum = await show();

    for (const response of [fromStore, fromMuseum])
      expect(response.headers.get('cache-control')).toBe(
        'public, max-age=604800'
      );
  });

  describe('when there is no image to show', () => {
    beforeEach(() => {
      inStore = {status: 404};
    });

    it.each<[string, Answer | 'hangs']>([
      ['a server error', {status: 500, type: 'text/html', body: 'error'}],
      ['not found', {status: 404}],
      ['a web page', {status: 200, type: 'text/html', body: '<html>'}],
      ['no answer in time', 'hangs'],
    ])('%s at the museum is a failure nobody may keep', async (_, answer) => {
      atMuseum = answer;
      const started = Date.now();
      const response = await show();

      expect(response.status).toBeGreaterThanOrEqual(400);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(Date.now() - started).toBeLessThan(2000);
    });

    it('a visitor waits ten seconds for a museum, not longer', () => {
      expect(museumTimeoutInMilliseconds).toBe(10_000);
    });
  });

  // Without this, anyone can have the datahub fetch any address for them,
  // also one only our own servers can reach.
  describe('an address that is no named museum', () => {
    it.each([
      'https://example.org/1.jpg',
      'http://127.0.0.1.example.org/1.jpg',
      'http://127.0.0.1@example.org/1.jpg',
      'http://localhost/1.jpg',
      'file:///etc/passwd',
      'ftp://127.0.0.1/1.jpg',
      '/images/1.jpg',
      'nonsense',
      '',
    ])('%s is refused, and nothing is asked', async src => {
      const response = await show(src);

      expect(response.status).toBe(400);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(store.asked).toEqual([]);
      expect(museum.asked).toEqual([]);
    });

    it('is not reached through a named museum that sends us on', async () => {
      const elsewhere = await serve(() => photo);
      inStore = {status: 404};
      atMuseum = {
        status: 302,
        location: `http://localhost:${elsewhere.port}/secret`,
      };
      try {
        const response = await show();

        expect(response.status).toBeGreaterThanOrEqual(400);
        expect(elsewhere.asked).toEqual([]);
      } finally {
        await elsewhere.stop();
      }
    });
  });
});
