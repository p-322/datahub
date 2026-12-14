import type {HeritageObject} from '@p-322/api';
import {DeleteObjectButton} from './buttons';
import ImageWithFallback from '@/components/image-with-fallback';
import {getTranslations} from 'next-intl/server';

// The object is fetched with the rest of its page (lib/lists/list-page.ts).
// An object the index no longer holds is shown by its address, so it can
// still be removed from the list.
interface Props {
  objectIri: string;
  object: HeritageObject | undefined;
  id: number;
}

export default async function ManageObjectCard({objectIri, object, id}: Props) {
  const t = await getTranslations('HeritageObjectCard');

  if (!object) {
    return (
      <div className="flex flex-row justify-start items-center gap-4 border-t border-neutral-200 py-3">
        <div className="w-20" />
        <div className="text-sm text-neutral-600 break-all">{objectIri}</div>
        <div className="md:py-2 grow flex justify-end">
          <DeleteObjectButton id={id} />
        </div>
      </div>
    );
  }

  const imageUrl =
    object.images && object.images.length > 0
      ? object.images[0].contentUrl
      : undefined;

  return (
    <div className="flex flex-row justify-start items-center gap-4 border-t border-neutral-200 py-3">
      {imageUrl ? (
        <div className="w-30">
          <ImageWithFallback
            src={imageUrl}
            alt={object.name || ''}
            width="0"
            height="0"
            sizes="80px"
            quality={40}
            className="w-20 -my-3"
          />
        </div>
      ) : (
        <div className="w-20 flex flex-col justify-center items-center text-xs text-neutral-400">
          {t('noImage')}
        </div>
      )}
      <div className="flex flex-col items-baseline gap-1">
        <div>{object.name}</div>
        <div className="text-sm text-neutral-600">
          {object.isPartOf?.publisher?.name}
        </div>
        {object.identifier && (
          <div
            className="text-sm text-neutral-600 break-words"
            data-testid="object-card-identifier"
          >
            {t('identifier', {identifier: object.identifier})}
          </div>
        )}
      </div>
      <div className="md:py-2 grow flex justify-end">
        <DeleteObjectButton id={id} />
      </div>
    </div>
  );
}
