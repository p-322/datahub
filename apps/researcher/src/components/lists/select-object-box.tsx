'use client';

// The box on a tile of a list's page while selecting (spec of 2026-12-16;
// canvas board 22): a tick selects the object, the next one unselects it.
// Clicking the rest of the tile still opens the object.
import {useTranslations} from 'next-intl';
import {useListSelection} from '@/lib/lists/selection-store';

export function SelectObjectBox({
  objectIri,
  name,
}: {
  objectIri: string;
  name: string;
}) {
  const t = useTranslations('ObjectList');
  const active = useListSelection(s => s.active);
  const checked = useListSelection(s =>
    s.selected.some(o => o.iri === objectIri)
  );
  const toggle = useListSelection(s => s.toggle);
  if (!active) return null;
  return (
    <input
      type="checkbox"
      checked={checked}
      onChange={() => toggle({iri: objectIri, name})}
      aria-label={t('selectObject', {name})}
      className="h-5 w-5 cursor-pointer rounded border-neutral-400 accent-green-600"
    />
  );
}
