/**
 * @jest-environment node
 */
import {NextRequest} from 'next/server';

// The step that puts a language in front of every address leaves the archive
// alone (spec of 2026-12-17). n2t forwards an old ARK as
// /ark:/27023/<name>; today that becomes /en/ark:/27023/<name> and ends in
// "not found". An address that starts with /ark: is passed, unchanged in the
// browser, to the archive page's route; every other address still gets its
// language as before.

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

// eslint-disable-next-line import/first
import middleware from './middleware';

const run = (path: string) =>
  (middleware as unknown as (r: NextRequest) => Response)(
    new NextRequest(`https://id.colonialcollections.nl${path}`)
  );

beforeEach(() => jest.clearAllMocks());

describe('the language step', () => {
  it.each([
    '/ark:/27023/352ac3d883a848206acd7a5dec9f5653',
    '/ark:27023/352ac3d883a848206acd7a5dec9f5653',
  ])('sends %s to the archive page without a language', path => {
    const response = run(path);

    expect(mockIntl).not.toHaveBeenCalled();
    expect(response.headers.get('x-middleware-rewrite')).toBe(
      'https://id.colonialcollections.nl/archive-page'
    );
  });

  it('still gives /objects its language', async () => {
    const response = run('/objects');

    expect(mockIntl).toHaveBeenCalledTimes(1);
    expect(await response.text()).toBe('language step');
  });
});
