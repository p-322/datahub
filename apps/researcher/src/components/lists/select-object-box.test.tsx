/**
 * @jest-environment jsdom
 */
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import messages from '@/messages/en/messages.json';
import {useListSelection} from '@/lib/lists/selection-store';
import {SelectObjectBox} from './select-object-box';

// The box on a tile of a list's page (spec of 2026-12-16; canvas board 22):
// there only while selecting; a tick selects the object, the next one
// unselects it.

const iri = 'https://data.example.org/objects/3';

afterEach(() => {
  cleanup();
  act(() => useListSelection.getState().stop());
});

function show() {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <SelectObjectBox objectIri={iri} name="Masker" />
    </NextIntlClientProvider>
  );
}

it('is not there when not selecting', () => {
  show();

  expect(screen.queryByRole('checkbox')).toBeNull();
});

it('selects and unselects the object it names', async () => {
  act(() => useListSelection.getState().start(7, ''));
  show();
  const box = screen.getByRole('checkbox', {name: 'Select Masker'});

  expect((box as HTMLInputElement).checked).toBe(false);
  await act(async () => {
    fireEvent.click(box);
  });
  expect((box as HTMLInputElement).checked).toBe(true);
  expect(useListSelection.getState().selected).toEqual([{iri, name: 'Masker'}]);

  await act(async () => {
    fireEvent.click(box);
  });
  expect(useListSelection.getState().selected).toEqual([]);
});
