/**
 * @jest-environment jsdom
 */
import {render, screen, cleanup} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import en from '@/messages/en/messages.json';
import nl from '@/messages/nl/messages.json';
import {NoNotices} from './no-notices';

// Decided by the owner on 2026-12-14: with the default notice off, an object
// without notices from communities says so, instead of an empty list.

afterEach(cleanup);

describe('an object without notices', () => {
  it('says that no community has added one yet', () => {
    render(
      <NextIntlClientProvider locale="en" messages={en}>
        <NoNotices />
      </NextIntlClientProvider>
    );
    expect(
      screen.getByText(
        'No notices on this object have been added by communities yet'
      )
    ).toBeTruthy();
  });

  it('says so in Dutch too', () => {
    render(
      <NextIntlClientProvider locale="nl" messages={nl}>
        <NoNotices />
      </NextIntlClientProvider>
    );
    expect(
      screen.getByText(
        'Er zijn nog geen notices door gemeenschappen aan dit object toegevoegd'
      )
    ).toBeTruthy();
  });
});
