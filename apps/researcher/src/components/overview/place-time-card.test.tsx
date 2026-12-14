/**
 * @jest-environment jsdom
 */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import {NextIntlClientProvider} from 'next-intl';
import messages from '@/messages/en/messages.json';
import {buildDateScale} from '@/lib/date-scale';
import type {Chip} from '@p-322/api/src/search-chips/chips';

// The time-and-place card in band 3 (spec of 2026-12-14; canvas screens 13
// and 14). The map itself is drawn by PlaceTimeMap, a stand-in here: these
// tests check what the card hands it and everything around it.

jest.mock('./place-time-map', () => ({
  PlaceTimeMap: ({
    places,
    onPick,
  }: {
    places: {path: string; name: string; count: number}[];
    onPick: (path: string) => void;
  }) => (
    <div data-testid="map">
      {places.map(p => (
        <button key={p.path} type="button" onClick={() => onPick(p.path)}>
          {`${p.name}: ${p.count}`}
        </button>
      ))}
    </div>
  ),
}));

// eslint-disable-next-line import/first
import {PlaceTimeCard, FoldedPlaceTime} from './place-time-card';

const scale = buildDateScale(
  [
    {year: 1000, count: 10},
    {year: 1800, count: 2000},
    {year: 1900, count: 4000},
  ],
  {endYear: 2026}
);
const step = (
  year: number,
  java: number,
  bali: number,
  museums: [string, number][]
) => ({
  year,
  count: java + bali,
  places: [
    {path: 'Asia|South-eastern Asia|Indonesia|Java', count: java},
    {path: 'Asia|South-eastern Asia|Indonesia|Provinsi Bali', count: bali},
  ].filter(p => p.count > 0),
  museums: museums.map(([name, count]) => ({name, count})),
});
const data = {
  available: true as const,
  level: 'Asia|South-eastern Asia|Indonesia',
  trail: [
    {path: 'Asia', name: 'Asia'},
    {path: 'Asia|South-eastern Asia', name: 'South-eastern Asia'},
    {path: 'Asia|South-eastern Asia|Indonesia', name: 'Indonesia'},
  ],
  total: 1200,
  located: 1000,
  notOnMap: 200,
  places: [
    {
      path: 'Asia|South-eastern Asia|Indonesia|Java',
      name: 'Java',
      point: [-7.5, 110] as [number, number],
      hasChildren: true,
    },
    {
      path: 'Asia|South-eastern Asia|Indonesia|Provinsi Bali',
      name: 'Provinsi Bali',
      point: [-8.4, 115.1] as [number, number],
      hasChildren: false,
    },
  ],
  decades: [
    step(1850, 10, 0, [['Wereldmuseum', 10]]),
    step(1860, 20, 5, [
      ['Wereldmuseum', 15],
      ['Museum Bronbeek', 10],
    ]),
    step(1880, 30, 15, [['Museum Bronbeek', 45]]),
  ],
  centuries: [],
};
const period: Chip = {
  kind: 'date',
  from: 1850,
  to: 1889,
  within: 'partly',
  openDates: true,
  uncertainDates: true,
  join: 'and',
  negated: false,
};
const indonesia: Chip = {
  kind: 'term',
  facet: 'locations',
  terms: [
    {
      id: 'Asia|South-eastern Asia|Indonesia',
      name: 'Indonesia',
      excluded: [],
    },
  ],
  match: 'any',
  join: 'and',
  negated: false,
};

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

function show(props: Partial<Parameters<typeof PlaceTimeCard>[0]> = {}) {
  const onChipsChange = jest.fn();
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <PlaceTimeCard
        data={data}
        scale={scale}
        chips={[period, indonesia]}
        onChipsChange={onChipsChange}
        {...props}
      />
    </NextIntlClientProvider>
  );
  return {onChipsChange};
}

const slider = () =>
  screen.getByRole('slider', {name: 'Period'}) as HTMLInputElement;
const museumRow = (name: string) =>
  screen.getByText(name).closest('[data-museum]')!;

