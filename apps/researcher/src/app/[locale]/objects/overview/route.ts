// What the time-and-place card asks the server (spec of 2026-12-14):
// /<locale>/objects/overview?<the search>. The level comes from the search's
// place counts; then that level's steps. Answers with the places and their
// weighted points, the breadcrumb, the totals and the steps. No places file,
// no card. The browser keeps the answer for a minute. A chosen place is the
// floor of the map; ?yearsFrom= is where the page's scale steps by year
// (both decided by the owner on 2026-12-14).
import heritageObjects from '@/lib/heritage-objects-instance';
import {chipsFromSearchParams, SearchParams} from '@/lib/search-chips';
import {placePoints} from '@/lib/overview/place-points';
import {
  childrenOf,
  mapLevel,
  noPlaces,
  outsidePaths,
  placeFloor,
} from '@/lib/overview/level';
import {weightedPoint} from '@/lib/overview/centre';

export const dynamic = 'force-dynamic';

const headers = {'Cache-Control': 'private, max-age=60'};

export async function GET(
  request: Request,
  {params}: {params: {locale: string}}
) {
  if (Object.keys(placePoints).length === 0) {
    return Response.json({available: false}, {headers});
  }
  const locale = params.locale === 'nl' ? 'nl' : 'en';
  const url = new URL(request.url);
  const searchParams: SearchParams = {};
  for (const key of new Set(url.searchParams.keys())) {
    const values = url.searchParams.getAll(key);
    searchParams[key] = values.length === 1 ? values[0] : values;
  }
  const chips = chipsFromSearchParams(searchParams);

  const {total, located, paths} = await heritageObjects.overviewPlaces({
    locale,
    chips,
  });
  const floor = placeFloor(chips);
  const {level, places} = mapLevel({located, paths, floor});
  const outside = outsidePaths(floor, paths);
  const yearsFrom = Number(url.searchParams.get('yearsFrom') ?? NaN);
  const steps = await heritageObjects.overviewSteps({
    locale,
    chips,
    level,
    ...(outside.length > 0 ? {outside} : {}),
    ...(Number.isInteger(yearsFrom) ? {yearsFrom} : {}),
  });

  const counts = new Map(paths.map(p => [p.path, p.count]));
  const drawn = places
    .map(p => ({
      path: p.path,
      name: p.path.split('|').pop()!,
      point: weightedPoint(p.path, counts, placePoints),
      hasChildren: childrenOf(p.path, paths).length > 0,
      count: p.count,
    }))
    .filter(p => p.point !== undefined);
  const withoutPoint = places
    .filter(p => !drawn.some(d => d.path === p.path))
    .reduce((sum, p) => sum + p.count, 0);
  const hidden =
    level === null
      ? childrenOf(null, paths)
          .filter(p => noPlaces.includes(p.path))
          .reduce((sum, p) => sum + p.count, 0)
      : 0;

  const segments = level === null ? [] : level.split('|');
  return Response.json(
    {
      available: true,
      level,
      trail: segments.map((name, i) => ({
        path: segments.slice(0, i + 1).join('|'),
        name,
      })),
      total,
      located,
      notOnMap: total - located + withoutPoint + hidden,
      places: drawn.map(({path, name, point, hasChildren}) => ({
        path,
        name,
        point,
        hasChildren,
      })),
      decades: steps.decades,
      centuries: steps.centuries,
      years: steps.years ?? [],
      elsewhere:
        floor === null
          ? null
          : {count: steps.elsewhere ?? 0, name: floor.split('|').pop()!},
    },
    {headers}
  );
}
