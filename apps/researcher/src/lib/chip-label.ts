// The chips in words, as the row "Searching for:" says them. Plain
// functions, so the server can use them too (the README of a download).
import {
  Chip,
  ChipFacet,
  ChipTerm,
  DateChip,
} from '@p-322/api/src/search-chips/chips';

export type T = (
  key: string,
  values?: Record<string, string | number>
) => string;

export function termName(facet: ChipFacet, term: ChipTerm, tf: T) {
  switch (facet) {
    case 'centuries': {
      const year = Number(term.id);
      const ordinal = Math.floor(Math.abs(year) / 100) + 1;
      return tf(year < 0 ? 'centuryBeforeCommonEra' : 'century', {
        century: ordinal,
      });
    }
    case 'decades':
      return tf('decade', {decade: term.id});
    case 'datePrecision':
      return tf(`datePrecisionValue.${term.id}`);
    case 'dateOpenness':
      return tf(`dateOpennessValue.${term.id}`);
    default:
      return term.name;
  }
}

// A year as people write it: 500 BCE, or in Dutch 500 v.Chr.
export const formatYear = (year: number, t: T) =>
  year < 0 ? t('bce', {year: -year}) : String(year);

function dateLabel(chip: DateChip, t: T) {
  const from = chip.from === undefined ? '' : formatYear(chip.from, t);
  const to = chip.to === undefined ? '' : formatYear(chip.to, t);
  if (chip.around !== undefined) {
    return t('madeAround', {around: chip.around, from, to});
  }
  if (chip.from !== undefined && chip.to !== undefined) {
    return t('made', {from, to});
  }
  if (chip.to !== undefined) return t('madeBefore', {to});
  return t('madeFrom', {from});
}

const excludedNames = (excluded: ChipTerm[]) =>
  excluded.map(e => e.name).join(', ');

// A term chip in words: "Place made: Botswana, without Kalahari Desert",
// "Place made: Suriname or Indonesia", "Material: wood and silver".
export function chipLabel(chip: Chip, t: T, tf: T) {
  switch (chip.kind) {
    case 'text':
      return chip.text;
    case 'term': {
      const facet = t(`facet.${chip.facet}`);
      if (chip.terms.length === 1) {
        const [only] = chip.terms;
        const label = `${facet}: ${termName(chip.facet, only, tf)}`;
        return only.excluded.length === 0
          ? label
          : t('without', {label, excluded: excludedNames(only.excluded)});
      }
      const word = t(chip.match === 'all' ? 'matchAllWord' : 'matchAnyWord');
      const names = chip.terms.map(entry => {
        const name = termName(chip.facet, entry, tf);
        return entry.excluded.length === 0
          ? name
          : t('termWithout', {name, excluded: excludedNames(entry.excluded)});
      });
      return `${facet}: ${names.join(` ${word} `)}`;
    }
    case 'date':
      return dateLabel(chip, t);
    case 'inventoryRange':
      return t('inventoryRange', {from: chip.from, to: chip.to});
  }
}

// The whole search: each chip after the first with its join, as the row
// shows it.
export function searchInWords(chips: Chip[], t: T, tf: T): string {
  return chips
    .map((chip, index) => {
      const join =
        index === 0
          ? chip.negated
            ? 'NOT '
            : ''
          : `${chip.join.toUpperCase()}${chip.negated ? ' NOT' : ''} `;
      return join + chipLabel(chip, t, tf);
    })
    .join(' ');
}
