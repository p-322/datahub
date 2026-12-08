import {settings} from '@p-322/content';
import {images} from '@p-322/content/current/assets';
import Image from 'next/image';
import classNames from 'classnames';

interface Props {
  /** Optional second line, e.g. "Datahub". */
  tagline?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * The customer's logo when its settings name one. Otherwise the name of the
 * site, set as a light, widely tracked uppercase wordmark.
 */
export function Wordmark({tagline, size = 'md', className}: Props) {
  if (settings.logo) {
    const logo = (
      <Image
        src={images[settings.logo]}
        alt={settings.siteName}
        sizes="33vw"
        className={classNames(
          'w-auto',
          {
            'h-5': size === 'sm',
            'h-6 sm:h-9': size === 'md',
            'h-12 sm:h-20': size === 'lg',
          },
          settings.logoIcon ? undefined : className
        )}
      />
    );
    if (!settings.logoIcon) {
      return logo;
    }
    // The customer's icon, beside its logo and as tall as it.
    return (
      <span className={classNames('inline-flex items-center gap-2', className)}>
        <Image
          src={images[settings.logoIcon]}
          alt=""
          className={classNames('w-auto', {
            'h-5': size === 'sm',
            'h-6 sm:h-9': size === 'md',
            'h-12 sm:h-20': size === 'lg',
          })}
        />
        {logo}
      </span>
    );
  }

  return (
    <span
      className={classNames(
        'inline-flex flex-col leading-none uppercase text-current no-underline',
        className
      )}
    >
      <span
        className={classNames('font-medium tracking-heading', {
          'text-base': size === 'sm',
          'text-xl sm:text-2xl': size === 'md',
          'text-4xl sm:text-6xl lg:text-7xl tracking-[0.08em]': size === 'lg',
        })}
      >
        {settings.siteName}
      </span>
      {tagline && (
        <span
          className={classNames('font-bold tracking-kicker opacity-80', {
            'text-[0.55rem] mt-0.5': size === 'sm',
            'text-[0.6rem] sm:text-xs mt-1': size === 'md',
            'text-xs sm:text-sm mt-3': size === 'lg',
          })}
        >
          {tagline}
        </span>
      )}
    </span>
  );
}
