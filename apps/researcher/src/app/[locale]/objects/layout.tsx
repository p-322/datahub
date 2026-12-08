import {ListView, defaultImageFetchMode, defaultLimit} from '@p-322/list-store';
import {defaultSortByUserOption} from './sort-mapping';
import {ReactNode} from 'react';
import {ChipsListProvider} from '@/components/search/connected';

export default function ObjectLayout({children}: {children: ReactNode}) {
  return (
    <ChipsListProvider
      baseUrl="/objects"
      defaultSortBy={defaultSortByUserOption}
      defaultImageFetchMode={defaultImageFetchMode}
      defaultView={ListView.Grid}
      defaultLimit={defaultLimit}
    >
      {children}
    </ChipsListProvider>
  );
}
