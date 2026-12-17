// Every address that starts with /ark:, in either spelling of an ARK
// (/ark:/27023/… and /ark:27023/…), belongs to the customer's archive page.
export function isArchivePath(pathname: string) {
  return /^\/ark:\/?\d+\/./.test(pathname);
}
