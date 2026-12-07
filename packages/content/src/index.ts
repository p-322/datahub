// The settings of the customer the datahub is built for.
//
// `current/` is the content folder in use. It is not in the repository:
// `npm run content -- <folder>` checks a customer's folder, copies it there,
// and writes the settings out with every default filled in. So nothing is
// checked again here, and nothing here reads the file system: this is safe
// to import from a component that runs in the browser.
import raw from '../current/settings.json';
import type {Settings} from './settings-schema';

export const settings = raw as Settings;

export type {Settings, Theme} from './settings-schema';
