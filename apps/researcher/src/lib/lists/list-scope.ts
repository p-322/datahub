// What a list's page adds to the requests its search page makes (a list as a
// sub-collection, spec of 2026-12-16): the overview card's request carries
// the list; the server reads the list's objects itself.

// The address of the overview card's request.
export function overviewUrl(locale: string, q: string, listId?: number) {
  const params = [
    ...(q ? [`q=${encodeURIComponent(q)}`] : []),
    ...(listId !== undefined ? [`list=${listId}`] : []),
  ];
  return `/${locale}/objects/overview${
    params.length ? `?${params.join('&')}` : ''
  }`;
}

// The list a request asks for, as list=<id>: a positive whole number, or
// none.
export function listIdOf(searchParams: URLSearchParams): number | undefined {
  const value = searchParams.get('list');
  return value !== null && /^[1-9]\d*$/.test(value) ? Number(value) : undefined;
}
