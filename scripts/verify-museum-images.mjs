// A MUSEUM'S IMAGE REACHES THE VISITOR — asked of a running datahub.
//
// The browser asks for /_next/image?url=/museum-image?src=<museum's address>.
// Next.js asks the datahub itself for the original and resizes it; the
// datahub takes it from our own storage, or else from the museum. Each step
// has its own tests; only a running server shows that they fit together.
//
// This starts a server that plays both the storage and the museum, and
// counts what it is asked.
//
// Usage:  node scripts/verify-museum-images.mjs <datahub> <this machine's name, as the datahub reaches it> <port>
//         The datahub has to run with
//           IMAGE_STORE_URL=http://<name>:<port>/image-cache  IMAGE_HOSTS=<name>
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';

const [datahub, name, port] = process.argv.slice(2);
if (!port) {
  console.error(
    'usage: verify-museum-images.mjs <datahub> <name of this machine> <port>'
  );
  process.exit(2);
}

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP4z8AARAwQCgAf7gP9i18U1AAAAABJRU5ErkJggg==',
  'base64'
);
// Different every run, so that nothing kept from an earlier run is shown.
const run = Date.now();
const address = image => `http://${name}:${port}/museum?file=${run}/${image}`;
const held = address('held.png');
const place = `/image-cache/${name}/${createHash('sha256')
  .update(held)
  .digest('hex')}`;

let asked = [];
const server = createServer((request, response) => {
  asked.push(request.url);
  const found =
    request.url === place || request.url.endsWith(`${run}/not-held.png`);
  const failing = request.url.endsWith(`${run}/failing.png`);
  response.writeHead(found ? 200 : failing ? 500 : 404, {
    'content-type': found ? 'image/png' : 'text/html',
  });
  response.end(found ? png : 'no image');
});
await new Promise(resolve => server.listen(Number(port), '0.0.0.0', resolve));

const own = src => `/museum-image?src=${encodeURIComponent(src)}`;
const resized = src => `/_next/image?url=${encodeURIComponent(src)}&w=640&q=40`;
async function ask(path) {
  asked = [];
  const response = await fetch(datahub + path, {
    redirect: 'manual',
    headers: {accept: 'image/avif,image/webp,*/*'},
    signal: AbortSignal.timeout(30_000),
  });
  return {
    status: response.status,
    type: response.headers.get('content-type') ?? '',
    keep: response.headers.get('cache-control') ?? '',
    body: Buffer.from(await response.arrayBuffer()),
    museum: asked.filter(url => url.startsWith('/museum')).length,
    all: asked.length,
  };
}

let failed = 0;
async function check(what, path, good) {
  let seen;
  try {
    seen = await ask(path);
  } catch (error) {
    seen = {status: String(error), type: '', keep: '', body: Buffer.alloc(0)};
  }
  const ok = good(seen);
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '} ${what}`);
  if (!ok)
    console.log(
      `      HTTP ${seen.status}, ${seen.type || 'no type'}, "${seen.keep}", ${
        seen.body.length
      } bytes; asked: ${seen.museum} times the museum, ${seen.all} in all`
    );
}

const image = ({status, type}) => status === 200 && type.startsWith('image/');
const nobodyKeeps = ({keep}) => !/max-age=[1-9]/.test(keep);

await check(
  'an image we hold is shown in the grid, resized, without the museum',
  resized(own(held)),
  r => image(r) && r.type === 'image/avif' && r.museum === 0
);
await check('the browser may keep it for seven days', resized(own(held)), r =>
  /max-age=604800(,|$)/.test(r.keep)
);
await check(
  'it is shown whole in the zoom view',
  own(held),
  r => image(r) && r.body.equals(png) && r.museum === 0
);
await check(
  'an image we do not hold comes from the museum',
  resized(own(address('not-held.png'))),
  r => image(r) && r.museum === 1
);
await check(
  'an image nobody has is a failure, which nobody keeps',
  resized(own(address('failing.png'))),
  r => r.status >= 400 && nobodyKeeps(r)
);
await check(
  'an address outside the named museums is refused',
  own(`http://localhost:${port}/museum?file=${run}/not-held.png`),
  r => (name === 'localhost' ? true : r.status === 400 && r.all === 0)
);
await check(
  'the resizing takes no address of another site',
  resized(address('not-held.png')),
  r => r.status === 400 && r.all === 0
);

// A community's picture is no museum image: it is at Clerk, where people sign
// in. Whether Clerk has this one does not matter; "not allowed" does.
await check(
  "a community's picture, at Clerk, is still allowed",
  resized('https://img.clerk.com/no-such-picture'),
  r => !r.body.toString().includes('"url" parameter is not allowed')
);

server.closeAllConnections();
server.close();
if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
console.log('\nPASS  museum images');
