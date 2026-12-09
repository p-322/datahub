/**
 * @jest-environment jsdom
 */
import {afterEach, beforeEach, describe, expect, it, jest} from '@jest/globals';
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {Chip, ChipFacet, Suggestion, ChipTerm} from '@p-322/api';
import messages from '@/messages/en/messages.json';
import {SearchBox} from './search-box';
import {ReactNode} from 'react';

// The search field, as agreed with the owner on 2026-12-08 and drawn on the
// canvas "Datahub search field — chips and suggestions" (screens 1 and 2):
// Enter confirms what was typed; suggestions come after a pause of about a
// third of a second; clicking picks a suggestion.

const suriname: ChipTerm = {
  id: 'Americas|Latin America and the Caribbean|South America|Suriname',
  name: 'Suriname',
};
const indonesia: ChipTerm = {
  id: 'Asia|South-eastern Asia|Indonesia',
  name: 'Indonesia',
};

async function findTerms(facet: ChipFacet, value: string) {
  return facet === 'locations'
    ? [suriname, indonesia].filter(t =>
        t.name.toLowerCase().startsWith(value.toLowerCase())
      )
    : [];
}

const hoed: Chip = {kind: 'text', text: 'hoed', join: 'and', negated: false};
// One chip per facet (decided by the owner on 2026-12-09).
const place = (...terms: ChipTerm[]): Chip => ({
  kind: 'term',
  facet: 'locations',
  terms: terms.map(term => ({...term, excluded: []})),
  match: 'any',
  join: 'and',
  negated: false,
});

const suggestions: Suggestion[] = [
  {
    kind: 'term',
    facet: 'locations',
    typedName: 'placeMade',
    id: suriname.id,
    name: 'Suriname',
    count: 10601,
  },
  {kind: 'text', text: 'surin*'},
];

let onChipsChange: jest.Mock<(chips: Chip[]) => void>;
let suggest: jest.Mock<(typed: string) => Promise<Suggestion[]>>;

