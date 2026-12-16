'use client';

import {
  HeritageObjectCard,
  HeritageObjectListItem,
} from './heritage-object-card';
import {useTranslations} from 'next-intl';
import type {HeritageObjectSearchResult} from '@p-322/api';
import {useListStore} from '@p-322/list-store';
import {ProtectList} from '@/lib/lists/protect-list';
import {RemoveObjectButton} from '@/components/lists/remove-object-button';

interface Props {
  heritageObjects: HeritageObjectSearchResult['heritageObjects'];
  totalCount: HeritageObjectSearchResult['totalCount'];
  // On a list's page: an x on each object for the community's members, to
  // remove it from the list (spec of 2026-12-16).
  removable?: {objectListId: number; communityId: string};
}

type HeritageObject = HeritageObjectSearchResult['heritageObjects'][number];

function Remove({
  removable,
  heritageObject,
}: {
  removable: NonNullable<Props['removable']>;
  heritageObject: HeritageObject;
}) {
  return (
    <ProtectList communityId={removable.communityId} right="remove">
      <RemoveObjectButton
        objectListId={removable.objectListId}
        objectIri={heritageObject.id}
        name={
          heritageObject.name ??
          heritageObject.nameFallback ??
          heritageObject.identifier ??
          heritageObject.id
        }
      />
    </ProtectList>
  );
}

export default function HeritageObjectList({
  heritageObjects,
  totalCount,
  removable,
}: Props) {
  const t = useTranslations('ObjectSearchResults');
  const view = useListStore(s => s.view);
  const imageFetchMode = useListStore(s => s.imageFetchMode);
  const loading = useListStore(s => s.newDataNeeded);
  const isInitialized = useListStore(s => s.isInitialized);

  if (totalCount > 0) {
    if (view === 'grid') {
      return (
        <div className="columns-2 gap-6 lg:columns-3 xl:columns-4 2xl:columns-5 mt-6 *:break-inside-avoid relative">
          {/* The space below a card is the padding of its wrapper, not a
              margin: a bottom margin can carry over a column break and push
              the next column down (reported by the owner on 2026-12-11). */}
          {heritageObjects.map(heritageObject => (
            <div key={heritageObject.id} className="pb-6 relative">
              <HeritageObjectCard
                heritageObject={heritageObject}
                imageFetchMode={imageFetchMode!}
                listSettingsLoaded={isInitialized}
              />
              {removable && (
                <div className="absolute top-2 right-2 z-10">
                  <Remove
                    removable={removable}
                    heritageObject={heritageObject}
                  />
                </div>
              )}
            </div>
          ))}
          <LoadingOverlay loading={loading} />
        </div>
      );
    } else {
      return (
        <div className="flex-col flex relative">
          <div className="flex flex-col mt-6 w-full">
            {heritageObjects.map(heritageObject => (
              <div key={heritageObject.id} className="relative">
                <HeritageObjectListItem
                  heritageObject={heritageObject}
                  imageFetchMode={imageFetchMode!}
                  listSettingsLoaded={isInitialized}
                />
                {removable && (
                  <div className="absolute top-2 right-2 z-10">
                    <Remove
                      removable={removable}
                      heritageObject={heritageObject}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
          <LoadingOverlay loading={loading} />
        </div>
      );
    }
  }

  return <div data-testid="no-results">{t('noResults')}</div>;
}

function LoadingOverlay({loading}: {loading: boolean}) {
  return loading ? (
    <div className="absolute inset-0 bg-white opacity-70 z-50"></div>
  ) : null;
}
