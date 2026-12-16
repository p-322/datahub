/**
 * @jest-environment jsdom
 */
import {cleanup, render} from '@testing-library/react';
import {readTrail} from '@/lib/back/trail';

// Each page that can be gone back to records itself in this tab's trail
// (spec of 2026-12-16; canvas board 23), with its address and what it is.

let mockPath = '/nl/communities/cb/7';
let mockSearch = 'q=hoed';
jest.mock('next/navigation', () => ({
  usePathname: () => mockPath,
  useSearchParams: () => new URLSearchParams(mockSearch),
}));

// eslint-disable-next-line import/first
import {RecordPage} from './record-page';

beforeEach(() => window.sessionStorage.clear());
afterEach(cleanup);

it('records the page with its search, what it is and its name', () => {
  render(<RecordPage kind="list" name="Preliminary list" />);

  expect(readTrail(window.sessionStorage)).toEqual([
    {
      url: '/nl/communities/cb/7?q=hoed',
      kind: 'list',
      name: 'Preliminary list',
    },
  ]);
});

it('records the next page on top, with where it came from', () => {
  render(<RecordPage kind="list" name="Preliminary list" />);
  cleanup();
  mockPath = '/nl/objects/abc';
  mockSearch = '';
  render(<RecordPage kind="object" name="Masker" />);

  expect(readTrail(window.sessionStorage)).toEqual([
    {
      url: '/nl/communities/cb/7?q=hoed',
      kind: 'list',
      name: 'Preliminary list',
    },
    {
      url: '/nl/objects/abc',
      kind: 'object',
      name: 'Masker',
      from: '/nl/communities/cb/7?q=hoed',
    },
  ]);
});
