/**
 * @jest-environment jsdom
 */
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import messages from '@/messages/en/messages.json';

// The x on a tile of a list's page (spec of 2026-12-16; canvas board 20): it
// names the object it removes, removes that one object from the list, and
// the page reads the list again.

const mockRemove = jest.fn();
jest.mock('@/lib/lists/actions', () => ({
  removeIriFromList: (...a: unknown[]) => mockRemove(...a),
}));

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({refresh: mockRefresh}),
}));

// eslint-disable-next-line import/first
import {RemoveObjectButton} from './remove-object-button';

afterEach(cleanup);

it('removes the one object it names, then reads the list again', async () => {
  mockRemove.mockResolvedValue({ok: true});
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <RemoveObjectButton
        objectListId={7}
        objectIri="https://data.example.org/objects/3"
        name="Masker"
      />
    </NextIntlClientProvider>
  );

  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', {name: 'Remove Masker from this list'})
    );
  });

  expect(mockRemove).toHaveBeenCalledWith({
    objectListId: 7,
    objectIri: 'https://data.example.org/objects/3',
  });
  expect(mockRefresh).toHaveBeenCalled();
});
