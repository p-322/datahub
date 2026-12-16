import {act} from '@testing-library/react';
import {useListSelection} from './selection-store';

// The objects selected on a list's page to remove (spec of 2026-12-16; canvas
// board 22): kept while paging through the list; a new search clears the
// selection; stopping forgets it.

const a = {iri: 'https://data.example.org/objects/1', name: 'Masker'};
const b = {iri: 'https://data.example.org/objects/2', name: 'Kris'};
const c = {iri: 'https://data.example.org/objects/3', name: 'Klewang'};
const state = () => useListSelection.getState();

beforeEach(() => {
  act(() => state().stop());
});

describe('the selection on a list page', () => {
  it('starts empty and active, for one list and search', () => {
    act(() => state().start(7, 'q=abc'));

    expect(state()).toMatchObject({
      active: true,
      listId: 7,
      query: 'q=abc',
      selected: [],
    });
  });

  it('adds an object with a tick and takes it away with the next', () => {
    act(() => state().start(7, ''));
    act(() => state().toggle(a));
    act(() => state().toggle(b));
    expect(state().selected).toEqual([a, b]);

    act(() => state().toggle(a));
    expect(state().selected).toEqual([b]);
  });

  it('selects a whole page without counting an object twice', () => {
    act(() => state().start(7, ''));
    act(() => state().toggle(b));
    act(() => state().selectAll([a, b, c]));

    expect(state().selected).toEqual([b, a, c]);
  });

  it('keeps the selection for the same search, as on the next page', () => {
    act(() => state().start(7, 'q=abc'));
    act(() => state().toggle(a));
    act(() => state().searchChanged('q=abc'));

    expect(state().selected).toEqual([a]);
  });

  it('clears the selection for a new search, and goes on selecting', () => {
    act(() => state().start(7, 'q=abc'));
    act(() => state().toggle(a));
    act(() => state().searchChanged('q=def'));

    expect(state()).toMatchObject({active: true, query: 'q=def', selected: []});
  });

  it('clears on request, still selecting', () => {
    act(() => state().start(7, ''));
    act(() => state().toggle(a));
    act(() => state().clear());

    expect(state()).toMatchObject({active: true, selected: []});
  });

  it('forgets everything when selecting stops', () => {
    act(() => state().start(7, ''));
    act(() => state().toggle(a));
    act(() => state().stop());

    expect(state()).toMatchObject({active: false, selected: []});
    expect(state().listId).toBeUndefined();
  });
});
