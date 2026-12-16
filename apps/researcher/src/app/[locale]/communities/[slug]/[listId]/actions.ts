'use server';

// The list page's action for deleting the list, on the checked action of
// request 6 (decided by the owner on 2026-12-14): the server checks who may
// delete a list (its maker or the administrator). A refusal throws, so the
// button shows its error.
import {deleteList as deleteListChecked} from '@/lib/lists/actions';

interface Props {
  id: number;
  revalidatePathName: string;
}

export async function deleteList({id}: Props) {
  const answer = await deleteListChecked({id});
  if (!answer.ok) throw new Error(`Not deleted: ${answer.reason}`);
}
