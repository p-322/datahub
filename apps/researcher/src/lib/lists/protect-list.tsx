'use client';

// Shows its children only to someone with the right on a community's lists
// (decided by the owner on 2026-12-14), by the same rule the server checks
// in lib/lists/actions.ts. This only hides controls; the server refuses
// regardless.
import {ReactNode} from 'react';
import {useUser} from '@/lib/user/hooks';
import {listRights, ListRights} from './rights';

export function ProtectList({
  communityId,
  createdBy,
  right,
  children,
}: {
  communityId: string;
  // The list's maker; leave out for a right on the community alone.
  createdBy?: string;
  right: keyof ListRights;
  children: ReactNode;
}) {
  const {user} = useUser();
  const membership = user?.communityMemberships.find(
    m => m.community.id === communityId
  );
  const rights = listRights({
    userId: user?.id ?? null,
    membership,
    list: createdBy === undefined ? undefined : {createdBy},
  });
  return rights[right] ? <>{children}</> : null;
}
