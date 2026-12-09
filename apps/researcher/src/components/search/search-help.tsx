// The text the "Search help" link opens. Rendered on the server and handed
// to the search field.
import {LocalizedMarkdown} from '@p-322/ui';
import {settings} from '@p-322/content';
import {searchHelpSource} from './search-help-source';

export function SearchHelp() {
  return (
    <LocalizedMarkdown
      name="search-help"
      contentPath={searchHelpSource(settings.pages)}
    />
  );
}
