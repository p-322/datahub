import {getLocale} from 'next-intl/server';
import {notFound} from 'next/navigation';
import classNames from 'classnames';
import dynamic from 'next/dynamic';
import {settings} from '@p-322/content';

interface Props {
  name: string;
  // Note: the path prefix for dynamic imports must be static to work correctly.
  // See the issue: https://github.com/webpack/webpack/issues/6680
  // That is why `contentPath` can only be fixed values.
  // '@p-322/content' is a page of the customer's own, from pages/ in its
  // content folder; '@/messages' is a text the datahub itself ships.
  contentPath: '@p-322/content' | '@/messages';
  textSize?: 'small' | 'normal';
  textProps?: {[key: string]: string | number | boolean};
}

export async function LocalizedMarkdown({
  name,
  contentPath,
  textSize,
  textProps = {},
}: Props) {
  const locale = await getLocale();
  const markdownClassName = classNames(
    'max-w-3xl prose',
    'prose-headings:font-semibold prose:text-blue-100',
    'prose-h1:text-2xl prose-h1:mb-10',
    'prose-h2:text-xl prose-h2:mb-1 prose-h2:mt-10',
    'prose-h3:text-lg prose-h3:mb-2',
    'prose-a:text-sky-700 prose-a:no-underline',
    {
      'text-sm': textSize === 'small',
    }
  );
  // A page of the customer's own exists only if its content folder has it.
  // Asked here, and not left to the import below, which fails too late to
  // answer "not found".
  if (contentPath === '@p-322/content' && !settings.pages.includes(name)) {
    notFound();
  }

  let Markdown;
  try {
    if (contentPath === '@p-322/content') {
      Markdown = dynamic(
        () => import(`@p-322/content/current/pages/${locale}/${name}.mdx`)
      );
    }
    if (contentPath === '@/messages') {
      Markdown = dynamic(() => import(`@/messages/${locale}/${name}.mdx`));
    }
    if (!Markdown) {
      notFound();
    }
    return (
      <div className={markdownClassName} data-testid="markdown-container">
        <Markdown {...textProps} />
      </div>
    );
  } catch {
    notFound();
  }
}
