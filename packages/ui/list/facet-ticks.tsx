'use client';

import {createContext, useContext} from 'react';

// What a facet's checkboxes show when an app keeps its search somewhere other
// than the ticks themselves, as the researcher keeps it in chips (decided by
// the owner on 2026-12-09):
//   ticked   — a term the search holds
//   covered  — below such a term, so taken in with it
//   excluded — below such a term, but left out
//   struck   — in, or below, a term the search must not find
//   none     — none of these
export type TickState = 'ticked' | 'covered' | 'excluded' | 'struck' | 'none';

export interface SelectedBadge {
  key: string;
  label: string;
  remove: () => void;
}

// Undefined for a facet the app leaves to its own ticks.
export interface FacetTicks {
  tickState: (filterKey: string, id: string) => TickState | undefined;
  // What the "Selected filters" of a facet's window lists.
  selected: (filterKey: string) => SelectedBadge[] | undefined;
  // Values the tree keeps although the results hold none of their objects:
  // the terms left out of the search, so they can be ticked again.
  kept: (filterKey: string) => string[];
}

const FacetTicksContext = createContext<FacetTicks | null>(null);

export const FacetTicksProvider = FacetTicksContext.Provider;

export function useFacetTicks() {
  return useContext(FacetTicksContext);
}
