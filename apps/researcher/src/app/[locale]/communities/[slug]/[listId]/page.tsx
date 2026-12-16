import {RecordPage} from '@/components/back/record-page';
import {getTranslations} from 'next-intl/server';
import {objectList as objectListDb} from '@p-322/database';
import ErrorMessage from '@/components/error-message';
import {PencilSquareIcon} from '@heroicons/react/24/solid';
import {getCommunityBySlug} from '@/lib/community/actions';
import {
  Notifications,
  SlideOut,
  SlideOutButton,
  SlideOutClosed,
} from '@p-322/ui';
import EditObjectListForm from '@/components/object-list-form/edit-form';
import {DeleteListButton} from './buttons';
import {ProtectList} from '@/lib/lists/protect-list';
import {ListHeader} from '@/components/lists/list-header';
import SearchResults from '../../../objects/search-results';
import {ListSearchProvider} from '@/components/lists/list-search-provider';

interface Props {
  params: {
    locale: string;
    slug: string;
    listId: string;
  };
  searchParams?: {[filter: string]: string};
}

const slideOutEditId = 'edit-list';

// A list as a sub-collection (spec of 2026-12-16; canvas boards 20 and 21):
// one bar with the list's name, then the results page limited to the list's
// objects, on the list's own address.
export default async function Page({params, searchParams = {}}: Props) {
  const t = await getTranslations('ObjectList');

  let objectList;
  let objectIds: string[];
  try {
    objectList = await objectListDb.get(+params.listId);
    objectIds = objectList ? await objectListDb.irisOfList(objectList.id) : [];
  } catch (err) {
    console.error(err);
    return <ErrorMessage error={t('error')} />;
  }

  if (!objectList) {
    return <ErrorMessage error={t('noEntity')} testId="no-entity" />;
  }

  let community;
  try {
    community = await getCommunityBySlug(params.slug);
  } catch (err) {
    return <ErrorMessage error={t('noCommunity')} />;
  }

  if (!community) {
    return null;
  }

  return (
    <div className="grow flex flex-col">
      <RecordPage kind="list" name={objectList.name} />
      <div className="bg-accent-100 w-full">
        <div className="max-w-[1800px] mx-auto px-4 sm:px-10 py-4 flex flex-col gap-3">
          <Notifications />
          <SlideOutClosed id={slideOutEditId}>
            <ListHeader
              name={objectList.name}
              description={objectList.description}
              community={{name: community.name, slug: community.slug}}
              edit={
                // Renaming and deleting: the list's maker or the
                // administrator (decided by the owner on 2026-12-14).
                <ProtectList
                  communityId={community.id}
                  createdBy={objectList.createdBy}
                  right="rename"
                >
                  <SlideOutButton
                    id={slideOutEditId}
                    testId="edit-list-button"
                    className="py-1 px-3 rounded-full text-xs bg-neutral-200/50 hover:bg-neutral-300/50 text-neutral-800 transition flex items-center gap-1"
                  >
                    <PencilSquareIcon className="w-4 h-4 fill-neutral-500" />
                    {t('editButton')}
                  </SlideOutButton>
                </ProtectList>
              }
            />
          </SlideOutClosed>
          <SlideOut id={slideOutEditId}>
            <EditObjectListForm
              communityId={community.id}
              slideOutId={slideOutEditId}
              list={objectList}
            />
            <div className="flex flex-row w-full justify-between bg-red-50 p-4 border border-red-100 rounded-xl max-w-3xl">
              <div className="w-full md:w-2/3 flex flex-col md:flex-row justify-between gap-4">
                <div>
                  <h2>{t('deleteListTitle')}</h2>
                  <p>{t('deleteListDescription')}</p>
                </div>
              </div>
              <div className="w-full md:w-1/3 flex justify-end items-center">
                <DeleteListButton
                  id={objectList.id}
                  communitySlug={community.slug}
                />
              </div>
            </div>
          </SlideOut>
        </div>
      </div>

      <div className="w-full px-4 sm:px-10 max-w-[1800px] mx-auto pt-6 grow">
        <div className="flex flex-col md:flex-row h-full items-stretch grow content-stretch self-stretch gap-4 md:gap-16 w-full">
          <ListSearchProvider
            communitySlug={community.slug}
            listId={objectList.id}
          >
            <SearchResults
              searchParams={searchParams}
              list={{
                id: objectList.id,
                name: objectList.name,
                community: {id: community.id, slug: community.slug},
                objectIds,
              }}
            />
          </ListSearchProvider>
        </div>
      </div>
    </div>
  );
}
