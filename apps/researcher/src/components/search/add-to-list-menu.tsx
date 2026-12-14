'use client';

// "Add to list" in band 1 (request 6, decided by the owner on 2026-12-14),
// in the style of Downloaden and the other menus of the results (canvas
// screen 11). Every object of the search goes into the list chosen, after
// one question; the notification says how many went in, links to the list
// and can undo exactly that add. Signed out, or in no community, the button
// is visible but greyed out, with the reason as its description. Above
// 10,000 objects the menu opens with the reason at its top and the lists
// greyed out, as the download does.
import {FormEvent, useEffect, useState} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import {
  InformationCircleIcon,
  PlusIcon,
  QueueListIcon,
} from '@heroicons/react/20/solid';
import {useNotifications} from '@p-322/ui';
import {useUser} from '@/lib/user/hooks';
import {
  addSearchToList,
  createList,
  myLists,
  previewSearchForList,
  undoAddToList,
} from '@/lib/lists/actions';
import {addToListMax} from '@/lib/lists/limit';
import {ToolbarMenu, menuHeadingClass} from '@/components/results/toolbar-menu';

type Community = {id: string; slug: string; name: string};
type List = {id: number; name: string};
type Chosen = {community: Community; list: List};

const itemClass =
  'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-ink-800 hover:bg-sky-50';
const communityHeadingClass =
  'pt-1.5 pb-1 text-xs font-semibold text-neutral-600';
const primaryButtonClass =
  'h-9 px-3 rounded-md bg-ink-800 text-sm font-medium text-white hover:bg-ink-700 disabled:opacity-50';
const secondaryButtonClass =
  'h-9 px-3 rounded-md border border-neutral-300 bg-white text-sm font-medium text-ink-800 hover:bg-neutral-50';

export function AddToListMenu({
  total,
  query,
}: {
  total: number;
  // The search, as in the address of the results page.
  query: string;
}) {
  const t = useTranslations('AddToList');
  const {user} = useUser();
  const canUse = !!user && user.communityMemberships.length > 0;

  return (
    <ToolbarMenu
      label={t('button')}
      icon={<QueueListIcon className="w-4 h-4" aria-hidden="true" />}
      width="w-80"
      disabledReason={canUse ? undefined : t('disabledReason')}
    >
      {close => <Panel total={total} query={query} close={close} />}
    </ToolbarMenu>
  );
}

