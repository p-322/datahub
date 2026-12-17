/**
 * @jest-environment node
 */

// The archive page's route (spec of 2026-12-17). The language step sends
// every /ark: address here, the address in the browser unchanged. The route
// answers with the customer's archive page as it is, kept out of search
// engines, or with "not found" for a customer without one (Sawubona, the
// example folder).

let mockPage: string | null = null;
jest.mock(
  '@p-322/content/current/archive',
  () => ({
    get archivePage() {
      return mockPage;
    },
  }),
  {virtual: true}
);

// eslint-disable-next-line import/first
import {GET} from './route';

describe('the archive page route', () => {
  it('answers with the archive page, unchanged, as HTML', async () => {
    mockPage = '<!doctype html>\n<title>Archief</title>\n';
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe(
      'text/html; charset=utf-8'
    );
    expect(await response.text()).toBe(mockPage);
  });

  it('keeps the page out of search engines', async () => {
    mockPage = '<!doctype html>\n';
    const response = await GET();

    expect(response.headers.get('x-robots-tag')).toBe('noindex');
  });

  it('says "not found" for a customer without an archive page', async () => {
    mockPage = null;
    const response = await GET();

    expect(response.status).toBe(404);
  });
});
