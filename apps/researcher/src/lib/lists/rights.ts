// Who may do what with a community's lists (decided by the owner on
// 2026-12-14): "anyone can create and add to lists as long as they are
// logged in and a member of the community". Removing an object: any member.
// Renaming or deleting a list: whoever made it, or the community's
// administrator, who holds the permission the site already uses for managing
// a community.
export const adminPermission = 'org:sys_profile:manage';

export interface ListRights {
  create: boolean;
  add: boolean;
  remove: boolean;
  rename: boolean;
  delete: boolean;
}

export function listRights({
  userId,
  membership,
  list,
}: {
  userId: string | null;
  membership: {permissions: string[]} | undefined;
  list?: {createdBy: string};
}): ListRights {
  const member = userId !== null && membership !== undefined;
  const admin = member && membership.permissions.includes(adminPermission);
  const maker = member && list !== undefined && list.createdBy === userId;
  return {
    create: member,
    add: member,
    remove: member,
    rename: admin || maker,
    delete: admin || maker,
  };
}
