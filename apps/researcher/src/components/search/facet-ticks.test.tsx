/**
 * @jest-environment jsdom
 */
import {afterEach, describe, expect, it} from '@jest/globals';
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import {useEffect} from 'react';
import {Chip, chipsFromParam} from '@p-322/api';
import type {ChipTerm} from '@p-322/api/src/search-chips/chips';
import {useListStore} from '@p-322/list-store';
import {TreeFacet} from '@p-322/ui/list/tree-facet';
import messages from '@/messages/en/messages.json';
import {filtersFromChips} from '@/lib/search-chips';
import {ChipFacetTicks, ChipsListProvider} from './connected';
import {TextDecoder, TextEncoder} from 'node:util';

// Browsers have these; jsdom does not. The chips go into the address coded
// with them.
Object.assign(globalThis, {TextEncoder, TextDecoder});

// The facet tree and its window show what the chips hold (decided by the
// owner on 2026-12-09, request 5 of the offer): a term of a chip is ticked,
// the terms below it are ticked with it, unticking one of those leaves it
// out of the chip, and "Selected filters" lists the chips.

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
const chains = [
  'Americas',
  'Americas|Latin America and the Caribbean',
  'Americas|Latin America and the Caribbean|South America',
  suriname.id,
  paramaribo.id,
  'Asia',
  'Asia|South-eastern Asia',
  indonesia.id,
];

const place = (
  term: ChipTerm,
  options: {excluded?: ChipTerm[]; negated?: boolean} = {}
): Chip => ({
  kind: 'term',
  facet: 'locations',
  terms: [{...term, excluded: options.excluded ?? []}],
  match: 'any',
  join: 'and',
  negated: options.negated ?? false,
});

let currentQ: () => unknown = () => undefined;

function Seed({chips}: {chips: Chip[]}) {
  const setNewData = useListStore(s => s.setNewData);
  const q = useListStore(s => s.selectedFilters.q);
  currentQ = () => q;
  useEffect(() => {
    setNewData({
      totalCount: 100,
      offset: 0,
      limit: 24,
      query: '',
      selectedFilters: filtersFromChips(chips),
    } as never);
  }, [chips, setNewData]);
  return null;
}

afterEach(cleanup);

async function show(chips: Chip[], inResults: string[] = chains) {
  const result = render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ChipsListProvider
        baseUrl="/objects"
        defaultSortBy="relevance"
        defaultLimit={24}
      >
        <Seed chips={chips} />
        <ChipFacetTicks>
          <TreeFacet
            title="Place made"
            filterKey="locations"
            filters={inResults.map(id => ({id, name: id, totalCount: 10}))}
          />
        </ChipFacetTicks>
      </ChipsListProvider>
    </NextIntlClientProvider>
  );
  await act(async () => {
    fireEvent.click(screen.getByText('More').closest('button')!);
  });
  // Open every branch, so each term has its row.
  for (const name of [
    'Americas',
    'Latin America and the Caribbean',
    'South America',
    'Suriname',
    'Asia',
    'South-eastern Asia',
  ]) {
    const button = screen.queryByRole('button', {
      name: `Show what is under ${name}`,
    });
    if (button) {
      await act(async () => {
        fireEvent.click(button);
      });
    }
  }
  return result.baseElement;
}

// Every checkbox for a term, in the sidebar and in the window alike.
const boxes = (root: Element, term: ChipTerm) =>
  Array.from(
    root.querySelectorAll<HTMLInputElement>(
      `input[type="checkbox"][value="${term.id}"]`
    )
  );

const tickOf = (root: Element, term: ChipTerm) => {
  const all = boxes(root, term);
  expect(all.length).toBeGreaterThan(0);
  const ticks = new Set(all.map(b => b.getAttribute('data-tick')));
  const checked = new Set(all.map(b => b.checked));
  expect(ticks.size).toBe(1);
  expect(checked.size).toBe(1);
  return {tick: [...ticks][0], checked: [...checked][0]};
};

