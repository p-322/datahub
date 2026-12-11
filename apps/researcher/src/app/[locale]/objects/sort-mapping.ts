import {SortBy as SortBySearchOption, SortOrder} from '@p-322/api';

import {SortByUserOption} from './sort-options';

export {SortByUserOption, defaultSortByUserOption} from './sort-options';

export const sortMapping = {
  [SortByUserOption.DateCreatedDesc]: {
    sortBy: SortBySearchOption.DateCreated,
    sortOrder: SortOrder.Descending,
  },
  [SortByUserOption.DateCreatedAsc]: {
    sortBy: SortBySearchOption.DateCreated,
    sortOrder: SortOrder.Ascending,
  },
  [SortByUserOption.NameAsc]: {
    sortBy: SortBySearchOption.Name,
    sortOrder: SortOrder.Ascending,
  },
  [SortByUserOption.NameDesc]: {
    sortBy: SortBySearchOption.Name,
    sortOrder: SortOrder.Descending,
  },
};
