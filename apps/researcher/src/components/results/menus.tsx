'use client';

// Band 1 of the results page: the sort and view menus (decided by the owner
// on 2026-12-11; canvas screen 11), in the style the download menu shares.
import {
  ArrowsUpDownIcon,
  ListBulletIcon,
  Squares2X2Icon,
} from '@heroicons/react/20/solid';
import {CheckIcon} from '@heroicons/react/20/solid';
import {ImageFetchMode, ListView, useListStore} from '@p-322/list-store';
import {useTranslations} from 'next-intl';
import {SortByUserOption} from '@/app/[locale]/objects/sort-options';
import {ToolbarMenu, menuHeadingClass} from './toolbar-menu';

const sortGroups: {
  field: 'dateCreated' | 'name';
  options: {
    value: SortByUserOption;
    label: 'newest' | 'oldest' | 'aToZ' | 'zToA';
  }[];
}[] = [
  {
    field: 'dateCreated',
    options: [
      {value: SortByUserOption.DateCreatedDesc, label: 'newest'},
      {value: SortByUserOption.DateCreatedAsc, label: 'oldest'},
    ],
  },
  {
    field: 'name',
    options: [
      {value: SortByUserOption.NameAsc, label: 'aToZ'},
      {value: SortByUserOption.NameDesc, label: 'zToA'},
    ],
  },
];

export function SortMenu({
  value,
  onChange,
}: {
  value: SortByUserOption;
  onChange: (value: SortByUserOption) => void;
}) {
  const t = useTranslations('Results.sort');
  return (
    <ToolbarMenu
      label={t(`current.${value}`)}
      icon={<ArrowsUpDownIcon className="w-4 h-4" aria-hidden="true" />}
    >
      {close => (
        <>
          <div className={menuHeadingClass}>{t('title')}</div>
          {sortGroups.map((group, index) => (
            <div
              key={group.field}
              className={
                index > 0 ? 'mt-1.5 pt-1.5 border-t border-neutral-200' : ''
              }
            >
              <div className="px-2.5 pb-1 text-xs font-semibold text-ink-800">
                {t(group.field)}
              </div>
              {group.options.map(option => {
                const checked = option.value === value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={checked}
                    onClick={() => {
                      close();
                      if (!checked) onChange(option.value);
                    }}
                    className={`flex w-full items-center h-9 px-2.5 rounded-md text-sm text-left ${
                      checked
                        ? 'bg-sky-50 font-semibold text-ink-800'
                        : 'text-neutral-700 hover:bg-neutral-100'
                    }`}
                  >
                    {t(option.label)}
                    {checked && (
                      <CheckIcon
                        className="ml-auto w-4 h-4"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </>
      )}
    </ToolbarMenu>
  );
}

const segment = (pressed: boolean, first: boolean) =>
  `flex items-center justify-center gap-1.5 h-9 text-sm font-medium ${
    first ? '' : 'border-l border-neutral-300'
  } ${
    pressed
      ? 'bg-ink-800 text-white'
      : 'bg-white text-ink-800 hover:bg-neutral-50'
  }`;

export function ViewMenu({
  view,
  limit,
  imageFetchMode,
  onViewChange,
  onLimitChange,
  onImageFetchModeChange,
}: {
  view: ListView;
  limit: number;
  imageFetchMode: ImageFetchMode;
  onViewChange: (view: ListView) => void;
  onLimitChange: (limit: number) => void;
  onImageFetchModeChange: (mode: ImageFetchMode) => void;
}) {
  const t = useTranslations('Results.view');
  const images = [
    {mode: ImageFetchMode.None, label: 'none'},
    {mode: ImageFetchMode.Small, label: 'small'},
    {mode: ImageFetchMode.Large, label: 'large'},
  ] as const;
  return (
    <ToolbarMenu
      label={t('button')}
      icon={<Squares2X2Icon className="w-4 h-4" aria-hidden="true" />}
      width="w-80"
    >
      {() => (
        <div className="flex flex-col gap-4 p-2">
          <div className="flex flex-col gap-1.5">
            <div className={menuHeadingClass + ' px-0 pt-0 pb-0'}>
              {t('layout')}
            </div>
            <div className="grid grid-cols-2 overflow-hidden rounded-md border border-neutral-300">
              <button
                type="button"
                aria-pressed={view === ListView.Grid}
                onClick={() => onViewChange(ListView.Grid)}
                className={segment(view === ListView.Grid, true)}
              >
                <Squares2X2Icon className="w-4 h-4" aria-hidden="true" />
                {t('grid')}
              </button>
              <button
                type="button"
                aria-pressed={view === ListView.List}
                onClick={() => onViewChange(ListView.List)}
                className={segment(view === ListView.List, false)}
              >
                <ListBulletIcon className="w-4 h-4" aria-hidden="true" />
                {t('list')}
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <div className={menuHeadingClass + ' px-0 pt-0 pb-0'}>
              {t('perPage')}
            </div>
            <div className="grid grid-cols-3 overflow-hidden rounded-md border border-neutral-300">
              {[10, 25, 50].map((n, i) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={limit === n}
                  onClick={() => onLimitChange(n)}
                  className={segment(limit === n, i === 0)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <fieldset className="flex flex-col gap-0.5">
            <legend className={menuHeadingClass + ' px-0 pt-0'}>
              {t('images')}
            </legend>
            {images.map(({mode, label}) => (
              <label
                key={mode}
                className={`flex items-center gap-2.5 h-9 px-2 rounded-md text-sm cursor-pointer ${
                  imageFetchMode === mode
                    ? 'bg-sky-50 font-semibold text-ink-800'
                    : 'hover:bg-neutral-100'
                }`}
              >
                <input
                  type="radio"
                  name="results-images"
                  checked={imageFetchMode === mode}
                  onChange={() => onImageFetchModeChange(mode)}
                  className="accent-ink-800"
                />
                {t(label)}
              </label>
            ))}
          </fieldset>
        </div>
      )}
    </ToolbarMenu>
  );
}

// The two menus, reading and changing the search state.
export function ConnectedSortMenu() {
  const sortBy = useListStore(s => s.sortBy) as SortByUserOption;
  const sortChange = useListStore(s => s.sortChange);
  return <SortMenu value={sortBy} onChange={value => sortChange(value)} />;
}

export function ConnectedViewMenu() {
  const view = useListStore(s => s.view);
  const limit = useListStore(s => s.limit);
  const imageFetchMode = useListStore(s => s.imageFetchMode);
  const viewChange = useListStore(s => s.viewChange);
  const limitChange = useListStore(s => s.limitChange);
  const imageFetchModeChange = useListStore(s => s.imageFetchModeChange);
  return (
    <ViewMenu
      view={view ?? ListView.Grid}
      limit={limit}
      imageFetchMode={imageFetchMode ?? ImageFetchMode.Large}
      onViewChange={viewChange}
      onLimitChange={limitChange}
      onImageFetchModeChange={imageFetchModeChange}
    />
  );
}
