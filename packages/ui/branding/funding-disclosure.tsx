import {settings} from '@p-322/content';
import {images} from '@p-322/content/current/assets';
import Image from 'next/image';
import classNames from 'classnames';

interface Props {
  className?: string;
}

/**
 * The customer's funding statement, from its settings: the funders' emblems
 * and the text they require. Such a text is a legal formula, so it is shown
 * as given and not translated.
 */
export function FundingDisclosure({className}: Props) {
  const {emblems, paragraphs} = settings.funding;

  if (emblems.length === 0 && paragraphs.length === 0) {
    return null;
  }

  return (
    <div
      aria-label="Funding disclosure"
      className={classNames(
        'grid gap-4 sm:grid-cols-[300px_minmax(0,1fr)] items-start text-sm leading-relaxed',
        className
      )}
    >
      <div className="grid gap-3">
        {emblems.map(emblem => (
          <Image
            key={emblem.image}
            src={images[emblem.image]}
            alt={emblem.alt}
            className="h-auto"
            style={{width: emblem.width}}
          />
        ))}
      </div>
      <div className="flex flex-col gap-3">
        {paragraphs.map(paragraph => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
    </div>
  );
}