beforeEach(() => {
  jest.useFakeTimers();
  onChipsChange = jest.fn();
  suggest = jest.fn(async () => suggestions);
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

function show(chips: Chip[] = [hoed], help?: ReactNode) {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <SearchBox
        chips={chips}
        onChipsChange={onChipsChange}
        suggest={suggest}
        findTerms={findTerms}
        help={help}
      />
    </NextIntlClientProvider>
  );
  return screen.getByLabelText('Search') as HTMLInputElement;
}

async function type(field: HTMLInputElement, value: string) {
  await act(async () => {
    fireEvent.change(field, {target: {value}});
  });
}

async function press(field: HTMLInputElement, key: string) {
  await act(async () => {
    fireEvent.keyDown(field, {key});
  });
}

async function pause(ms: number) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

describe('the search field', () => {
  it('is labelled "Search"', () => {
    expect(show().tagName).toBe('INPUT');
  });

  it('Enter turns what was typed into chips after the ones there, and empties the field', async () => {
    const field = show();
    await type(field, 'placeMade:Suriname OR Indonesia');
    await press(field, 'Enter');
    expect(onChipsChange).toHaveBeenCalledWith([
      hoed,
      place(suriname, indonesia),
    ]);
    expect(field.value).toBe('');
  });

  it('a term of a facet that has a chip goes into that chip', async () => {
    const field = show([place(suriname), hoed]);
    await type(field, 'placeMade:Indonesia');
    await press(field, 'Enter');
    expect(onChipsChange).toHaveBeenCalledWith([
      place(suriname, indonesia),
      hoed,
    ]);
  });

  it('* alone adds no chip: no chips shows every object', async () => {
    const field = show();
    await type(field, '*');
    await press(field, 'Enter');
    expect(onChipsChange).not.toHaveBeenCalled();
    expect(field.value).toBe('');
  });

  it('a value that names no term: a message, the text kept, nothing searched', async () => {
    const field = show();
    await type(field, 'placeMade:Surinamo');
    await press(field, 'Enter');
    expect(onChipsChange).not.toHaveBeenCalled();
    expect(field.value).toBe('placeMade:Surinamo');
    expect(screen.getByRole('alert').textContent).toBe(
      'No place made called “Surinamo”. Nothing was searched; the text stays so you can correct it.'
    );
  });
});

describe('suggestions', () => {
  it('are asked for only after a pause of 300 ms in typing', async () => {
    const field = show();
    await type(field, 'S');
    await pause(100);
    await type(field, 'Su');
    await pause(100);
    await type(field, 'Sur');
    await pause(299);
    expect(suggest).not.toHaveBeenCalled();
    await pause(1);
    expect(suggest).toHaveBeenCalledTimes(1);
    expect(suggest).toHaveBeenCalledWith('Sur');
  });

  it('list each term with its facet, typed name and count, and the text search last', async () => {
    const field = show();
    await type(field, 'Surin');
    await pause(300);
    const options = screen.getAllByRole('option').map(o => o.textContent);
    expect(options).toHaveLength(2);
    expect(options[0]).toContain('Suriname');
    expect(options[0]).toContain('place made');
    expect(options[0]).toContain('placeMade:');
    expect(options[0]).toContain('10,601');
    expect(options[1]).toBe('Search the text for “surin…”');
  });

  it('clicking a term adds its chip and empties the field', async () => {
    const field = show();
    await type(field, 'Surin');
    await pause(300);
    await act(async () => {
      fireEvent.click(screen.getAllByRole('option')[0]);
    });
    expect(onChipsChange).toHaveBeenCalledWith([hoed, place(suriname)]);
    expect(field.value).toBe('');
  });

  it('clicking a term of a facet that has a chip puts it into that chip', async () => {
    const field = show([place(indonesia), hoed]);
    await type(field, 'Surin');
    await pause(300);
    await act(async () => {
      fireEvent.click(screen.getAllByRole('option')[0]);
    });
    expect(onChipsChange).toHaveBeenCalledWith([
      place(indonesia, suriname),
      hoed,
    ]);
  });

  it('clicking the text search adds a chip for every word starting so', async () => {
    const field = show();
    await type(field, 'Surin');
    await pause(300);
    await act(async () => {
      fireEvent.click(screen.getAllByRole('option')[1]);
    });
    expect(onChipsChange).toHaveBeenCalledWith([
      hoed,
      {kind: 'text', text: 'surin*', join: 'and', negated: false},
    ]);
  });

  it('the arrow key highlights a suggestion and copies it into the field', async () => {
    const field = show();
    await type(field, 'Surin');
    await pause(300);
    await press(field, 'ArrowDown');
    expect(screen.getAllByRole('option')[0].getAttribute('aria-selected')).toBe(
      'true'
    );
    expect(field.value).toBe('placeMade:Suriname');
  });

  it('Enter confirms what was typed, not a suggestion', async () => {
    const field = show();
    await type(field, 'surin');
    await pause(300);
    await press(field, 'Enter');
    expect(onChipsChange).toHaveBeenCalledWith([
      hoed,
      {kind: 'text', text: 'surin', join: 'and', negated: false},
    ]);
  });

  it('Escape closes them', async () => {
    const field = show();
    await type(field, 'Surin');
    await pause(300);
    await press(field, 'Escape');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });
});

// Decided by the owner on 2026-12-09: a "Search help" link beside the title
// of the field opens the help in a window (canvas screens 7 and 8, spot 1).
describe('search help', () => {
  it('"Search help" beside the title opens the help in a window', async () => {
    jest.useRealTimers();
    show([hoed], <p>How to search</p>);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Search help'}));
    });
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Searching the collection');
    expect(dialog.textContent).toContain('How to search');
  });

  it('the window has "Searching the collection" as its main heading', async () => {
    jest.useRealTimers();
    show([hoed], <h2>A section</h2>);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Search help'}));
    });
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Searching the collection',
      })
    ).toBeTruthy();
  });

  it('without a help text there is no link', () => {
    show();
    expect(screen.queryByRole('button', {name: 'Search help'})).toBeNull();
  });
});
