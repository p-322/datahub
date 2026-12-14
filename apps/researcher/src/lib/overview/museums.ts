// The museums of the card (owner, 2026-12-14): every museum of the search,
// largest over the whole period first, in that order for the whole period;
// from seven on, the five largest and "Overige musea" with the rest (built
// now: more museums are expected next year).

export interface MuseumRow {
  // Null for "Overige musea".
  name: string | null;
  others: boolean;
  count: number;
}

const shownAll = 6;
const shownFirst = 5;

export function museumRows(
  totals: Record<string, number>,
  step: Record<string, number>
): MuseumRow[] {
  const order = Object.entries(totals)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name]) => name);
  const row = (name: string): MuseumRow => ({
    name,
    others: false,
    count: step[name] ?? 0,
  });
  if (order.length <= shownAll) return order.map(row);
  return [
    ...order.slice(0, shownFirst).map(row),
    {
      name: null,
      others: true,
      count: order
        .slice(shownFirst)
        .reduce((sum, name) => sum + (step[name] ?? 0), 0),
    },
  ];
}
