import SearchResults from './search-results';

// Revalidate the page every n seconds
export const revalidate = 60;

interface Props {
  searchParams?: {[filter: string]: string};
}

// Always the results: with no search, every object (decided by the owner on
// 2026-12-09). The starting page that asked for a search first is gone; its
// image setting is under View settings, as it was on the results.
export default async function Page({searchParams = {}}: Props) {
  return (
    <div className="w-full px-4 sm:px-10 max-w-[1800px] mx-auto pt-10 grow">
      <div className="flex flex-col md:flex-row h-full items-stretch grow content-stretch self-stretch gap-4 md:gap-16 w-full max-w-[1800px] mx-auto">
        <SearchResults searchParams={searchParams} />
      </div>
    </div>
  );
}
