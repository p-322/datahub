// The browser's localStorage, or nothing where even asking for it fails
// (some browsers refuse it outright in a private window).
export function browserStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
