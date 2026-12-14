// The points of the places of creation (spec of 2026-12-14): the content
// folder's places.json, written by `npm run content`; empty for a site
// without a map. Read on the server only.
import points from '@p-322/content/current/places.json';

export const placePoints = points as unknown as Record<
  string,
  [number, number]
>;
