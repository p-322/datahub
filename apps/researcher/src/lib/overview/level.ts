// The level the map draws (spec of 2026-12-14): the places one level below
// the deepest place that still holds every located object of the search.
// "Natural Features" and "Historical Entities" are no places: not drawn at
// the top, though the map goes inside them when they are the search.
// A chosen place is the floor (owner, 2026-12-14): the map does not go above
// it, and the other places its objects were also made in stay off the map.
import type {Chip, TermChip} from '@p-322/api/src/search-chips/chips';

export interface PlaceCount {
  path: string;
  count: number;
}

export const noPlaces = ['Natural Features', 'Historical Entities'];

const depth = (path: string) => path.split('|').length;

export function childrenOf(
  level: string | null,
  paths: PlaceCount[]
): PlaceCount[] {
  return level === null
    ? paths.filter(p => !p.path.includes('|'))
    : paths.filter(
        p =>
          p.path.startsWith(`${level}|`) && depth(p.path) === depth(level) + 1
      );
}

const parentOf = (path: string): string | null =>
  path.includes('|') ? path.slice(0, path.lastIndexOf('|')) : null;

const commonPlace = (a: string, b: string): string | null => {
  const x = a.split('|');
  const y = b.split('|');
  let i = 0;
  while (i < x.length && i < y.length && x[i] === y[i]) i++;
  return i === 0 ? null : x.slice(0, i).join('|');
};

// The smallest place that holds every chosen place: only where the search
// must find them, so not with an "is not" place or with an "or" anywhere.
export function placeFloor(chips: Chip[]): string | null {
  if (chips.some((c, i) => i > 0 && c.join === 'or')) return null;
  const ids = chips
    .filter(
      (c): c is TermChip =>
        c.kind === 'term' && c.facet === 'locations' && !c.negated
    )
    .flatMap(c => c.terms.map(t => t.id));
  if (ids.length === 0) return null;
  return ids.reduce<string | null>(
    (floor, id) => (floor === null ? null : commonPlace(floor, id)),
    ids[0]
  );
}

// The paths beside the floor's chain, one per branch: an object with one of
// them was also made outside the chosen place.
export function outsidePaths(
  floor: string | null,
  paths: PlaceCount[]
): string[] {
  if (floor === null) return [];
  const chain = floor.split('|');
  const outside: string[] = [];
  for (let i = 0; i < chain.length; i++) {
    const parent = i === 0 ? null : chain.slice(0, i).join('|');
    const own = chain.slice(0, i + 1).join('|');
    for (const p of childrenOf(parent, paths)) {
      if (p.path !== own) outside.push(p.path);
    }
  }
  return outside;
}

export function mapLevel({
  located,
  paths: allPaths,
  floor = null,
}: {
  located: number;
  paths: PlaceCount[];
  floor?: string | null;
}): {level: string | null; places: PlaceCount[]} {
  // With a floor, only the chosen place and what lies under it count, and
  // the map starts just above it.
  const floorCount =
    floor === null ? 0 : allPaths.find(p => p.path === floor)?.count ?? 0;
  const useFloor = floor !== null && floorCount > 0;
  const paths: PlaceCount[] = useFloor
    ? allPaths.filter(p => p.path === floor || p.path.startsWith(`${floor}|`))
    : allPaths;
  let level: string | null = useFloor ? parentOf(floor!) : null;
  let total = useFloor ? floorCount : located;
  for (;;) {
    const all: PlaceCount[] = childrenOf(level, paths);
    const places: PlaceCount[] =
      level === null ? all.filter(p => !noPlaces.includes(p.path)) : all;
    // At the top, the objects in the branches that are no places do not
    // keep the map from going down.
    const holding: number =
      level === null
        ? total -
          all
            .filter(p => noPlaces.includes(p.path))
            .reduce((a, p) => a + p.count, 0)
        : total;
    const only: PlaceCount | undefined =
      places.length === 1 ? places[0] : undefined;
    const single: PlaceCount | undefined =
      all.length === 1 ? all[0] : undefined;
    const next: PlaceCount | undefined =
      only && only.count >= holding && holding > 0
        ? only
        : single && single.count >= total && total > 0
          ? single
          : undefined;
    // The chosen place with nothing below it: zoomed in on itself (owner,
    // 2026-12-15).
    if (
      useFloor &&
      next &&
      next.path === floor &&
      !childrenOf(next.path, paths).length
    ) {
      return {level: floor, places: [next]};
    }
    if (!next || !childrenOf(next.path, paths).length) {
      if (next && level === null && places.length === 0) {
        return {level: next.path, places: []};
      }
      return {level, places};
    }
    level = next.path;
    total = next.count;
  }
}
