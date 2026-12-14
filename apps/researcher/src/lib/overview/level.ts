// The level the map draws (spec of 2026-12-14): the places one level below
// the deepest place that still holds every located object of the search.
// "Natural Features" and "Historical Entities" are no places: not drawn at
// the top, though the map goes inside them when they are the search.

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

export function mapLevel({
  located,
  paths,
}: {
  located: number;
  paths: PlaceCount[];
}): {level: string | null; places: PlaceCount[]} {
  let level: string | null = null;
  let total = located;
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
