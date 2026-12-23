// What the time-and-place card asks the server (spec of 2026-12-14):
// /<locale>/objects/overview?<the search>[&list=<id>]. On a list's page the
// list's objects are read here and every count keeps to them (spec of
// 2026-12-16). The level comes from the search's
// place counts; then that level's steps. Answers with the places and their
// weighted points, the breadcrumb, the totals and the steps. No places file,
// no card. The browser keeps the answer for a minute. A chosen place is the
// floor of the map; the period and its division into centuries, decades
// and years come from the search's own counts per decade (both decided by
// the owner on 2026-12-14).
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
import {placesBelow, weightedPoint} from '@/lib/overview/centre';
import {divisions} from '@/lib/overview/divisions';
import {periodOf} from '@/lib/overview/steps';
import {listIdOf} from '@/lib/lists/list-scope';

// The database only where a list is asked for: the search page itself needs
// none.
async function irisOfList(listId: number) {
  const {objectList} = await import('@p-322/database');
  return objectList.irisOfList(listId);
}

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
    if (key === 'list') continue;
    const values = url.searchParams.getAll(key);
    searchParams[key] = values.length === 1 ? values[0] : values;
  }
  const chips = chipsFromSearchParams(searchParams);
  // On a list's page, every count keeps to the list (spec of 2026-12-16).
  const listId = listIdOf(url.searchParams);
  const inList =
    listId !== undefined ? {objectIds: await irisOfList(listId)} : {};

  const places0 = await heritageObjects.overviewPlaces({
    locale,
    chips,
    ...inList,
  });
  const {total, located, paths} = places0;
  const decades = places0.decades ?? [];
  const floor = placeFloor(chips);
  const {level, places} = mapLevel({located, paths, floor});
  const outside = outsidePaths(floor, paths);
  // The period runs, where the date chip leaves it open, from the search's
  // first dated decade to its last, not past this year.
  const thisYear = new Date().getFullYear();
  const dated = decades.filter(d => d.count > 0).map(d => d.year);
  const period = periodOf(
    chips,
    dated.length > 0
      ? {
          from: Math.min(...dated),
          to: Math.min(thisYear, Math.max(...dated) + 9),
        }
      : {from: thisYear, to: thisYear}
  );
  const parts = divisions({period, decades});
  const yearPart = dated.length > 0 ? parts.find(p => p.step === 1) : undefined;
  // Zoomed in on a place with nothing below it, the map draws that place:
  // its counts come from the level above (owner, 2026-12-15).
  const onItself =
    level !== null && places.length === 1 && places[0].path === level;
  const stepsLevel = onItself
    ? level.includes('|')
      ? level.slice(0, level.lastIndexOf('|'))
      : null
    : level;
  const steps = await heritageObjects.overviewSteps({
    locale,
    chips,
    level: stepsLevel,
    ...inList,
    ...(outside.length > 0 ? {outside} : {}),
    ...(yearPart ? {years: {from: yearPart.from, to: yearPart.to}} : {}),
    ...(dated.length > 0 ? {period} : {}),
  });

  const counts = new Map(paths.map(p => [p.path, p.count]));
  const below = placesBelow(counts.keys());
  const drawn = places
    .map(p => ({
      path: p.path,
      name: p.path.split('|').pop()!,
      point: weightedPoint(p.path, counts, placePoints, below),
      hasChildren: below.has(p.path),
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
      millennia: steps.millennia ?? [],
      outsidePeriod: steps.outsidePeriod ?? {before: 0, after: 0, noYear: 0},
      period,
      parts,
      elsewhere:
        floor === null
          ? null
          : {count: steps.elsewhere ?? 0, name: floor.split('|').pop()!},
    },
    {headers}
  );
}
