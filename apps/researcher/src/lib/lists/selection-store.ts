// The objects selected on a list's page to remove (spec of 2026-12-16;
// canvas board 22). Kept while paging through the list, since paging keeps
// the search; a new search clears the selection; stopping forgets it.
import {create} from 'zustand';

export interface SelectedObject {
  iri: string;
  name: string;
}

interface ListSelection {
  active: boolean;
  listId?: number;
  query?: string;
  selected: SelectedObject[];
  start: (listId: number, query: string) => void;
  stop: () => void;
  toggle: (object: SelectedObject) => void;
  selectAll: (objects: SelectedObject[]) => void;
  clear: () => void;
  searchChanged: (query: string) => void;
}

export const useListSelection = create<ListSelection>(set => ({
  active: false,
  selected: [],
  start: (listId, query) => set({active: true, listId, query, selected: []}),
  stop: () =>
    set({active: false, listId: undefined, query: undefined, selected: []}),
  toggle: object =>
    set(s => ({
      selected: s.selected.some(o => o.iri === object.iri)
        ? s.selected.filter(o => o.iri !== object.iri)
        : [...s.selected, object],
    })),
  selectAll: objects =>
    set(s => ({
      selected: [
        ...s.selected,
        ...objects.filter(o => !s.selected.some(x => x.iri === o.iri)),
      ],
    })),
  clear: () => set({selected: []}),
  searchChanged: query =>
    set(s => (s.query === query ? {} : {query, selected: []})),
}));
