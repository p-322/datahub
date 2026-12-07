import {LocalizedMarkdown} from '@p-322/ui';
import {notFound} from 'next/navigation';

interface Props {
  params: {page: string};
}

// Any other page of the customer's own, by the name of its file in the
// content folder: pages/<language>/<name>.mdx is served at /<name>. An
// address for a page the customer does not have answers "not found".
//
// The page "home" is the customer's block on the home page; it has no
// address of its own.
export default function Page({params: {page}}: Props) {
  if (page === 'home') {
    notFound();
  }

  return <LocalizedMarkdown name={page} contentPath="@p-322/content" />;
}