describe('the card at its first step', () => {
  it('starts at the first step of the period, paused', () => {
    show();
    expect(slider().value).toBe('0');
    expect(slider().getAttribute('aria-valuetext')).toBe('1850–1859');
    expect(screen.getByRole('button', {name: 'Play'})).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Java: 10'})).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Provinsi Bali: 0'})).toBeTruthy();
  });

  it('says how many objects of the search fall in the period, and how many are not on the map', () => {
    show();
    expect(
      screen.getByText(
        (_, el) =>
          el?.textContent ===
          '80 of the 1,200 objects in your search fall in 1850–1889.'
      )
    ).toBeTruthy();
    expect(
      screen.getByText(
        '200 objects have no place of creation and are not on the map.'
      )
    ).toBeTruthy();
    expect(screen.getByText('On the map: 10 objects')).toBeTruthy();
  });

  it("lists every museum of the period, largest first, with this step's count", () => {
    show();
    const rows = screen.getAllByTestId('museum').map(r => r.textContent);
    expect(rows).toEqual(['Museum Bronbeek0', 'Wereldmuseum10']);
  });

  it('climbs back with the breadcrumb', () => {
    show();
    const trail = screen.getByRole('navigation', {name: 'Place'});
    expect(
      within(trail)
        .getAllByRole('button')
        .map(b => b.textContent)
    ).toEqual(['World', 'Asia', 'South-eastern Asia']);
    expect(within(trail).getByText('Indonesia')).toBeTruthy();
  });
});

describe('moving through time', () => {
  it('shows a step of its own, empty decades included', async () => {
    show();
    await act(async () => {
      fireEvent.change(slider(), {target: {value: '1'}});
    });
    expect(screen.getByRole('button', {name: 'Java: 20'})).toBeTruthy();
    await act(async () => {
      fireEvent.change(slider(), {target: {value: '2'}});
    });
    expect(slider().getAttribute('aria-valuetext')).toBe('1870–1879');
    expect(screen.getByRole('button', {name: 'Java: 0'})).toBeTruthy();
  });

  it('adds up to and including the step with the toggle', async () => {
    show();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {name: 'Up to and including this period'})
      );
      fireEvent.change(slider(), {target: {value: '3'}});
    });
    expect(screen.getByRole('button', {name: 'Java: 60'})).toBeTruthy();
    expect(slider().getAttribute('aria-valuetext')).toBe('1850–1889');
    const rows = screen.getAllByTestId('museum').map(r => r.textContent);
    expect(rows).toEqual(['Museum Bronbeek55', 'Wereldmuseum25']);
  });

  it('plays step by step, and pauses', async () => {
    jest.useFakeTimers();
    show();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Play'}));
    });
    expect(screen.getByRole('button', {name: 'Pause'})).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(700);
    });
    expect(slider().value).toBe('1');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Pause'}));
      jest.advanceTimersByTime(2000);
    });
    expect(slider().value).toBe('1');
  });

  it('stops at the last step, and starts again from the first', async () => {
    jest.useFakeTimers();
    show();
    await act(async () => {
      fireEvent.change(slider(), {target: {value: '3'}});
      fireEvent.click(screen.getByRole('button', {name: 'Play'}));
    });
    expect(slider().value).toBe('0');
    await act(async () => {
      jest.advanceTimersByTime(700 * 3);
    });
    expect(slider().value).toBe('3');
    expect(screen.getByRole('button', {name: 'Play'})).toBeTruthy();
  });

  it('pauses when the slider is dragged', async () => {
    jest.useFakeTimers();
    show();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Play'}));
      fireEvent.change(slider(), {target: {value: '2'}});
      jest.advanceTimersByTime(2000);
    });
    expect(slider().value).toBe('2');
    expect(screen.getByRole('button', {name: 'Play'})).toBeTruthy();
  });

  it('starts playing when opened from the folded play button', async () => {
    jest.useFakeTimers();
    show({autoPlay: true});
    await act(async () => {
      jest.advanceTimersByTime(700);
    });
    expect(slider().value).toBe('1');
  });
});

