// The button style of band 1 of the results page (decided by the owner on
// 2026-12-11; canvas screen 11), in a module without 'use client', so that a
// server component can use it too: a value a server component imports from a
// client module arrives as a reference, not as the string.
export const toolbarButtonClass =
  'inline-flex w-full sm:w-auto items-center justify-center gap-1.5 h-9 px-3 rounded-md border border-neutral-300 bg-white text-sm font-medium text-ink-800 hover:bg-neutral-50 aria-expanded:border-ink-800 aria-expanded:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-white';
