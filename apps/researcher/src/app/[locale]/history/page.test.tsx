// The history page is on every site (owner, 2026-12-16: no site setting);
// each visitor switches their history on for themselves on the page.

jest.mock('@p-322/content', () => ({
  settings: {siteUrl: 'https://datahub.example.org/'},
}));

const mockNotFound = jest.fn(() => {
  throw new Error('not found');
});
jest.mock('next/navigation', () => ({notFound: () => mockNotFound()}));

jest.mock('@/components/history/history-page', () => ({
  HistoryPage: () => null,
}));
jest.mock('@/components/back/record-page', () => ({RecordPage: () => null}));

// eslint-disable-next-line import/first
import History from './page';

it('is there for a site whose settings say nothing about it', () => {
  expect(() => History()).not.toThrow();
  expect(mockNotFound).not.toHaveBeenCalled();
});
