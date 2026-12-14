/**
 * @jest-environment jsdom
 */
import {render, screen, cleanup} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import messages from '@/messages/en/messages.json';
import {MetadataDisclaimer} from './metadata-disclaimer';

// Request 1 (decided by the owner on 2026-12-14): a light green block at the
// top of the object page, with the text the implementation words. The
// datahub's own text is empty, and an empty text shows no block, so a site
// without a disclaimer is unchanged.

afterEach(cleanup);

function show(text: string) {
  render(
    <NextIntlClientProvider
      locale="en"
      messages={{
        ...messages,
        ObjectDetails: {...messages.ObjectDetails, metadataDisclaimer: text},
      }}
    >
      <MetadataDisclaimer />
    </NextIntlClientProvider>
  );
}

describe('the disclaimer below the metadata', () => {
  it('shows the text, with the part in <b> in bold', () => {
    show(
      '<b>Disclaimer:</b> the meta data below may contain inaccurate, incomplete or biased information.'
    );
    const note = screen.getByRole('note');
    expect(note.textContent).toBe(
      'Disclaimer: the meta data below may contain inaccurate, incomplete or biased information.'
    );
    expect(note.querySelector('strong')?.textContent).toBe('Disclaimer:');
  });

  it('shows nothing when the text is empty', () => {
    show('');
    expect(screen.queryByRole('note')).toBeNull();
  });

  it("is empty in the datahub's own texts", () => {
    expect(messages.ObjectDetails.metadataDisclaimer).toBe('');
  });
});
