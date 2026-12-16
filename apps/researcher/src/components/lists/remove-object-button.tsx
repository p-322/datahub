'use client';

// The x on a tile of a list's page (spec of 2026-12-16; canvas board 20):
// removes that one object from the list, then the page reads the list again.
// Only for members: the page leaves it out for anyone else.
import {useState} from 'react';
import {useTranslations} from 'next-intl';
import {useRouter} from 'next/navigation';
import {XMarkIcon} from '@heroicons/react/20/solid';
import {useNotifications} from '@p-322/ui';
import {removeIriFromList} from '@/lib/lists/actions';

export function RemoveObjectButton({
  objectListId,
  objectIri,
  name,
}: {
  objectListId: number;
  objectIri: string;
  name: string;
}) {
  const t = useTranslations('ObjectList');
  const router = useRouter();
  const {addNotification} = useNotifications();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      aria-label={t('removeObject', {name})}
      title={t('removeObject', {name})}
      onClick={async () => {
        setBusy(true);
        try {
          const answer = await removeIriFromList({objectListId, objectIri});
          if (!answer.ok) throw new Error(answer.reason);
          router.refresh();
        } catch {
          addNotification({
            id: `removeFromList.error.${Date.now()}`,
            type: 'error',
            message: t('removeError'),
          });
        } finally {
          setBusy(false);
        }
      }}
      className="flex h-7 w-7 items-center justify-center rounded-full border border-neutral-300 bg-white text-ink-800 hover:bg-neutral-100 disabled:opacity-50"
    >
      <XMarkIcon className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}
