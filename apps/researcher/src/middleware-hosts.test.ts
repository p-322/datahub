/**
 * @jest-environment node
 */
import {NextRequest} from 'next/server';

// A host the settings name in archiveHosts shows nothing but the archive page
// (owner, 2026-12-18: data.colonialcollections.nl, the datasets of version 1).
// Every address on it goes to the archive page, the address in the browser
// unchanged; every other host keeps its language step, and /ark: as before.

const mockIntl = jest.fn(() => new Response('language step'));
jest.mock('next-intl/middleware', () => ({
  __esModule: true,
  default:
    () =>
    (...args: unknown[]) =>
      (mockIntl as (...a: unknown[]) => Response)(...args),
}));
jest.mock('@clerk/nextjs/server', () => ({
  clerkMiddleware:
    (handler: (auth: unknown, request: NextRequest) => Response) =>
    (request: NextRequest) =>
      handler({}, request),
}));
jest.mock('@p-322/content', () => ({
  settings: {archiveHosts: ['data.colonialcollections.nl']},
}));

// eslint-disable-next-line import/first
import middleware from './middleware';

const run = (url: string) =>
  (middleware as unknown as (r: NextRequest) => Response)(new NextRequest(url));
const rewrite = (response: Response) =>
  response.headers.get('x-middleware-rewrite');

beforeEach(() => jest.clearAllMocks());

describe('a host that shows only the archive page', () => {
  it.each([
    '/',
    '/nmvw/collection-archives',
    '/data-hub/knowledge-graph/table',
    '/en/objects',
  ])('sends %s to the archive page', path => {
    const response = run(`https://data.colonialcollections.nl${path}`);

    expect(mockIntl).not.toHaveBeenCalled();
    expect(rewrite(response)).toBe(
      'https://data.colonialcollections.nl/archive-page'
    );
  });
});

describe('any other host', () => {
  it('still gives /objects its language', async () => {
    const response = run('https://v2.colonialcollections.nl/objects');

    expect(mockIntl).toHaveBeenCalledTimes(1);
    expect(await response.text()).toBe('language step');
  });

  it('still sends /ark: to the archive page', () => {
    const response = run(
      'https://id.colonialcollections.nl/ark:/27023/352ac3d883a848206acd7a5dec9f5653'
    );

    expect(rewrite(response)).toBe(
      'https://id.colonialcollections.nl/archive-page'
    );
  });
});
