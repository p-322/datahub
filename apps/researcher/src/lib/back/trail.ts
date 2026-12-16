// The pages visited in this tab, to go back to (spec of 2026-12-16; canvas
// board 23). Visiting a page adds it; the same page with another search or
// page number takes its place; coming back to the page below pops, so going
// back twice goes back twice. Kept in the tab's session storage: it
// survives a reload, and each tab has its own.

export type PageKind =
  | 'search'
  | 'list'
  | 'history'
  | 'community'
  | 'communities'
  | 'home'
  | 'object';

const kinds: PageKind[] = [
  'search',
  'list',
  'history',
  'community',
  'communities',
  'home',
  'object',
];

export interface TrailPage {
  // Path and search, as in the address bar, without the host.
  url: string;
  kind: PageKind;
  name?: string;
  // The address of the page visited just before this one in the tab.
  from?: string;
}

export const trailKey = 'datahub.trail.v1';
export const maxTrail = 50;

const pathOf = (url: string) => url.split('?')[0];

export function visit(trail: TrailPage[], page: TrailPage): TrailPage[] {
  const last = trail[trail.length - 1];
  const below = trail[trail.length - 2];
  if (below && below.url === page.url) return trail.slice(0, -1);
  if (
    last &&
    pathOf(last.url) === pathOf(page.url) &&
    last.kind === page.kind
  ) {
    return [...trail.slice(0, -1), {...page, from: last.from}];
  }
  const next: TrailPage = last ? {...page, from: last.url} : {...page};
  if (!last) delete next.from;
  return [...trail, next].slice(-maxTrail);
}

export function backTarget(
  trail: TrailPage[],
  currentUrl: string
): TrailPage | undefined {
  const last = trail[trail.length - 1];
  if (!last || last.url !== currentUrl) return undefined;
  return trail[trail.length - 2];
}

function isPage(value: unknown): value is TrailPage {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.url === 'string' &&
    kinds.includes(v.kind as PageKind) &&
    (v.name === undefined || typeof v.name === 'string') &&
    (v.from === undefined || typeof v.from === 'string')
  );
}

export function readTrail(storage: Storage | undefined): TrailPage[] {
  try {
    const value = JSON.parse(storage?.getItem(trailKey) ?? '[]');
    return Array.isArray(value) && value.every(isPage) ? value : [];
  } catch {
    return [];
  }
}

export function writeTrail(
  storage: Storage | undefined,
  trail: TrailPage[]
): void {
  try {
    storage?.setItem(trailKey, JSON.stringify(trail));
  } catch {
    // Full or refused: back falls back to the page's parent.
  }
}

// The tab's storage, where the browser allows it.
export function tabStorage(): Storage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

// Sent when the trail changes, so a back link on the page reads it again.
export const trailEvent = 'datahub-trail';
