import type {HeritageObject} from '@p-322/api';
import HeritageObjectCard from './heritage-object-card';

// The object is fetched with the rest of its page (lib/lists/list-page.ts),
// not by the card itself.
interface Props {
  object: HeritageObject | undefined;
}

export default function ObjectCard({object}: Props) {
  if (!object) {
    return null;
  }

  return <HeritageObjectCard heritageObject={object} />;
}
