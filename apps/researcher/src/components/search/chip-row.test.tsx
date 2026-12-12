/**
 * @jest-environment jsdom
 */
import {afterEach, beforeEach, describe, expect, it, jest} from '@jest/globals';
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {Chip, moveChip, ChipTerm} from '@p-322/api';
import messages from '@/messages/en/messages.json';
import {ChipRow} from './chip-row';

// The row "Searching for:", as agreed with the owner on 2026-12-08 and drawn
// on the canvas "Datahub search field — chips and suggestions" (screens 3, 4
// and 6). Dragging with the mouse is checked by hand; the same move is
// offered as buttons in an opened chip, for the keyboard.

const botswana: ChipTerm = {
  id: 'Africa|Sub-Saharan Africa|Southern Africa|Botswana',
  name: 'Botswana',
};
const kalahari: ChipTerm = {
  id: `${botswana.id}|Kalahari Desert`,
  name: 'Kalahari Desert',
};

const suriname: ChipTerm = {
  id: 'Americas|Latin America and the Caribbean|South America|Suriname',
  name: 'Suriname',
};
const paramaribo: ChipTerm = {
  id: `${suriname.id}|Distrikt Paramaribo`,
  name: 'Distrikt Paramaribo',
};
const indonesia: ChipTerm = {
  id: 'Asia|South-eastern Asia|Indonesia',
  name: 'Indonesia',
};

const place = (excluded: ChipTerm[] = []): Chip => ({
  kind: 'term',
  facet: 'locations',
  terms: [{...botswana, excluded}],
  match: 'any',
  join: 'and',
  negated: false,
});
// One chip per facet (decided by the owner on 2026-12-09).
const places = (
  match: 'any' | 'all' = 'any',
  surinameWithout: ChipTerm[] = []
): Chip => ({
  kind: 'term',
  facet: 'locations',
  terms: [
    {...suriname, excluded: surinameWithout},
    {...indonesia, excluded: []},
  ],
  match,
  join: 'and',
  negated: false,
});
const materials: Chip = {
  kind: 'term',
  facet: 'materials',
  terms: [
    {id: 'wood', name: 'wood', excluded: []},
    {id: 'silver', name: 'silver', excluded: []},
  ],
  match: 'all',
  join: 'and',
  negated: false,
};
const text = (
  t: string,
  join: 'and' | 'or' = 'and',
  negated = false
): Chip => ({
  kind: 'text',
  text: t,
  join,
  negated,
});
const date = (fields: Record<string, unknown>): Chip =>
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

function show(chips: Chip[]) {
  const result = render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ChipRow
        chips={chips}
        onChipsChange={onChipsChange}
        narrower={(facet, termId) =>
          facet === 'locations' && termId === botswana.id
            ? [{term: kalahari, count: 20}]
            : facet === 'locations' && termId === suriname.id
              ? [{term: paramaribo, count: 900}]
              : []
        }
      />
    </NextIntlClientProvider>
  );
  return result.container;
}

const words = (element: Element) =>
  (element.textContent ?? '').replace(/\s+/g, ' ').trim();
const chipTexts = () => screen.getAllByTestId('chip').map(words);

async function open(index: number) {
  await act(async () => {
    fireEvent.click(screen.getAllByTestId('open-chip')[index]);
  });
}

async function click(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', {name}));
  });
}

describe('the row', () => {
  it('shows nothing without chips', () => {
    expect(show([]).textContent).toBe('');
  });

  it('is labelled "Searching for:" and says each chip in words', () => {
    show([
      place([kalahari]),
      text('hoed', 'or'),
      text('pijl', 'and', true),
      date({from: 1850, to: 1900}),
      date({to: 1887}),
      date({from: 1886, to: 1888, around: '1887'}),
      {
        kind: 'inventoryRange',
        from: 'RV-100',
        to: 'RV-200',
        join: 'and',
        negated: false,
      },
    ]);
    expect(screen.getByText('Searching for:')).toBeTruthy();
    expect(chipTexts()).toEqual([
      'Place made: Botswana, without Kalahari Desert',
      'OR hoed',
      'AND NOT pijl',
      'AND Made 1850–1900',
      'AND Made before 1887',
      'AND Made around 1887: 1886–1888',
      'AND Inventory numbers RV-100 to RV-200',
    ]);
  });

  it('"Clear search filters" removes every chip', async () => {
    show([place(), text('hoed')]);
    await click('Clear search filters');
    expect(onChipsChange).toHaveBeenCalledWith([]);
  });
});

describe('an opened chip', () => {
  it('OR changes how it joins the chips before it', async () => {
    show([place(), text('hoed')]);
    await open(1);
    await click('OR');
    expect(onChipsChange).toHaveBeenCalledWith([place(), text('hoed', 'or')]);
  });

  it('the first chip has no join to choose', async () => {
    show([place(), text('hoed')]);
    await open(0);
    expect(
      (screen.getByRole('button', {name: 'AND'}) as HTMLButtonElement).disabled
    ).toBe(true);
    expect(
      (screen.getByRole('button', {name: 'OR'}) as HTMLButtonElement).disabled
    ).toBe(true);
  });

  it('"is not" leaves out what the chip finds', async () => {
    show([place(), text('hoed')]);
    await open(1);
    await click('is not');
    expect(onChipsChange).toHaveBeenCalledWith([
      place(),
      text('hoed', 'and', true),
    ]);
  });

  it('"Remove this chip" removes it', async () => {
    show([place(), text('hoed')]);
    await open(1);
    await click('Remove this chip');
    expect(onChipsChange).toHaveBeenCalledWith([place()]);
  });

  it('"Move left" moves it as dragging does', async () => {
    const chips = [text('suriname'), text('indonesia', 'or'), text('hoed')];
    show(chips);
    await open(2);
    await click('Move left');
    expect(onChipsChange).toHaveBeenCalledWith(moveChip(chips, 2, 1));
  });
});

