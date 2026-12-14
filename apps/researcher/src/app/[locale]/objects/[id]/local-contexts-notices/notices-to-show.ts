// The notices an object page shows (request 1, decided by the owner on
// 2026-12-14): those communities added, always, and the default "attribution
// incomplete" notice after them unless the content folder turns it off.
export function noticesToShow<Community, Default>({
  fromCommunities,
  defaultNotice,
  showDefault,
}: {
  fromCommunities: Community[];
  defaultNotice: Default;
  showDefault: boolean;
}): (Community | Default)[] {
  return showDefault ? [...fromCommunities, defaultNotice] : fromCommunities;
}

// On unless the settings say no; a content folder written before the setting
// existed has no objectPage at all.
export function defaultNoticeOn(settings: {
  objectPage?: {defaultNotice?: boolean};
}): boolean {
  return settings.objectPage?.defaultNotice !== false;
}
