import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';

// A customer's own stylesheet, at the top of its content folder. The
// application loads it after its own, so the customer's rules win.
export const stylesheetFile = 'styles.css';

// What `npm run content` writes as the stylesheet of the folder in use: the
// customer's, or an empty one, so that the application can load it whoever
// it is built for.
export function customerStylesheet(folder: string) {
  const file = join(folder, stylesheetFile);

  return existsSync(file) ? readFileSync(file, 'utf-8') : '';
}
