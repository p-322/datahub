'use client';

// The search field (decided by the owner on 2026-12-08): what is typed
// becomes chips on Enter; suggestions come after a pause of 300 ms; clicking
// picks a suggestion; the arrow keys copy one into the field.
import {
  Chip,
  FindTerms,
  Suggestion,
  defaultMatch,
  mergeChips,
  readTypedInput,
} from '@p-322/api/src/search-chips/chips';
import {MagnifyingGlassIcon} from '@heroicons/react/24/solid';
import {useFormatter, useTranslations} from 'next-intl';
import {
  KeyboardEvent,
  ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import {Modal, ModalButton, useModal} from '@p-322/ui/modal';
import {XMarkIcon} from '@heroicons/react/24/outline';

export interface SearchBoxProps {
  chips: Chip[];
  onChipsChange: (chips: Chip[]) => void;
  suggest: (typed: string) => Promise<Suggestion[]>;
  findTerms: FindTerms;
  // The search help, opened by a link beside the title. Without it, no link.
  help?: ReactNode;
  // The title over the field, where it is not the search page's ("Search in
  // this list" on a list's page, spec of 2026-12-16).
  label?: string;
}

const pauseBeforeSuggesting = 300;

// A suggestion as it would be typed, so Enter after copying it confirms it.
function typedForm(suggestion: Suggestion) {
  if (suggestion.kind === 'text') return suggestion.text;
  const name = /\s/.test(suggestion.name)
    ? `"${suggestion.name}"`
    : suggestion.name;
  return `${suggestion.typedName}:${name}`;
}

function chipFrom(suggestion: Suggestion): Chip {
  return suggestion.kind === 'text'
    ? {kind: 'text', text: suggestion.text, join: 'and', negated: false}
    : {
        kind: 'term',
        facet: suggestion.facet,
        terms: [{id: suggestion.id, name: suggestion.name, excluded: []}],
        match: defaultMatch(suggestion.facet),
        join: 'and',
        negated: false,
      };
}

export function SearchBox({
  chips,
  onChipsChange,
  suggest,
  findTerms,
  help,
  label,
}: SearchBoxProps) {
  const t = useTranslations('SearchChips');
  const format = useFormatter();
  const id = useId();
  // What the field shows, and what the user typed: an arrow key copies a
  // suggestion into the field without asking for new suggestions.
  const [text, setText] = useState('');
  const [typed, setTyped] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [highlighted, setHighlighted] = useState(-1);
  const [error, setError] = useState<string | undefined>();
  const request = useRef(0);

  useEffect(() => {
    if (typed.trim() === '') {
      setSuggestions([]);
      return;
    }
    const asked = ++request.current;
    const timer = setTimeout(() => {
      suggest(typed)
        .then(found => {
          if (asked === request.current) {
            setSuggestions(found);
            setHighlighted(-1);
          }
        })
        .catch(() => setSuggestions([]));
    }, pauseBeforeSuggesting);
    return () => clearTimeout(timer);
  }, [typed, suggest]);

  // A term of a facet that has a chip goes into it (decided by the owner on
  // 2026-12-09). Nothing new, such as a star on its own, changes nothing.
  function add(newChips: Chip[]) {
    if (newChips.length > 0) onChipsChange(mergeChips(chips, newChips));
    setText('');
    setTyped('');
    setSuggestions([]);
    setHighlighted(-1);
    setError(undefined);
  }

  async function confirm() {
    if (text.trim() === '') return;
    const result = await readTypedInput(text, {findTerms});
    if ('error' in result) {
      setError(
        t('noTerm', {
          facet: t(`facet.${result.error.facet}`).toLowerCase(),
          value: result.error.value,
        })
      );
      return;
    }
    add(result.chips);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      void confirm();
    } else if (e.key === 'Escape') {
      setSuggestions([]);
      setHighlighted(-1);
    } else if (
      (e.key === 'ArrowDown' || e.key === 'ArrowUp') &&
      suggestions.length > 0
    ) {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      const next =
        (highlighted + step + suggestions.length) % suggestions.length;
      setHighlighted(next);
      setText(typedForm(suggestions[next]));
    }
  }

  return (
    <div className="w-full max-w-[450px] relative">
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <label htmlFor={id} className="font-semibold">
          {label ?? t('search')}
        </label>
        {help && (
          <ModalButton
            id="search-help"
            type="button"
            className="text-sm font-medium text-sky-800 underline hover:text-ink-800"
          >
            {t('help')}
          </ModalButton>
        )}
      </div>
      {help && (
        <Modal id="search-help" variant="medium">
          <HelpHeader title={t('helpTitle')} />
          {/* The Markdown styling puts backticks around inline code; here they
              are noise, as the code is already set apart. */}
          <div className="mt-4 max-h-[70vh] overflow-y-auto pr-2 prose-code:before:content-none prose-code:after:content-none">
            {help}
          </div>
        </Modal>
      )}
      <div className="flex justify-between w-full">
        <input
          id={id}
          data-testid="searchQuery"
          type="text"
          autoComplete="off"
          role="combobox"
          aria-expanded={suggestions.length > 0}
          aria-controls={`${id}-suggestions`}
          className="w-full text-ink-800 rounded-l py-1 px-3 border border-ink-800"
          value={text}
          onChange={e => {
            setText(e.target.value);
            setTyped(e.target.value);
            setError(undefined);
          }}
          onKeyDown={onKeyDown}
        />
        <button
          type="button"
          className="rounded-r bg-ink-800 py-1 px-3 border-t border-b border-r border-ink-800"
          aria-label={t('confirm')}
          onClick={() => void confirm()}
        >
          <MagnifyingGlassIcon className="w-4 h-4 fill-white" />
        </button>
      </div>
      {error && (
        <div role="alert" className="text-sm text-red-800 mt-1">
          {error}
        </div>
      )}
      {suggestions.length > 0 && (
        <ul
          id={`${id}-suggestions`}
          role="listbox"
          className="absolute z-20 left-0 right-0 mt-1 bg-white border border-neutral-300 rounded shadow-lg py-1 text-sm"
        >
          {suggestions.map((suggestion, i) => (
            <li
              key={
                suggestion.kind === 'term'
                  ? `${suggestion.facet}:${suggestion.id}`
                  : 'text'
              }
              role="option"
              aria-selected={i === highlighted}
              className={`flex gap-2 items-baseline px-3 py-2 cursor-pointer ${
                i === highlighted ? 'bg-neutral-100' : ''
              } ${
                suggestion.kind === 'term' && suggestion.inside ? 'pl-7' : ''
              } ${
                suggestion.kind === 'text' ? 'border-t border-neutral-200' : ''
              }`}
              onMouseDown={e => e.preventDefault()}
              onClick={() => add([chipFrom(suggestion)])}
            >
              {suggestion.kind === 'term' ? (
                <>
                  <span className="grow">
                    <span className="font-semibold">{suggestion.name}</span>
                    <span className="text-neutral-600">
                      {' · '}
                      {t(`facet.${suggestion.facet}`).toLowerCase()}
                    </span>
                  </span>
                  <code className="text-xs text-neutral-600">
                    {suggestion.typedName}:
                  </code>
                  <span>{format.number(suggestion.count)}</span>
                </>
              ) : (
                t('searchText', {text: suggestion.text.replace(/\*$/, '')})
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// The help window's own heading: the main heading of the help, above the
// section headings of the text.
function HelpHeader({title}: {title: string}) {
  const {hide} = useModal();
  const t = useTranslations('Modal');
  return (
    <div className="flex items-start justify-between gap-4 border-b border-neutral-200 pb-3">
      <h1 className="text-2xl font-semibold text-ink-800">{title}</h1>
      <button
        type="button"
        className="flex items-center gap-1 mt-1"
        onClick={() => hide()}
      >
        <span>{t('close')}</span>
        <XMarkIcon className="w-4 h-4" />
      </button>
    </div>
  );
}
