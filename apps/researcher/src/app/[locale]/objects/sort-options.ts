// The orders a user can choose for the results. On their own, without the
// API's sort fields (sort-mapping), so the sort menu can run in the browser.
export enum SortByUserOption {
  DateCreatedDesc = 'dateCreatedDesc',
  DateCreatedAsc = 'dateCreatedAsc',
  NameAsc = 'nameAsc',
  NameDesc = 'nameDesc',
}

export const defaultSortByUserOption = SortByUserOption.DateCreatedDesc;
