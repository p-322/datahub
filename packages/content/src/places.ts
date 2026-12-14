import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';

// The places of creation and their points, for the map in the results'
// overview (spec of 2026-12-14): `places.json` in a content folder, one
// [latitude, longitude] per place path as the index holds it. Optional: a
// site without it has no map.

export const placesFile = 'places.json';

const isPoint = (value: unknown) =>
  Array.isArray(value) &&
  value.length === 2 &&
  typeof value[0] === 'number' &&
  typeof value[1] === 'number' &&
  value[0] >= -90 &&
  value[0] <= 90 &&
  value[1] >= -180 &&
  value[1] <= 180;

// One sentence per place whose point is not a latitude and a longitude.
export function checkPlaces(value: unknown): string[] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return [`${placesFile} must hold one [latitude, longitude] per place.`];
  }
  return Object.entries(value)
    .filter(([, point]) => !isPoint(point))
    .map(
      ([place]) =>
        `${placesFile}: "${place}" needs [latitude, longitude], latitude from -90 to 90 and longitude from -180 to 180.`
    );
}

// The file the application imports: the folder's own, or an empty one, so
// the import works for every site.
export function placesFileContent(folder: string): string {
  const file = join(folder, placesFile);
  return existsSync(file) ? readFileSync(file, 'utf-8') : '{}\n';
}
