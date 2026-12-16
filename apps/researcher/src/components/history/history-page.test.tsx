/**
 * @jest-environment jsdom
 */
import {afterEach, beforeEach, describe, expect, it} from '@jest/globals';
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
import {HistoryPage} from './history-page';
import {encodeRouteSegment} from '@/lib/clerk-route-segment-transformer';

// The back link reads this tab's trail and uses the router (canvas board
// 23). The global jest, hoisted above the imports.
jest.mock('next/navigation', () => ({
  useRouter: () => ({back: () => {}}),
  usePathname: () => '/en/history',
  useSearchParams: () => new URLSearchParams(''),
  useParams: () => ({}),
}));

// Request 14 (spec of 2026-12-16; canvas screens 18 and 19): the page of
// the objects visited, kept in this browser. Off by default; a list like the
// browser's own history, grouped by day, today open and earlier days closed.

const key = 'datahub.history.v1:test';
const at = (d: number, h: number, m: number) =>
  new Date(2026, 11, d, h, m).toISOString();
const object = (n: number, visitedAt: string) => ({
  id: `https://example.org/id/${n}`,
  name: `Object ${n}`,
  publisher: 'Wereldmuseum',
  identifier: `TM-${n}`,
  visitedAt,
});

function store(value: unknown) {
  window.localStorage.setItem(key, JSON.stringify(value));
}
const stored = () => JSON.parse(window.localStorage.getItem(key)!);

function show() {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <HistoryPage storageKey={key} now={new Date(2026, 11, 16, 12, 0)} />
    </NextIntlClientProvider>
  );
}
const toggle = () =>
  screen.getByRole('switch', {
    name: 'Keep the objects I view in this browser',
  });

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe('the history page, off', () => {
  it('explains, and shows the switch off and no list', () => {
    show();
    expect(
      screen.getByRole('heading', {level: 1, name: 'History'})
    ).toBeTruthy();
    expect(toggle().getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByRole('button', {name: 'Clear all'})).toBeNull();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });

  it('switching on keeps it on, in this browser', async () => {
    show();
    await act(async () => {
      fireEvent.click(toggle());
    });
    expect(toggle().getAttribute('aria-checked')).toBe('true');
    expect(stored()).toEqual({on: true, objects: []});
  });
});

describe('the history page, on', () => {
  beforeEach(() =>
    store({
      on: true,
      objects: [
        object(1, at(16, 9, 28)),
        object(2, at(16, 8, 40)),
        object(3, at(15, 20, 5)),
        object(4, at(11, 12, 0)),
      ],
    })
  );

  it('counts the objects and says they live in this browser only', () => {
    show();
    expect(screen.getByText('4 objects')).toBeTruthy();
    expect(screen.getByText(/only in this browser/)).toBeTruthy();
  });

  it('lists today open, with the date and time of each visit', () => {
    show();
    const today = screen.getByRole('button', {name: /^Today/});
    expect(today.getAttribute('aria-expanded')).toBe('true');
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('09:28');
    expect(rows[0].textContent).toContain('2026');
    expect(
      within(rows[0]).getByRole('link', {name: 'Object 1'}).getAttribute('href')
      // The object's address as the results' cards make it.
    ).toBe(`/en/objects/${encodeRouteSegment('https://example.org/id/1')}`);
    expect(rows[0].textContent).toContain('Wereldmuseum');
    expect(rows[0].textContent).toContain('TM-1');
  });

  it('keeps every earlier day closed until it is opened', async () => {
    show();
    const days = screen.getAllByRole('button', {expanded: false});
    expect(days.map(d => d.textContent)).toEqual([
      expect.stringMatching(
        /Tuesday,? (15 December|December 15),? 2026.*1 object/
      ),
      expect.stringMatching(
        /Friday,? (11 December|December 11),? 2026.*1 object/
      ),
    ]);
    await act(async () => {
      fireEvent.click(days[0]);
    });
    expect(days[0].getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('removes one object', async () => {
    show();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {name: 'Remove Object 1 from your history'})
      );
    });
    expect(screen.queryByRole('link', {name: 'Object 1'})).toBeNull();
    expect(stored().objects.map((o: {name: string}) => o.name)).toEqual([
      'Object 2',
      'Object 3',
      'Object 4',
    ]);
  });

  it('clears all after asking once, and stays on', async () => {
    show();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', {name: 'Clear all'}));
    });
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Clear 4 objects?')).toBeTruthy();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', {name: 'Clear'}));
    });
    expect(stored()).toEqual({on: true, objects: []});
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });

  it('switching off asks whether to keep the objects', async () => {
    show();
    await act(async () => {
      fireEvent.click(toggle());
    });
    const dialog = screen.getByRole('dialog', {name: 'Turn off history'});
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', {name: 'Keep'}));
    });
    expect(toggle().getAttribute('aria-checked')).toBe('false');
    expect(stored().on).toBe(false);
    expect(stored().objects).toHaveLength(4);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('or clears them', async () => {
    show();
    await act(async () => {
      fireEvent.click(toggle());
    });
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', {name: 'Clear'})
      );
    });
    expect(stored()).toEqual({on: false, objects: []});
  });
});

describe('a browser that keeps nothing', () => {
  it('says so, and shows no switch and no list', () => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error('SecurityError');
    };
    try {
      show();
      expect(
        screen.getByText(/does not let us keep anything here/)
      ).toBeTruthy();
      expect(screen.queryByRole('switch')).toBeNull();
    } finally {
      Storage.prototype.setItem = setItem;
    }
  });
});