function Panel({
  total,
  query,
  close,
}: {
  total: number;
  query: string;
  close: () => void;
}) {
  const t = useTranslations('AddToList');
  const locale = useLocale();
  const {addNotification, removeNotification} = useNotifications();
  const [communities, setCommunities] = useState<
    {community: Community; lists: List[]}[] | undefined
  >();
  const [naming, setNaming] = useState<Community | undefined>();
  const [newName, setNewName] = useState('');
  const [question, setQuestion] = useState<
    (Chosen & {total: number; alreadyIn: number}) | undefined
  >();
  const [busy, setBusy] = useState(false);
  const tooMany = total > addToListMax;

  useEffect(() => {
    let current = true;
    myLists().then(lists => {
      if (current) setCommunities(lists);
    });
    return () => {
      current = false;
    };
  }, []);

  function failed() {
    close();
    addNotification({
      id: `addToList.error.${Date.now()}`,
      message: t('error'),
      type: 'error',
    });
  }

  async function ask(chosen: Chosen) {
    setBusy(true);
    const answer = await previewSearchForList({
      query,
      objectListId: chosen.list.id,
      locale,
    });
    setBusy(false);
    if (!answer.ok) return failed();
    setQuestion({...chosen, total: answer.total, alreadyIn: answer.alreadyIn});
  }

  async function add() {
    if (!question) return;
    const {community, list} = question;
    setBusy(true);
    const answer = await addSearchToList({
      query,
      objectListId: list.id,
      locale,
    });
    setBusy(false);
    if (!answer.ok) return failed();
    close();
    const id = `addToList.added.${Date.now()}`;
    const notification = {
      id,
      type: 'success' as const,
      message: (
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span>
            {t('added', {count: answer.added, name: list.name})}
            {answer.alreadyIn > 0 &&
              ` ${t('wereAlreadyIn', {count: answer.alreadyIn})}`}
          </span>
          <a
            href={`/${locale}/communities/${community.slug}/${list.id}`}
            className="font-semibold"
          >
            {t('open')}
          </a>
          <button
            type="button"
            className="font-semibold underline"
            onClick={async () => {
              const undone = await undoAddToList({
                objectListId: list.id,
                ids: answer.addedIds,
              });
              removeNotification(notification);
              if (!undone.ok) return failed();
              addNotification({
                id: `addToList.undone.${Date.now()}`,
                type: 'success',
                message: t('undone', {count: answer.added, name: list.name}),
              });
            }}
          >
            {t('undo')}
          </button>
        </span>
      ),
    };
    addNotification(notification);
  }

  async function makeList(event: FormEvent) {
    event.preventDefault();
    if (!naming || newName.trim() === '') return;
    setBusy(true);
    const made = await createList({
      communityId: naming.id,
      name: newName.trim(),
    });
    setBusy(false);
    if (!made.ok) return failed();
    await ask({community: naming, list: {id: made.id, name: newName.trim()}});
  }

  if (question) {
    return (
      <div className="flex flex-col gap-3 px-2.5 py-2">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold text-ink-800">
            {t('question', {count: question.total, name: question.list.name})}
          </p>
          {question.alreadyIn > 0 && (
            <p className="text-xs text-neutral-600">
              {t('alreadyIn', {count: question.alreadyIn})}
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={() => setQuestion(undefined)}
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            className={primaryButtonClass}
            disabled={busy}
            onClick={add}
          >
            {t('add')}
          </button>
        </div>
      </div>
    );
  }

  if (naming) {
    return (
      <form onSubmit={makeList} className="flex flex-col gap-3 px-2.5 py-2">
        <div className={communityHeadingClass}>{naming.name}</div>
        <label className="flex flex-col gap-1 text-sm text-ink-800">
          {t('newListName')}
          <input
            type="text"
            value={newName}
            onChange={e => setNewName(e.target.value)}
            autoFocus
            className="rounded-md border-neutral-300 px-2 py-1.5 text-sm text-ink-800 focus:border-sky-700 focus:ring-sky-700"
          />
        </label>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={() => setNaming(undefined)}
          >
            {t('cancel')}
          </button>
          <button
            type="submit"
            className={primaryButtonClass}
            disabled={busy || newName.trim() === ''}
          >
            {t('create')}
          </button>
        </div>
      </form>
    );
  }

  return (
    <>
      {tooMany ? (
        <div className="m-0.5 mb-1.5 flex gap-2.5 rounded-md bg-amber-50 px-2.5 py-2 text-xs leading-relaxed text-amber-900">
          <InformationCircleIcon
            className="mt-0.5 w-4 h-4 shrink-0"
            aria-hidden="true"
          />
          {t('tooMany')}
        </div>
      ) : (
        <div className={menuHeadingClass}>{t('heading', {count: total})}</div>
      )}
      {communities === undefined ? (
        <p className="px-2.5 py-2 text-sm italic text-neutral-600">
          {t('loading')}
        </p>
      ) : (
        <div className="flex max-h-96 flex-col overflow-y-auto">
          {communities.map(({community, lists}) => (
            <div
              key={community.id}
              className="border-t border-neutral-200 py-1 first:border-t-0"
            >
              <div className={`px-2.5 ${communityHeadingClass}`}>
                {community.name}
              </div>
              {lists.length === 0 && (
                <p className="px-2.5 py-1 text-sm italic text-neutral-600">
                  {t('noLists')}
                </p>
              )}
              {lists.map(list =>
                tooMany ? (
                  <div
                    key={list.id}
                    aria-disabled="true"
                    className={`${itemClass} opacity-50 hover:bg-transparent`}
                  >
                    {list.name}
                  </div>
                ) : (
                  <button
                    key={list.id}
                    type="button"
                    role="menuitem"
                    disabled={busy}
                    onClick={() => ask({community, list})}
                    className={itemClass}
                  >
                    {list.name}
                  </button>
                )
              )}
              {!tooMany && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={busy}
                  onClick={() => {
                    setNewName('');
                    setNaming(community);
                  }}
                  className={`${itemClass} text-link`}
                >
                  <PlusIcon className="w-4 h-4" aria-hidden="true" />
                  {t('newList')}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
