/**
 * The address on this site where a museum's image is shown from. Every place
 * that shows one uses this, and not the museum's address itself. Apart from
 * museum-image.ts because the browser needs it too.
 */
export function museumImageUrl(address: string): string {
  return `/museum-image?src=${encodeURIComponent(address)}`;
}
