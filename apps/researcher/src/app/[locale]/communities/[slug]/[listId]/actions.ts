'use server';

// The list page's two actions, on the checked actions of request 6 (decided
// by the owner on 2026-12-14): the server checks who may remove an object
// (any member) and delete a list (its maker or the administrator). A refusal
// throws, so the buttons show their error.
import {
  deleteList as deleteListChecked,
  removeObjectFromList,
} from '@/lib/lists/actions';

interface Props {
  id: number;
  revalidatePathName: string;
}

export async function deleteObjectFromList({id}: Props) {
  const answer = await removeObjectFromList({itemId: id});
  if (!answer.ok) throw new Error(`Not removed: ${answer.reason}`);
}

export async function deleteList({id}: Props) {
  const answer = await deleteListChecked({id});
  if (!answer.ok) throw new Error(`Not deleted: ${answer.reason}`);
}
