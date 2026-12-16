'use client';

import {deleteList} from './actions';
import {useTranslations} from 'next-intl';
import {Modal, ModalButton, ModalHeader} from '@p-322/ui/modal';
import {useRouter} from '@/navigation';
import {useNotifications} from '@p-322/ui';

interface DeleteListButtonProps {
  id: number;
  communitySlug: string;
}

export function DeleteListButton({id, communitySlug}: DeleteListButtonProps) {
  const t = useTranslations('ObjectList');
  const router = useRouter();
  const {addNotification} = useNotifications();

  async function deleteListClick() {
    try {
      await deleteList({
        id,
        revalidatePathName: `/communities/${communitySlug}`,
      });
      router.push(`/communities/${communitySlug}`);
    } catch (err) {
      addNotification({
        id: 'deleteListError',
        message: t('deleteListError'),
        type: 'success',
      });
      console.error(err);
    }
  }

  return (
    <>
      <ModalButton
        testId="delete-list-button"
        id="delete-list-modal"
        className="p-1 sm:py-2 sm:px-3 rounded-full text-xs transition flex items-center gap-1 bg-red-700 hover:bg-red-800 text-white whitespace-break-spaces"
      >
        {t('deleteListButton')}
      </ModalButton>
      <Modal id="delete-list-modal" variant="small">
        <ModalHeader title={t('deleteQuestion')} />
        <div className="w-full flex mt-6 gap-2">
          <button
            data-testid="delete-list-confirm-button"
            onClick={deleteListClick}
            className="p-1 sm:py-2 sm:px-3 rounded-full text-xs bg-red-700 hover:bg-red-800 text-white transition flex items-center gap-1"
          >
            {t('confirmDeleteButton')}
          </button>
          <ModalButton
            id="delete-list-modal"
            className="p-1 sm:py-2 sm:px-3 rounded-full text-xs bg-none hover:bg-neutral-300 text-neutral-800 border border-neutral-300 transition flex items-center gap-1"
          >
            {t('cancelButton')}
          </ModalButton>
        </div>
      </Modal>
    </>
  );
}