describe('clicking', () => {
  it('a place with places under it narrows the location chip to it', async () => {
    const {onChipsChange} = show();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Java: 10'}));
    });
    expect(onChipsChange).toHaveBeenCalledWith([
      period,
      {
        ...indonesia,
        terms: [
          {
            id: 'Asia|South-eastern Asia|Indonesia|Java',
            name: 'Java',
            excluded: [],
          },
        ],
      },
    ]);
  });

  it('a place with nothing under it changes nothing', async () => {
    const {onChipsChange} = show();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Provinsi Bali: 0'}));
    });
    expect(onChipsChange).not.toHaveBeenCalled();
  });

  it('a place adds a location chip when the search has none', async () => {
    const {onChipsChange} = show({chips: [period]});
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Java: 10'}));
    });
    expect(onChipsChange).toHaveBeenCalledWith([
      period,
      {
        kind: 'term',
        facet: 'locations',
        terms: [
          {
            id: 'Asia|South-eastern Asia|Indonesia|Java',
            name: 'Java',
            excluded: [],
          },
        ],
        match: 'any',
        join: 'and',
        negated: false,
      },
    ]);
  });

  it('"World" in the breadcrumb removes the location chip; a place sets it', async () => {
    const {onChipsChange} = show();
    const trail = screen.getByRole('navigation', {name: 'Place'});
    await act(async () => {
      fireEvent.click(within(trail).getByRole('button', {name: 'World'}));
    });
    expect(onChipsChange).toHaveBeenLastCalledWith([period]);
    await act(async () => {
      fireEvent.click(within(trail).getByRole('button', {name: 'Asia'}));
    });
    expect(onChipsChange).toHaveBeenLastCalledWith([
      period,
      {...indonesia, terms: [{id: 'Asia', name: 'Asia', excluded: []}]},
    ]);
  });

  it('a museum adds it as a chip', async () => {
    const {onChipsChange} = show();
    await act(async () => {
      fireEvent.click(
        within(museumRow('Wereldmuseum') as HTMLElement).getByRole('button')
      );
    });
    expect(onChipsChange).toHaveBeenCalledWith([
      period,
      indonesia,
      {
        kind: 'term',
        facet: 'publishers',
        terms: [{id: 'Wereldmuseum', name: 'Wereldmuseum', excluded: []}],
        match: 'any',
        join: 'and',
        negated: false,
      },
    ]);
  });
});

describe('nothing to place', () => {
  it('says so in a sentence instead of a map, and still lists the museums', () => {
    show({
      data: {
        ...data,
        located: 0,
        notOnMap: 1200,
        places: [],
        decades: [step(1850, 0, 0, [['Wereldmuseum', 7]])],
      },
    });
    expect(screen.queryByTestId('map')).toBeNull();
    expect(
      screen.getByText(
        'None of the 1,200 objects in your search has a place of creation, so there is nothing to put on the map.'
      )
    ).toBeTruthy();
    expect(screen.getAllByTestId('museum')).toHaveLength(1);
  });
});

describe('the folded line', () => {
  function folded() {
    const onOpen = jest.fn();
    const onPlay = jest.fn();
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <FoldedPlaceTime
          data={data}
          scale={scale}
          chips={[period, indonesia]}
          onOpen={onOpen}
          onPlay={onPlay}
        />
      </NextIntlClientProvider>
    );
    return {onOpen, onPlay};
  }

  it('shows the title, the period and how many objects are on the map', () => {
    folded();
    expect(
      screen.getByText('Where and when made, and which museum holds them')
    ).toBeTruthy();
    expect(screen.getByText('1850–1889 · 80 objects on the map')).toBeTruthy();
  });

  it('opens from the small map and from the title', async () => {
    const {onOpen, onPlay} = folded();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {
          name: 'Show the overview: where and when made',
        })
      );
    });
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onPlay).not.toHaveBeenCalled();
  });

  it('opens and plays from its play button', async () => {
    const {onPlay} = folded();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {name: 'Show the overview and play'})
      );
    });
    expect(onPlay).toHaveBeenCalledTimes(1);
  });
});
