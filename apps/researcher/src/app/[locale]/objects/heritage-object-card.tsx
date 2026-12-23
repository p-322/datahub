import {Link} from '@/navigation';
import {useTranslations} from 'next-intl';
import {HeritageObject} from '@p-322/api';
import {encodeRouteSegment} from '@/lib/clerk-route-segment-transformer';
import ImageWithFallback from '@/components/image-with-fallback';
import {museumImageUrl} from '@/lib/museum-image-url';
import classNames from 'classnames';
import {ImageFetchMode} from '@p-322/list-store';

interface Props {
  heritageObject: HeritageObject;
  imageFetchMode: ImageFetchMode;
  listSettingsLoaded: boolean;
}

export function HeritageObjectCard({
  heritageObject,
  imageFetchMode,
  listSettingsLoaded,
}: Props) {
  const t = useTranslations('HeritageObjectCard');
  const imageUrl =
    heritageObject.images && heritageObject.images.length > 0
      ? museumImageUrl(heritageObject.images[0].contentUrl)
      : undefined;

  return (
    <Link
      href={`/objects/${encodeRouteSegment(heritageObject.id)}`}
      data-testid="object-card"
      className="flex flex-col gap-2 hover:bg-white min-h-48 no-underline group transition-all border-2 hover:border-ink-800 rounded-sm pt-6 bg-neutral-100 border-white"
    >
      <div
        className="font-semibold leading-5 px-2 "
        data-testid="object-card-name"
      >
        {heritageObject.name || (
          <span className="text-sm text-neutral-600">
            {heritageObject.nameFallback
              ? t('nameFallback', {kind: heritageObject.nameFallback})
              : t('noName')}
          </span>
        )}
      </div>
      <div className="text-sm text-neutral-600 px-2 mb-4 grow">
        <div>{heritageObject.isPartOf?.publisher?.name}</div>
        {heritageObject.identifier && (
          <div className="break-words" data-testid="object-card-identifier">
            {t('identifier', {identifier: heritageObject.identifier})}
          </div>
        )}
      </div>

      {imageUrl &&
        listSettingsLoaded &&
        imageFetchMode !== ImageFetchMode.None && (
          <div>
            <ImageWithFallback
              src={imageUrl}
              alt={heritageObject.name || ''}
              width="0"
              height="0"
              sizes={imageFetchMode === ImageFetchMode.Large ? '270px' : '80px'}
              quality={40}
              className={classNames('max-h-72 object-cover object-center', {
                'w-full max-h-72': imageFetchMode === ImageFetchMode.Large,
                'w-1/3': imageFetchMode === ImageFetchMode.Small,
              })}
            />
          </div>
        )}
    </Link>
  );
}

export function HeritageObjectListItem({
  heritageObject,
  imageFetchMode,
  listSettingsLoaded,
}: Props) {
  const t = useTranslations('HeritageObjectCard');
  const imageUrl =
    heritageObject.images && heritageObject.images.length > 0
      ? museumImageUrl(heritageObject.images[0].contentUrl)
      : undefined;
  return (
    <Link
      href={`/objects/${encodeRouteSegment(heritageObject.id)}`}
      data-testid="object-card"
      className="flex flex-row justify-start items-center gap-4 border-t border-neutral-200 py-3 w-full no-underline"
    >
      <div className="w-30">
        {imageUrl &&
          listSettingsLoaded &&
          imageFetchMode !== ImageFetchMode.None && (
            <div>
              <ImageWithFallback
                src={imageUrl}
                alt={heritageObject.name || ''}
                width="0"
                height="0"
                sizes={
                  imageFetchMode === ImageFetchMode.Large ? '270px' : '80px'
                }
                quality={40}
                className="w-20 -my-3"
              />
            </div>
          )}

        {!imageUrl && imageFetchMode !== ImageFetchMode.None && (
          <div className="w-20 flex flex-col justify-center items-center text-xs text-neutral-400">
            {t('noImage')}
          </div>
        )}
      </div>
      <div className="flex flex-col items-baseline gap-1">
        <div data-testid="object-card-name">
          {heritageObject.name || (
            <span className="text-sm text-neutral-600">
              {heritageObject.nameFallback
                ? t('nameFallback', {kind: heritageObject.nameFallback})
                : t('noName')}
            </span>
          )}
        </div>
        <div className="text-sm text-neutral-600">
          {heritageObject.isPartOf?.publisher?.name}
        </div>
        {heritageObject.identifier && (
          <div
            className="text-sm text-neutral-600 break-words"
            data-testid="object-card-identifier"
          >
            {t('identifier', {identifier: heritageObject.identifier})}
          </div>
        )}
      </div>
      <div className="md:py-2 grow flex justify-end"></div>
    </Link>
  );
}
