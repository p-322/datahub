import {settings} from '@p-322/content';
import {images} from '@p-322/content/current/assets';
import Image from 'next/image';
import classNames from 'classnames';

interface Props {
  direction?: 'row' | 'column';
  className?: string;
}

/** The customer's partners, from its settings. */
export function PartnerStrip({direction = 'row', className}: Props) {
  if (settings.partners.length === 0) {
    return null;
  }

  return (
    <div
      aria-label="Partners"
      className={classNames(
        'flex gap-x-6 gap-y-3',
        direction === 'row' ? 'flex-row flex-wrap items-center' : 'flex-col',
        className
      )}
    >
      {settings.partners.map(partner => (
        <a
          key={partner.url}
          href={partner.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={partner.name}
          className="no-underline transition hover:-translate-y-px hover:opacity-90"
        >
          <Image
            src={images[partner.logo]}
            alt={partner.name}
            className="h-9 w-auto max-w-[7.6rem] object-contain object-left"
          />
        </a>
      ))}
    </div>
  );
}
