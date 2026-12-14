// The box the zoomed map fits (owner, 2026-12-14, evening): the places'
// spread plus 15% on each side, at least half a degree; the whole box at
// least 3 by 2 degrees. Longitudes are taken round the shortest way, so
// places on both sides of the 180th meridian give a narrow box; `middle` is
// the longitude the map turns to, and west and east may run past 180.
// Points are [latitude, longitude].

export interface ZoomBox {
  west: number;
  east: number;
  south: number;
  north: number;
  middle: number;
}

const spreadShare = 0.15;
const minimumPad = 0.5;
const minimumWidth = 3;
const minimumHeight = 2;

export function zoomBox(points: [number, number][]): ZoomBox {
  const lats = points.map(p => p[0]);
  // Start the longitudes after the widest gap between them, so the
  // narrowest arc that holds them all is a plain interval.
  const lons = points.map(p => p[1]).sort((a, b) => a - b);
  let gapAfter = lons.length - 1;
  let widest = lons[0] + 360 - lons[lons.length - 1];
  for (let i = 0; i < lons.length - 1; i++) {
    if (lons[i + 1] - lons[i] > widest) {
      widest = lons[i + 1] - lons[i];
      gapAfter = i;
    }
  }
  const start = lons[(gapAfter + 1) % lons.length];
  const unwrapped = lons.map(l => (l < start ? l + 360 : l));
  let west = Math.min(...unwrapped);
  let east = Math.max(...unwrapped);
  let south = Math.min(...lats);
  let north = Math.max(...lats);

  const padLon = Math.max(minimumPad, (east - west) * spreadShare);
  const padLat = Math.max(minimumPad, (north - south) * spreadShare);
  west -= padLon;
  east += padLon;
  south -= padLat;
  north += padLat;
  if (east - west < minimumWidth) {
    const grow = (minimumWidth - (east - west)) / 2;
    west -= grow;
    east += grow;
  }
  if (north - south < minimumHeight) {
    const grow = (minimumHeight - (north - south)) / 2;
    south -= grow;
    north += grow;
  }
  const middle = (west + east) / 2;
  return {
    west,
    east,
    south,
    north,
    middle: middle > 180 ? middle - 360 : middle,
  };
}