describe('the facet tree', () => {
  it('ticks a term of a chip, and the terms below it with it', async () => {
    const root = await show([place(suriname)]);
    expect(tickOf(root, suriname)).toEqual({tick: 'ticked', checked: true});
    expect(tickOf(root, paramaribo)).toEqual({tick: 'covered', checked: true});
    expect(tickOf(root, indonesia)).toEqual({tick: 'none', checked: false});
  });

  it('shows a term left out of the chip unticked', async () => {
    const root = await show([place(suriname, {excluded: [paramaribo]})]);
    expect(tickOf(root, paramaribo)).toEqual({
      tick: 'excluded',
      checked: false,
    });
  });

  it('shows a term of an "is not" chip struck through, unticked', async () => {
    const root = await show([place(indonesia, {negated: true})]);
    expect(tickOf(root, indonesia)).toEqual({tick: 'struck', checked: false});
  });

  it('unticking a term below one leaves it out of the chip', async () => {
    const root = await show([place(suriname)]);
    const box = boxes(root, paramaribo).pop()!;
    await act(async () => {
      fireEvent.click(box);
    });
    expect(chipsFromParam(currentQ() as string)).toEqual([
      place(suriname, {excluded: [paramaribo]}),
    ]);
  });

  it('ticking a term adds it to the chip of its facet', async () => {
    const root = await show([place(suriname)]);
    const box = boxes(root, indonesia).pop()!;
    await act(async () => {
      fireEvent.click(box);
    });
    expect(chipsFromParam(currentQ() as string)).toEqual([
      {
        ...place(suriname),
        terms: [
          {...suriname, excluded: []},
          {...indonesia, excluded: []},
        ],
      },
    ]);
  });
});

// Reported by the owner on 2026-12-10: a term left out of a chip vanished
// from the tree, because the results no longer hold its objects and the
// tree is built from the counts over the results. The tree keeps it.
describe('a term the results no longer hold', () => {
  const without = (...gone: string[]) => chains.filter(c => !gone.includes(c));

  it('left out of a chip, stays in the tree, unticked and without a count', async () => {
    const root = await show(
      [place(suriname, {excluded: [paramaribo]})],
      without(paramaribo.id)
    );
    expect(tickOf(root, paramaribo)).toEqual({
      tick: 'excluded',
      checked: false,
    });
    const row = boxes(root, paramaribo).pop()!.closest('label')!;
    expect(row.textContent).not.toMatch(/\d/);
  });

  it('of an "is not" chip, stays in the tree, struck through', async () => {
    const root = await show(
      [place(indonesia, {negated: true})],
      without(indonesia.id)
    );
    expect(tickOf(root, indonesia)).toEqual({tick: 'struck', checked: false});
  });

  it('ticking it again takes it back into the chip', async () => {
    const root = await show(
      [place(suriname, {excluded: [paramaribo]})],
      without(paramaribo.id)
    );
    await act(async () => {
      fireEvent.click(boxes(root, paramaribo).pop()!);
    });
    expect(chipsFromParam(currentQ() as string)).toEqual([place(suriname)]);
  });
});

describe('"Selected filters" in the window', () => {
  it('lists the chip of the facet, as the chip says it', async () => {
    await show([place(suriname, {excluded: [paramaribo]})]);
    expect(
      screen.getAllByTestId('selectedFilter').map(b => b.textContent?.trim())
    ).toEqual(['Place made: Suriname, without Distrikt Paramaribo']);
  });

  it('its cross removes the chip', async () => {
    await show([place(suriname), place(indonesia, {negated: true})]);
    const badge = screen.getAllByTestId('selectedFilter')[0];
    await act(async () => {
      fireEvent.click(badge.querySelector('button')!);
    });
    expect(chipsFromParam(currentQ() as string)).toEqual([
      place(indonesia, {negated: true}),
    ]);
  });
});