// Reported by the owner on 2026-12-10: an opened chip did not close.
describe('closing an opened chip', () => {
  const panelShown = () => screen.queryByRole('button', {name: 'is not'});

  it('a click outside it closes it', async () => {
    show([place(), text('hoed')]);
    await open(0);
    expect(panelShown()).not.toBeNull();
    await act(async () => {
      fireEvent.mouseDown(document.body);
    });
    expect(panelShown()).toBeNull();
  });

  it('a click inside it leaves it open', async () => {
    show([place(), text('hoed')]);
    await open(0);
    await act(async () => {
      fireEvent.mouseDown(screen.getByText('Includes the terms below it:'));
    });
    expect(panelShown()).not.toBeNull();
  });

  it('Escape closes it', async () => {
    show([place(), text('hoed')]);
    await open(0);
    await act(async () => {
      fireEvent.keyDown(document, {key: 'Escape'});
    });
    expect(panelShown()).toBeNull();
  });
});

describe('an opened term chip', () => {
  it('lists the terms below it, ticked, with their counts', async () => {
    show([place()]);
    await open(0);
    const box = screen.getByRole('checkbox', {
      name: /Kalahari Desert/,
    }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    expect(words(box.closest('label')!)).toContain('20');
  });

  it('unticking a term leaves it out', async () => {
    show([place()]);
    await open(0);
    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', {name: /Kalahari Desert/}));
    });
    expect(onChipsChange).toHaveBeenCalledWith([place([kalahari])]);
  });

  it('ticking it again takes it back in', async () => {
    show([place([kalahari])]);
    await open(0);
    const box = screen.getByRole('checkbox', {
      name: /Kalahari Desert/,
    }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    await act(async () => {
      fireEvent.click(box);
    });
    expect(onChipsChange).toHaveBeenCalledWith([place()]);
  });
});

describe('a chip with several terms of one facet', () => {
  it('says them joined by "or" for "one of these", "and" for "all of these"', () => {
    show([places('any'), materials]);
    expect(chipTexts()).toEqual([
      'Place made: Suriname or Indonesia',
      'AND Material: wood and silver',
    ]);
  });

  it('says what each term leaves out', () => {
    show([places('any', [paramaribo])]);
    expect(chipTexts()).toEqual([
      'Place made: Suriname (without Distrikt Paramaribo) or Indonesia',
    ]);
  });

  it('opened, chooses between "one of these" and "all of these"', async () => {
    show([places('any')]);
    await open(0);
    await click('all of these');
    expect(onChipsChange).toHaveBeenCalledWith([places('all')]);
  });

  it('with one term, has no such choice', async () => {
    show([place()]);
    await open(0);
    expect(screen.queryByRole('button', {name: 'one of these'})).toBeNull();
    expect(screen.queryByRole('button', {name: 'all of these'})).toBeNull();
  });

  it('opened, removes one term and keeps the other', async () => {
    show([places('any')]);
    await open(0);
    await click('Remove Indonesia');
    expect(onChipsChange).toHaveBeenCalledWith([
      {
        ...places('any'),
        terms: [{...suriname, excluded: []}],
      },
    ]);
  });

  it('opened, lists the terms below each term, and unticking one leaves it out', async () => {
    show([places('any')]);
    await open(0);
    await act(async () => {
      fireEvent.click(
        screen.getByRole('checkbox', {name: /Distrikt Paramaribo/})
      );
    });
    expect(onChipsChange).toHaveBeenCalledWith([places('any', [paramaribo])]);
  });
});

describe('an opened date chip', () => {
  const chip = date({from: 1850, to: 1900});

  it('changes its first year', async () => {
    show([chip]);
    await open(0);
    await act(async () => {
      fireEvent.change(screen.getByLabelText('From'), {
        target: {value: '1860'},
      });
      fireEvent.blur(screen.getByLabelText('From'));
    });
    expect(onChipsChange).toHaveBeenLastCalledWith([{...chip, from: 1860}]);
  });

  it('"entirely within these years"', async () => {
    show([chip]);
    await open(0);
    await act(async () => {
      fireEvent.click(screen.getByLabelText('entirely within these years'));
    });
    expect(onChipsChange).toHaveBeenCalledWith([{...chip, within: 'entirely'}]);
  });

  it('without open dates', async () => {
    show([chip]);
    await open(0);
    await act(async () => {
      fireEvent.click(
        screen.getByLabelText('Count open dates, such as “before 1887”')
      );
    });
    expect(onChipsChange).toHaveBeenCalledWith([{...chip, openDates: false}]);
  });

  it('without uncertain and approximate dates', async () => {
    show([chip]);
    await open(0);
    await act(async () => {
      fireEvent.click(
        screen.getByLabelText('Count uncertain (?) and approximate (~) dates')
      );
    });
    expect(onChipsChange).toHaveBeenCalledWith([
      {...chip, uncertainDates: false},
    ]);
  });
});

// Years before Christ in a date chip (spec of 2026-12-12).
describe('a date chip before Christ', () => {
  it('says the years with BCE', () => {
    show([date({from: -500, to: 100})]);
    expect(chipTexts()).toEqual(['Made 500 BCE–100']);
  });
});
