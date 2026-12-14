'use server';

// The list form's two actions, on the checked actions of request 6 (decided
// by the owner on 2026-12-14): the maker is the signed-in user, never the
// browser's `createdBy`, and the server checks the rights. A refusal throws,
// so the form shows its error.
import {createList, updateList as updateListChecked} from '@/lib/lists/actions';

interface List {
  communityId: string;
  createdBy: string;
  name: string;
  description?: string;
}

export interface AddListProps {
  list: List;
  pathName: string;
}

export interface ActionProps {
  list: List;
  pathName: string;
  id?: number;
}

export async function addList({list}: ActionProps) {
  const answer = await createList({
    communityId: list.communityId,
    name: list.name,
    description: list.description,
  });
  if (!answer.ok) throw new Error(`The list was not made: ${answer.reason}`);
}

export interface UpdateListProps {
  list: List;
  pathName: string;
  id: number;
}

export async function updateList({list, id}: ActionProps) {
  const answer = await updateListChecked({
    id: id!,
    name: list.name,
    description: list.description,
  });
  if (!answer.ok) throw new Error(`The list was not changed: ${answer.reason}`);
}
