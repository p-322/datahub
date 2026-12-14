/**
 * @jest-environment jsdom
 */
import {afterEach, beforeEach, describe, expect, it, jest} from '@jest/globals';
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {Chip} from '@p-322/api';
import messages from '@/messages/en/messages.json';
import nl from '@/messages/nl/messages.json';
import {buildDateScale, positionOfYear} from '@/lib/date-scale';
import {DateBlock} from './date-block';

// The date block in the facet column (spec of 2026-12-12, "Search by
// date"): a histogram, a slider with two handles and two year fields; it
// sets the search's date chip, as typing 1850..1900 does.

// Centuries before 1000, decades to 1800, years to 2026.
const scale = buildDateScale(
  [
    {year: -500, count: 30},
    {year: 1000, count: 100},
    {year: 1700, count: 100},
    {year: 1800, count: 2000},
    {year: 1900, count: 4000},
  ],
  {endYear: 2026}
);

const histogram = {
  decades: [
    {year: 1750, count: 1},
    {year: 1870, count: 373},
    {year: 1900, count: 485},
    {year: 2020, count: 639},
  ],
  centuries: [{year: -500, count: 20}],
  undated: 1234,
};

const hoed: Chip = {kind: 'text', text: 'hoed', join: 'and', negated: false};
const date = (fields: Record<string, unknown> = {}): Chip =>
  ({
    kind: 'date',
    within: 'partly',
    openDates: true,
    uncertainDates: true,
    join: 'and',
    negated: false,
    ...fields,
  }) as Chip;

let onChipsChange: jest.Mock<(chips: Chip[]) => void>;

beforeEach(() => {
  onChipsChange = jest.fn();
});

afterEach(cleanup);

function show(chips: Chip[], locale: 'en' | 'nl' = 'en') {
  render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === 'en' ? messages : nl}
    >
      <DateBlock
        scale={scale}
        histogram={histogram}
        chips={chips}
        onChipsChange={onChipsChange}
      />
    </NextIntlClientProvider>
  );
}

const slider = (name: string) =>
  screen.getByRole('slider', {name}) as HTMLInputElement;
const field = (name: string) =>
  screen.getByRole('textbox', {name}) as HTMLInputElement;

// The slider's value is a position on the track, in thousandths.
const at = (year: number) =>
  String(Math.round(positionOfYear(scale, year) * 1000));

async function drag(name: string, year: number) {
  await act(async () => {
    fireEvent.change(slider(name), {target: {value: at(year)}});
    fireEvent.pointerUp(slider(name));
  });
}

async function type(name: string, value: string) {
  await act(async () => {
    fireEvent.change(field(name), {target: {value}});
    fireEvent.keyDown(field(name), {key: 'Enter'});
  });
}

