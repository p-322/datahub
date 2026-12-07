import {settings} from '@p-322/content';
import {images} from '@p-322/content/current/assets';

export * from './wordmark';
export * from './partner-strip';
export * from './funding-disclosure';

// The photograph behind the title of the home page, when the customer has
// one.
export const heroImage = settings.home.heroImage
  ? images[settings.home.heroImage]
  : undefined;
