'use client';

// The map of the time-and-place card (spec of 2026-12-14): country outlines
// in the Equal Earth projection at every zoom level (decided by the owner on
// 2026-12-14: continents at their true relative size), and a circle per place
// sized by its objects, in the customer's accent (decided by the owner on
// 2026-12-14). With "this period only", each place's circles of one and two
// steps back are drawn under it at 50% and 25%, in the blue-greys (owner,
// 2026-12-15: green only for the current step), so places fade out rather
// than blink off (owner, 2026-12-14). The outlines are world-atlas, shipped with the site
// in public/maps; the detailed ones are fetched only when zoomed in.
import {useEffect, useMemo, useState} from 'react';
import {geoEqualEarth, geoPath} from 'd3-geo';
import {feature} from 'topojson-client';
import type {Topology, GeometryCollection} from 'topojson-specification';
import type {Feature, Geometry} from 'geojson';
import {chooseLabels} from '@/lib/overview/labels';
import {zoomBox} from '@/lib/overview/zoom-box';

type Outlines = Feature<Geometry>[];
const cache = new Map<string, Promise<Outlines>>();

function outlines(detail: '110m' | '50m'): Promise<Outlines> {
  if (!cache.has(detail)) {
    cache.set(
      detail,
      fetch(`/maps/countries-${detail}.json`)
        .then(r => r.json() as Promise<Topology>)
        .then(
          world =>
            (
              feature(
                world,
                world.objects.countries as GeometryCollection
              ) as unknown as {features: Outlines}
            ).features
        )
    );
  }
  return cache.get(detail)!;
}

export interface MapPlace {
  path: string;
  name: string;
  point: [number, number];
  count: number;
  // The counts one and two steps back, drawn fading under the circle.
  trail?: number[];
}

const sizes = {
  full: {width: 520, height: 290, maxR: 26, labels: 9},
  mini: {width: 132, height: 66, maxR: 9, labels: 0},
};

export function PlaceTimeMap({
  places,
  max,
  onPick,
  label,
  zoomed = false,
  size = 'full',
  describe = (place: MapPlace) => `${place.name}: ${place.count}`,
}: {
  places: MapPlace[];
  // The largest count over the whole period, so the scale stays put.
  max: number;
  onPick: (path: string) => void;
  label: string;
  zoomed?: boolean;
  size?: 'full' | 'mini';
  describe?: (place: MapPlace) => string;
}) {
  const {width, height, maxR, labels} = sizes[size];
  const [land, setLand] = useState<Outlines>([]);
  useEffect(() => {
    let current = true;
    outlines(zoomed && size === 'full' ? '50m' : '110m').then(o => {
      if (current) setLand(o);
    });
    return () => {
      current = false;
    };
  }, [zoomed, size]);

  // The projection depends on where the places are, not on their counts, so
  // the map holds still while the slider moves.
  const pointsKey = places.map(p => p.point.join(',')).join(';');
  const projection = useMemo(() => {
    const p = geoEqualEarth();
    if (!zoomed || places.length === 0) {
      return p.fitExtent(
        [
          [4, 4],
          [width - 4, height - 4],
        ],
        {type: 'Sphere'}
      );
    }
    // The places' box (zoom-box.ts): their spread plus 15%, at least half
    // a degree a side and 3 by 2 degrees in all.
    const box = zoomBox(places.map(x => x.point));
    return p.rotate([-box.middle, 0]).fitExtent(
      [
        [16, 18],
        [width - 16, height - 12],
      ],
      {
        type: 'MultiPoint',
        // All four corners and the middles of the edges: in Equal Earth
        // the box's edges curve, so two corners alone can cut a side off.
        coordinates: [
          [box.west, box.south],
          [box.middle, box.south],
          [box.east, box.south],
          [box.east, box.north],
          [box.middle, box.north],
          [box.west, box.north],
        ],
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointsKey, zoomed, width, height]);
  const path = useMemo(() => geoPath(projection), [projection]);

  const r = (count: number) =>
    count <= 0 ? 0 : Math.max(2, Math.sqrt(count / Math.max(1, max)) * maxR);
  const circles = places
    .map(place => {
      const [x, y] = projection([place.point[1], place.point[0]]) ?? [0, 0];
      return {...place, x, y, r: r(place.count)};
    })
    .filter(c => c.r > 0)
    .sort((a, b) => b.r - a.r);
  const ghosts = places.flatMap(place => {
    const [x, y] = projection([place.point[1], place.point[0]]) ?? [0, 0];
    return (place.trail ?? []).map((count, k) => ({
      key: `${place.path}|${k}`,
      x,
      y,
      r: r(count),
      opacity: k === 0 ? 0.5 : 0.25,
    }));
  });
  const named = chooseLabels(
    circles.map(c => ({
      ...c,
      name: c.name
        .replace(/^(Provinsi|Propinsi|Kabupaten) /, '')
        .replace(/ Province$/, ''),
    })),
    {max: labels, width, height, charWidth: 6.3}
  );

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto rounded"
      role="img"
      aria-label={label}
    >
      <rect width={width} height={height} className="fill-neutral-50" />
      {/* Land a step darker than the sea, borders in a mid blue-grey: the
          lighter pair was too faint to see the borders (owner, 2026-12-14). */}
      <g className="fill-ink-200 stroke-ink-400" strokeWidth={0.5}>
        {land.map((f, i) => (
          <path key={i} d={path(f) ?? undefined} />
        ))}
      </g>
      <g aria-hidden="true" className="pointer-events-none">
        {ghosts.map(g => (
          <circle
            key={g.key}
            cx={g.x}
            cy={g.y}
            r={g.r}
            opacity={g.r > 0 ? g.opacity : 0}
            className="fill-ink-400 stroke-ink-600 motion-safe:transition-[r,opacity] motion-safe:duration-300"
            fillOpacity={0.55}
          />
        ))}
      </g>
      <g>
        {circles.map(c =>
          size === 'mini' ? (
            <circle
              key={c.path}
              cx={c.x}
              cy={c.y}
              r={c.r}
              className="fill-accent-600 stroke-accent-700"
              fillOpacity={0.45}
            />
          ) : (
            <g
              key={c.path}
              role="button"
              tabIndex={0}
              aria-label={describe(c)}
              onClick={() => onPick(c.path)}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPick(c.path);
                }
              }}
              className="cursor-pointer focus:outline-none [&:focus-visible>circle]:stroke-sky-700 [&:focus-visible>circle]:stroke-2"
            >
              <title>{describe(c)}</title>
              <circle
                cx={c.x}
                cy={c.y}
                r={c.r}
                className="fill-accent-600 stroke-accent-700 motion-safe:transition-[r] motion-safe:duration-300 hover:fill-accent-700"
                fillOpacity={0.45}
              />
            </g>
          )
        )}
      </g>
      <g aria-hidden="true">
        {named.map(c => (
          <text
            key={c.path}
            x={c.labelX}
            y={c.labelY}
            textAnchor="middle"
            className="fill-ink-700 stroke-neutral-50 text-[11px] font-medium"
            strokeWidth={3}
            paintOrder="stroke"
          >
            {c.name}
          </text>
        ))}
      </g>
    </svg>
  );
}