describe('the date block', () => {
  it('has a heading, two named handles and two year fields', () => {
    show([hoed]);
    // A fieldset with its legend, as the facets around it.
    expect(screen.getByText('Date made', {selector: 'legend'})).toBeTruthy();
    expect(slider('Made from')).toBeTruthy();
    expect(slider('Made up to and including')).toBeTruthy();
    expect(field('From').value).toBe('500 BCE');
    expect(field('to').value).toBe('2026');
  });

  it('draws a bar per bin, those inside the chosen years marked', () => {
    show([hoed, date({from: 1850, to: 1899})]);
    const bars = screen.getAllByTestId('date-bar');
    expect(bars.map(b => b.getAttribute('aria-label'))).toEqual([
      '500 BCE–401 BCE: 20',
      '1750–1759: 1',
      '1870–1879: 373',
      '1900–1909: 485',
      '2020–2026: 639',
    ]);
    expect(bars.map(b => b.getAttribute('data-selected'))).toEqual([
      'false',
      'false',
      'true',
      'false',
      'false',
    ]);
  });

  it('every bar stands for objects per decade: a century bar is its count divided by ten', () => {
    show([hoed]);
    const bars = screen.getAllByTestId('date-bar');
    expect(bars.map(b => b.getAttribute('data-per-decade'))).toEqual([
      '2',
      '1',
      '373',
      '485',
      '639',
    ]);
  });

  it('the last bar, cut off at this year, is inside a selection that reaches the end', () => {
    show([hoed, date({from: 2015})]);
    const bars = screen.getAllByTestId('date-bar');
    expect(bars[bars.length - 1].getAttribute('data-selected')).toBe('true');
  });

  it('says how many objects have no dating', () => {
    show([hoed]);
    expect(
      screen.getByText(
        '1,234 objects without a dating fall outside a date filter.'
      )
    ).toBeTruthy();
  });

  it('letting go of a handle adds a date chip at the end, joined by AND', async () => {
    show([hoed]);
    await drag('Made from', 1870);
    expect(onChipsChange).toHaveBeenCalledWith([hoed, date({from: 1870})]);
  });

  it('dragging alone changes nothing until the handle is let go', async () => {
    show([hoed]);
    await act(async () => {
      fireEvent.change(slider('Made from'), {target: {value: at(1870)}});
    });
    expect(onChipsChange).not.toHaveBeenCalled();
    expect(field('From').value).toBe('1870');
  });

  it('edits the search\'s date chip, keeping its options and dropping "around"', async () => {
    const existing = date({
      from: 1886,
      to: 1888,
      around: '1887',
      within: 'entirely',
      openDates: false,
    });
    show([existing, hoed]);
    await drag('Made up to and including', 1930);
    expect(onChipsChange).toHaveBeenCalledWith([
      date({from: 1886, to: 1930, within: 'entirely', openDates: false}),
      hoed,
    ]);
  });

  it('both handles at the ends removes the date chip', async () => {
    show([date({from: 1870}), hoed]);
    await drag('Made from', -1000);
    expect(onChipsChange).toHaveBeenCalledWith([hoed]);
  });

  it('leaves an "is not" date chip alone', async () => {
    const not = date({from: 1900, to: 1950, negated: true});
    show([not]);
    expect(field('From').value).toBe('500 BCE');
    await drag('Made from', 1870);
    expect(onChipsChange).toHaveBeenCalledWith([not, date({from: 1870})]);
  });

  it('a typed year is kept exactly, where dragging would snap to a decade', async () => {
    show([hoed]);
    await type('From', '1755');
    expect(onChipsChange).toHaveBeenCalledWith([hoed, date({from: 1755})]);
  });

  it.each([
    ['-400', -400],
    ['400 BCE', -400],
    ['400 BC', -400],
  ])('a year before Christ typed as %s', async (typed, year) => {
    show([hoed]);
    await type('From', typed);
    expect(onChipsChange).toHaveBeenCalledWith([hoed, date({from: year})]);
  });

  it('in Dutch, "v.Chr." is read and shown', async () => {
    show([hoed, date({from: -300})], 'nl');
    expect(field('Van').value).toBe('300 v.Chr.');
    await type('Van', '400 v.Chr.');
    expect(onChipsChange).toHaveBeenCalledWith([hoed, date({from: -400})]);
  });

  it('says what is wrong with a typed year, and searches nothing', async () => {
    show([hoed]);
    await type('From', 'soon');
    expect(screen.getByText('Enter a year, such as 1850.')).toBeTruthy();
    await type('From', '1950');
    await type('to', '1900');
    expect(screen.getByText('The first year is after the last.')).toBeTruthy();
    expect(onChipsChange).not.toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({from: 1950, to: 1900})])
    );
  });
});

// Millennia below centuries (owner, 2026-12-14): a bar per millennium, its
// count the sum of its centuries, per decade a hundredth of it.
describe('the date block back to 3500 BCE', () => {
  const old = buildDateScale(
    [
      {year: -3500, count: 9},
      {year: -2500, count: 3},
      {year: -1500, count: 13},
      {year: -500, count: 111},
      ...[0, 100, 200, 300, 400, 500, 600, 700, 800, 900].map(year => ({
        year,
        count: 900,
      })),
      ...[1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700].map(year => ({
        year,
        count: 3000,
      })),
      {year: 1800, count: 58190},
      {year: 1900, count: 129807},
    ],
    {endYear: 2026}
  );

  it('draws a bar per millennium before the centuries', () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <DateBlock
          scale={old}
          histogram={{
            decades: [],
            centuries: [
              {year: -3500, count: 9},
              {year: -2500, count: 3},
              {year: -1500, count: 13},
              {year: -500, count: 111},
              {year: 0, count: 900},
            ],
            undated: 0,
          }}
          chips={[hoed]}
          onChipsChange={onChipsChange}
        />
      </NextIntlClientProvider>
    );
    const bars = screen.getAllByTestId('date-bar');
    expect(bars.slice(0, 5).map(b => b.getAttribute('aria-label'))).toEqual([
      '3500 BCE–3001 BCE: 9',
      '3000 BCE–2001 BCE: 3',
      '2000 BCE–1001 BCE: 13',
      '1000 BCE–1 BCE: 111',
      '0–99: 900',
    ]);
    expect(
      bars.slice(0, 4).map(b => b.getAttribute('data-per-decade'))
      // Rounded to one decimal, as every bar's attribute is.
    ).toEqual(['0.1', '0', '0.1', '1.1']);
  });
});
