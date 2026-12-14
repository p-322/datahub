'use client';

// The one button and panel style of band 1 of the results page: sort, view
// and download (decided by the owner on 2026-12-11; canvas screen 11). A
// menu closes on a click outside it and on Escape.
import {ChevronDownIcon, ChevronUpIcon} from '@heroicons/react/20/solid';
import {ReactNode, useEffect, useId, useRef, useState} from 'react';

export const toolbarButtonClass =
  'inline-flex w-full sm:w-auto items-center justify-center gap-1.5 h-9 px-3 rounded-md border border-neutral-300 bg-white text-sm font-medium text-ink-800 hover:bg-neutral-50 aria-expanded:border-ink-800 aria-expanded:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-white';

export const menuHeadingClass =
  'px-2.5 pt-1.5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-600';

export function ToolbarMenu({
  label,
  icon,
  align = 'right',
  width = 'w-72',
  disabledReason,
  children,
}: {
  label: string;
  icon: ReactNode;
  align?: 'left' | 'right';
  width?: string;
  // Greyed out and closed, with the reason as the button's description
  // (decided by the owner on 2026-12-14 for "Add to list").
  disabledReason?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const reasonId = useId();
  const area = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (!area.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const Chevron = open ? ChevronUpIcon : ChevronDownIcon;
  return (
    <div ref={area} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabledReason !== undefined}
        title={disabledReason}
        aria-describedby={disabledReason ? reasonId : undefined}
        onClick={() => setOpen(!open)}
        className={toolbarButtonClass}
      >
        {icon}
        {label}
        <Chevron className="w-4 h-4" aria-hidden="true" />
      </button>
      {disabledReason && (
        <span id={reasonId} className="sr-only">
          {disabledReason}
        </span>
      )}
      {open && (
        <div
          role="menu"
          className={`absolute z-30 mt-1.5 ${width} max-w-[calc(100vw-2rem)] ${
            align === 'right' ? 'right-0' : 'left-0'
          } rounded-lg border border-neutral-300 bg-white p-2 shadow-lg`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
