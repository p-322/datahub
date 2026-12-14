// The pages of a list (request 6, decided by the owner on 2026-12-14), in
// the look of the results' paginator: the range shown, and Previous and Next
// as links to ?page=.
import {getTranslations} from 'next-intl/server';
import {listPageSize} from '@/lib/lists/list-page';

const link =
  'px-2 py-1 sm:px-4 sm:py-2 text-xs md:text-sm text-center w-24 no-underline transition bg-accent-100 text-ink-800 hover:bg-ink-800 hover:text-accent-100';
const inactive =
  'px-2 py-1 sm:px-4 sm:py-2 text-xs md:text-sm text-center w-24 bg-neutral-100 text-neutral-600';

export async function ListPager({
  page,
  pages,
  total,
}: {
  page: number;
  pages: number;
  total: number;
}) {
  const t = await getTranslations('Paginator');
  if (pages <= 1) return null;

  const start = (page - 1) * listPageSize + 1;
  const end = Math.min(page * listPageSize, total);
  return (
    <nav className="flex flex-col sm:flex-row gap-4 pt-10">
      <p>
        {t.rich('results', {
          start,
          end,
          totalCount: total,
          number: chunks => <span className="font-medium">{chunks}</span>,
        })}
      </p>
      <div className="flex flex-1 justify-start sm:justify-end gap-1">
        {page > 1 ? (
          <a href={`?page=${page - 1}`} className={`rounded-l-full ${link}`}>
            {t('previous')}
          </a>
        ) : (
          <span className={`rounded-l-full ${inactive}`} aria-disabled="true">
            {t('previous')}
          </span>
        )}
        {page < pages ? (
          <a href={`?page=${page + 1}`} className={`rounded-r-full ${link}`}>
            {t('next')}
          </a>
        ) : (
          <span className={`rounded-r-full ${inactive}`} aria-disabled="true">
            {t('next')}
          </span>
        )}
      </div>
    </nav>
  );
}
