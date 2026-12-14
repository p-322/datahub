import {listRights} from './rights';

// Who may do what with a community's lists (decided by the owner on
// 2026-12-14): "anyone can create and add to lists as long as they are
// logged in and a member of the community". Removing an object: any member.
// Renaming or deleting a list: whoever made it, or the community's
// administrator. The administrator is the membership with the permission the
// site already uses for managing a community.

const admin = {permissions: ['org:sys_profile:manage']};
const member = {permissions: ['org:sys_memberships:read']};
const list = {createdBy: 'user_maker'};

describe('the rights on a community and its lists', () => {
  it('gives a signed-out user nothing', () => {
    expect(listRights({userId: null, membership: member, list})).toEqual({
      create: false,
      add: false,
      remove: false,
      rename: false,
      delete: false,
    });
  });

  it('gives someone outside the community nothing', () => {
    expect(
      listRights({userId: 'user_maker', membership: undefined, list})
    ).toEqual({
      create: false,
      add: false,
      remove: false,
      rename: false,
      delete: false,
    });
  });

  it("lets any member create, add and remove, but not rename or delete another member's list", () => {
    expect(
      listRights({userId: 'user_other', membership: member, list})
    ).toEqual({
      create: true,
      add: true,
      remove: true,
      rename: false,
      delete: false,
    });
  });

  it('lets the maker rename and delete their own list', () => {
    expect(
      listRights({userId: 'user_maker', membership: member, list})
    ).toEqual({
      create: true,
      add: true,
      remove: true,
      rename: true,
      delete: true,
    });
  });

  it('lets the administrator rename and delete any list', () => {
    expect(listRights({userId: 'user_admin', membership: admin, list})).toEqual(
      {create: true, add: true, remove: true, rename: true, delete: true}
    );
  });

  it('answers for the community alone when there is no list yet', () => {
    expect(listRights({userId: 'user_other', membership: member})).toEqual({
      create: true,
      add: true,
      remove: true,
      rename: false,
      delete: false,
    });
  });
});
