// Where the search help comes from: the implementation's own page
// "search-help" when its content folder has one, otherwise the datahub's
// text (decided by the owner on 2026-12-09).
export function searchHelpSource(
  pages: string[]
): '@p-322/content' | '@/messages' {
  return pages.includes('search-help') ? '@p-322/content' : '@/messages';
}
